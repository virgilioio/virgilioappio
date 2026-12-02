-- Taking a stage out of a job's hiring plan without losing its history (2026-12-02).
--
-- A stage that interviews were booked in could never leave the plan: the
-- bookings point at it, and its scorecards were set to go with it. When a
-- hiring plan changes the stage had to stay, or (with no bookings) its
-- scorecards were moved onto another stage.
--
-- Now a stage with history (an interview booked in it, a scorecard filed under
-- it, or a candidate who passed through it) is removed from the plan instead:
-- job_hiring_stages.removed_at. It leaves the plan, the board and every
-- "move to" list, nobody can be moved into it (GJS01), and everything that
-- happened in it stays exactly where it was, under its own name. Interviews
-- still to come in it go ahead; their scorecards are filed under it.
-- job_stage_restore puts it back at the end of the plan.
--
-- A stage with no history at all is still taken out by the plan editor as
-- before. Removed stages sit at positions from 100000 up, apart from the
-- live plan (1..n), so ordering never touches them.

alter table public.job_hiring_stages
  add column if not exists removed_at timestamptz,
  add column if not exists removed_by uuid,
  add column if not exists removed_automations uuid[];

create index if not exists job_hiring_stages_live_idx
  on public.job_hiring_stages (job_id, position) where removed_at is null;

-- What happened in a stage that has to stay readable.
create or replace function public.job_stage_has_history(_stage uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.scheduled_bookings b where b.job_hiring_stage_id = _stage)
      or exists (select 1 from public.job_stage_scorecards s where s.stage_instance_id = _stage)
      or exists (select 1 from public.job_candidate_stage_history h
                  where h.from_stage_id = _stage or h.to_stage_id = _stage);
$$;

grant execute on function public.job_stage_has_history(uuid) to authenticated;

-- The plan's order counts only the stages in it.
create or replace function public.job_plan_ranked(_job uuid, _ids uuid[] DEFAULT NULL::uuid[])
 RETURNS TABLE(id uuid, rn integer)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  with asked as (
    select h.id, h.stage_id, h.position, s.is_default,
           coalesce(s.stage_priority, 500) as pri,
           coalesce(array_position(_ids, h.id), 0) as asked_at,
           row_number() over (order by h.position, h.created_at, h.id) as now_at
    from public.job_hiring_stages h
    join public.job_stages s on s.id = h.stage_id
    where h.job_id = _job and h.removed_at is null
  ),
  marked as (
    select a.*,
           a.is_default and row_number() over (partition by a.stage_id order by
             case when _ids is null then a.now_at else a.asked_at end) = 1 as pinned
    from asked a
  )
  select m.id,
         (row_number() over (order by
            case when m.pinned and m.pri < 99 then 0 when m.pinned then 2 else 1 end,
            case when m.pinned then m.pri else 0 end,
            case when _ids is null then m.now_at else m.asked_at end))::integer as rn
  from marked m
$function$;

create or replace function public.job_plan_order(_job uuid, _ids uuid[] DEFAULT NULL::uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.can_manage_job(_job) then
    raise exception 'Only admins and the job''s Recruiter can change its hiring plan.' using errcode = 'GPL02';
  end if;
  if _ids is not null and (
       (select count(*) from public.job_hiring_stages h where h.job_id = _job and h.removed_at is null) <> cardinality(_ids)
       or (select count(distinct i) from unnest(_ids) i) <> cardinality(_ids)
       or exists (select 1 from unnest(_ids) i
                  where not exists (select 1 from public.job_hiring_stages h
                                     where h.id = i and h.job_id = _job and h.removed_at is null))
     ) then
    raise exception 'The hiring plan changed while it was being saved. Reload it and try again.' using errcode = 'GPL01';
  end if;
  perform public.job_plan_apply(_job, _ids);
end $function$;

-- Where a new candidate starts: the first stage still in the plan.
create or replace function public.job_entry_stage(p_job uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select h.id
  from public.job_hiring_stages h
  join public.job_stages s on s.id = h.stage_id
  where h.job_id = p_job and h.removed_at is null
  order by (s.stage_type = 'application_review') desc, h.position asc
  limit 1
$function$;

-- A job has a hiring plan when a stage is still in it.
create or replace function public.job_setup_checks(p_job uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare j record; missing text[] := '{}';
  v_info bool; v_open bool; v_plan bool; v_team bool; v_attr bool;
begin
  select * into j from public.jobs where id = p_job;
  if j.id is null then return null; end if;
  v_info := coalesce(trim(j.title), '') <> '' and (j.department_id is not null or coalesce(trim(j.department), '') <> '');
  v_open := exists (select 1 from public.job_openings o where o.job_id = j.id and o.cancelled_at is null);
  v_plan := exists (select 1 from public.job_hiring_stages s where s.job_id = j.id and s.removed_at is null);
  v_team := exists (select 1 from public.job_assignments a where a.job_id = j.id and a.deleted_at is null);
  if not v_info then missing := array_append(missing, 'Job info'); end if;
  if not v_open then missing := array_append(missing, 'Openings'); end if;
  if not v_plan then missing := array_append(missing, 'Hiring plan'); end if;
  if not v_team then missing := array_append(missing, 'Hiring team'); end if;
  if not exists (select 1 from public.job_assignments a where a.job_id = j.id and a.role = 'sourcer' and a.deleted_at is null) then
    missing := array_append(missing, 'Sourcer');
  end if;
  if not exists (select 1 from public.job_assignments a where a.job_id = j.id and a.role = 'recruiter' and a.deleted_at is null) then
    missing := array_append(missing, 'Recruiter');
  end if;
  if j.sales_deal_id is not null then
    if jsonb_array_length(coalesce(j.sales_team -> 'sales', '[]'::jsonb)) = 0 then missing := array_append(missing, 'Sales'); end if;
    if jsonb_array_length(coalesce(j.sales_team -> 'es', '[]'::jsonb)) = 0 then missing := array_append(missing, 'Engagement Specialist'); end if;
  end if;
  v_attr := not (missing && array['Sourcer', 'Recruiter', 'Sales', 'Engagement Specialist']::text[]);
  return jsonb_build_object('job_info', v_info, 'openings', v_open, 'hiring_plan', v_plan, 'hiring_team', v_team,
                            'attribution', v_attr, 'missing', to_jsonb(missing));
end;
$function$;

-- Nobody is moved into a stage that left the plan. A candidate already there
-- (before this) can still be moved out, and edits that keep the stage pass.
create or replace function public.validate_association_stage()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF NEW.current_stage_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.job_hiring_stages jhs
      WHERE jhs.id = NEW.current_stage_id
        AND jhs.job_id = NEW.job_id
    ) THEN
      RAISE EXCEPTION 'Selected stage does not belong to the same job';
    END IF;
    IF (TG_OP = 'INSERT' OR NEW.current_stage_id IS DISTINCT FROM OLD.current_stage_id)
       AND EXISTS (SELECT 1 FROM public.job_hiring_stages jhs
                    WHERE jhs.id = NEW.current_stage_id AND jhs.removed_at IS NOT NULL) THEN
      RAISE EXCEPTION 'That stage was removed from the hiring plan.' USING ERRCODE = 'GJS01';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

-- Take a stage out of the plan, keeping everything that happened in it.
-- Candidates in it move to _move_to (a stage still in the plan). Its
-- automations are switched off (and back on by job_stage_restore); its
-- interviewers and booked interviews stay as they are.
create or replace function public.job_stage_remove(_stage uuid, _move_to uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  st public.job_hiring_stages;
  lib public.job_stages;
  v_moved int := 0;
  v_upcoming int := 0;
  v_autos uuid[];
  v_pos int;
begin
  if me is null then
    raise exception 'Sign in to do this.' using errcode = 'GJS02';
  end if;
  select * into st from public.job_hiring_stages where id = _stage for update;
  if st.id is null or not public.can_manage_job(st.job_id) then
    raise exception 'Only admins and the job''s Recruiter can change its hiring plan.' using errcode = 'GJS02';
  end if;
  if st.removed_at is not null then
    raise exception 'That stage was already removed from the hiring plan.' using errcode = 'GJS03';
  end if;

  select * into lib from public.job_stages where id = st.stage_id;
  -- The first of each default stage holds the plan's shape (as the editor pins it).
  if coalesce(lib.is_default, false) and not exists (
       select 1 from public.job_hiring_stages o
        where o.job_id = st.job_id and o.stage_id = st.stage_id and o.removed_at is null
          and o.id <> st.id and o.position < st.position) then
    raise exception 'Default stages stay in the hiring plan.' using errcode = 'GJS06';
  end if;

  if exists (select 1 from public.job_candidate_associations a where a.current_stage_id = st.id) then
    if _move_to is null or _move_to = st.id or not exists (
         select 1 from public.job_hiring_stages t
          where t.id = _move_to and t.job_id = st.job_id and t.removed_at is null) then
      raise exception 'Choose a stage in the plan for the candidates in this one.' using errcode = 'GJS04';
    end if;
    update public.job_candidate_associations
       set current_stage_id = _move_to,
           pipeline_position = null,
           updated_at = now()
     where current_stage_id = st.id;
    get diagnostics v_moved = row_count;
  end if;

  select coalesce(array_agg(id), '{}') into v_autos
    from public.stage_automations where job_hiring_stage_id = st.id and is_active;
  update public.stage_automations set is_active = false, updated_at = now()
   where id = any(v_autos);

  select count(*) into v_upcoming from public.scheduled_bookings b
   where b.job_hiring_stage_id = st.id and b.scheduled_start > now()
     and coalesce(b.status, '') not in ('cancelled', 'canceled');

  select greatest(100000, coalesce(max(position), 0)) + 1 into v_pos
    from public.job_hiring_stages where job_id = st.job_id and position >= 100000;

  update public.job_hiring_stages
     set removed_at = now(), removed_by = me, removed_automations = v_autos, position = v_pos
   where id = st.id;

  perform public.job_plan_apply(st.job_id, null);

  return jsonb_build_object('candidates_moved', v_moved, 'upcoming_interviews', v_upcoming,
                            'automations_paused', cardinality(v_autos));
end;
$$;

revoke all on function public.job_stage_remove(uuid, uuid) from public, anon;
grant execute on function public.job_stage_remove(uuid, uuid) to authenticated;

-- Put a removed stage back, at the end of the plan, with its automations.
create or replace function public.job_stage_restore(_stage uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  st public.job_hiring_stages;
  v_pos int;
begin
  if auth.uid() is null then
    raise exception 'Sign in to do this.' using errcode = 'GJS02';
  end if;
  select * into st from public.job_hiring_stages where id = _stage for update;
  if st.id is null or not public.can_manage_job(st.job_id) then
    raise exception 'Only admins and the job''s Recruiter can change its hiring plan.' using errcode = 'GJS02';
  end if;
  if st.removed_at is null then
    raise exception 'That stage is already in the hiring plan.' using errcode = 'GJS03';
  end if;

  select coalesce(max(position), 0) + 1 into v_pos
    from public.job_hiring_stages where job_id = st.job_id and removed_at is null;

  update public.job_hiring_stages
     set removed_at = null, removed_by = null, removed_automations = null, position = v_pos
   where id = st.id;
  update public.stage_automations set is_active = true, updated_at = now()
   where id = any(coalesce(st.removed_automations, '{}'));

  perform public.job_plan_apply(st.job_id, null);
end;
$$;

revoke all on function public.job_stage_restore(uuid) from public, anon;
grant execute on function public.job_stage_restore(uuid) to authenticated;

-- Retiring a library stage moves its jobs' candidates to a neighbouring stage:
-- only ever one still in the plan.
create or replace function public.move_candidates_off_library_stage(p_stage_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  r record;
  v_target uuid;
  v_moved integer := 0;
  v_title text;
  v_result jsonb;
begin
  for r in
    select id, job_id, position
    from public.job_hiring_stages
    where stage_id = p_stage_id
    order by job_id, position
  loop
    select jhs.id into v_target
    from public.job_hiring_stages jhs
    where jhs.job_id = r.job_id
      and jhs.stage_id <> p_stage_id
      and jhs.removed_at is null
      and jhs.position < r.position
    order by jhs.position desc
    limit 1;

    if v_target is null then
      select jhs.id into v_target
      from public.job_hiring_stages jhs
      where jhs.job_id = r.job_id
        and jhs.stage_id <> p_stage_id
        and jhs.removed_at is null
        and jhs.position > r.position
      order by jhs.position asc
      limit 1;
    end if;

    if v_target is null then
      if exists (select 1 from public.job_candidate_associations a where a.current_stage_id = r.id)
         or exists (select 1 from public.job_stage_scorecards s where s.stage_instance_id = r.id) then
        select title into v_title from public.jobs where id = r.job_id;
        raise exception 'It is the only stage on %, which has candidates or scorecards in it. Add another stage to that job first.', coalesce(v_title, 'a job');
      end if;
    else
      v_result := public.carry_stage_history_internal(r.id, v_target);
      v_moved := v_moved + coalesce((v_result->>'candidates')::integer, 0);
    end if;
  end loop;
  return v_moved;
end;
$function$;

-- The pipeline summaries count the stages in the plan.
CREATE OR REPLACE FUNCTION public.get_pipeline_job_metrics(job_ids uuid[])
 RETURNS TABLE(job_id uuid, active_candidates integer, stages jsonb, overall_start_count integer, overall_hired_count integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  RETURN QUERY
  WITH job_stages_data AS (
    SELECT
      jhs.job_id,
      jhs.id as jhs_id,
      jhs.position,
      js.id as stage_id,
      js.stage_name,
      js.stage_type
    FROM public.job_hiring_stages jhs
    JOIN public.job_stages js ON js.id = jhs.stage_id
    WHERE jhs.job_id = ANY(job_ids) AND jhs.removed_at IS NULL
  ),
  stage_counts AS (
    SELECT
      jsd.job_id,
      jsd.jhs_id,
      jsd.stage_id,
      jsd.stage_name,
      jsd.stage_type,
      jsd.position,
      COUNT(jca.id) as count_in_stage
    FROM job_stages_data jsd
    LEFT JOIN public.job_candidate_associations jca
      ON jca.current_stage_id = jsd.jhs_id
      AND jca.status = 'active'
    GROUP BY jsd.job_id, jsd.jhs_id, jsd.stage_id, jsd.stage_name, jsd.stage_type, jsd.position
  ),
  first_stage_counts AS (
    SELECT
      sc.job_id,
      sc.count_in_stage as first_count
    FROM stage_counts sc
    WHERE sc.position = (SELECT MIN(position) FROM stage_counts sc2 WHERE sc2.job_id = sc.job_id)
  ),
  hired_counts AS (
    SELECT
      jca.job_id,
      COUNT(*) as hired_count
    FROM public.job_candidate_associations jca
    WHERE jca.job_id = ANY(job_ids) AND jca.status = 'hired'
    GROUP BY jca.job_id
  )
  SELECT
    j.id as job_id,
    COALESCE((
      SELECT COUNT(*)::integer
      FROM public.job_candidate_associations jca2
      JOIN public.job_hiring_stages jhs2 ON jhs2.id = jca2.current_stage_id
      JOIN public.job_stages js2 ON js2.id = jhs2.stage_id
      WHERE jca2.job_id = j.id
        AND jca2.status = 'active'
        AND js2.stage_type NOT IN ('offer', 'onboarding')
    ), 0) as active_candidates,
    COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'stage_id', sc.stage_id,
          'stage_name', sc.stage_name,
          'stage_type', sc.stage_type,
          'count_in_stage', sc.count_in_stage,
          'position', sc.position
        ) ORDER BY sc.position
      )
      FROM stage_counts sc
      WHERE sc.job_id = j.id
    ), '[]'::jsonb) as stages,
    COALESCE((SELECT fsc.first_count::integer FROM first_stage_counts fsc WHERE fsc.job_id = j.id), 0) as overall_start_count,
    COALESCE((SELECT hc.hired_count::integer FROM hired_counts hc WHERE hc.job_id = j.id), 0) as overall_hired_count
  FROM unnest(job_ids) as j(id);
END;
$function$;

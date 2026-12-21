-- Gio Helper acts in Gio ATS, Phase 1 (Allan, 2026-12-21: "Gio Helper should do things in
-- the ATS ... add candidates, move candidates, reject them, send emails"; "Agree with all
-- the recommendations").
--
-- Gio Helper moves, rejects and restores candidates through these functions, called as the
-- recruiter (their own sign-in), so it can never do more than they could in the app:
--   helper_move_stage        move someone to a stage of the job's live plan; moving forward
--                            out of a stage that requires a scorecard waits for it, as the
--                            app's Advance does (checkScorecardGate)
--   helper_undo_move         put back the stage and the day they entered it, if nobody moved
--                            them since
--   helper_reject_preview    what a rejection would do, per person, for the panel's card
--   helper_reject            reject with a reason; the rejection email waits in
--                            scheduled_emails (in 2 minutes, or 9:00 the next morning), so
--                            send-scheduled-emails sends it like every other rejection email
--   helper_restore           bring a rejected candidate back (the database's own restore rule
--                            cancels a rejection email still waiting)
-- Who may act is the rule on job_candidate_associations' update policy
-- (helper_can_act_on_job). Nothing here removes a record. Every Activity line these write is
-- marked `via: 'gio_helper'`, which the feed shows as "Gio Helper for <name>".
-- Errors: GHA01 not found or not allowed · GHA02 not in a state for it · GHA03 not a live
-- stage of the job · GHA04 a scorecard is owed · GHA05 moved since · GHA06 no such reason or
-- template · GHA07 the email can't go (no address, sender or template) · GHA08 bad input.

-- ---------- internal helpers (not callable from outside) ----------

create or replace function public.helper_can_act_on_job(p_job uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null
     and exists (select 1 from public.jobs j where j.id = p_job)
     and (public.get_user_type_secure() = 'platform_admin'
          or public.is_user_assigned_to_job(p_job)
          or public.user_has_org_hierarchy_access((select j.organization_id from public.jobs j where j.id = p_job)));
$$;

-- Marks the Activity lines this transaction wrote about the candidate on this job.
create or replace function public.helper_mark_activities(p_candidate uuid, p_job uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.activities
     set metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object('via', 'gio_helper')
   where entity_type = 'candidate'
     and entity_id = p_candidate
     and created_at = now()
     and (metadata->>'job_id' = p_job::text or metadata->>'job_id' is null);
$$;

-- The app's scorecard rule (src/utils/scorecardGate.ts), on the server: null when the stage
-- doesn't require a scorecard, -1 when it does and nobody is set to interview, else how many
-- interviewers still owe one (0: free to move on).
create or replace function public.helper_scorecards_owed(p_stage uuid, p_association uuid)
returns integer
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  _req boolean;
  _expected uuid[];
  _owed integer;
begin
  select require_scorecard into _req from public.job_hiring_stages where id = p_stage;
  if not coalesce(_req, false) then
    return null;
  end if;

  select array_agg(distinct u) into _expected
    from (
      select b.interviewer_id as u
        from public.scheduled_bookings b
       where b.job_hiring_stage_id = p_stage
         and b.job_candidate_association_id = p_association
         and b.status <> 'cancelled'
         and b.interviewer_id is not null
      union
      select at.user_id
        from public.scheduled_booking_attendees at
        join public.scheduled_bookings b on b.id = at.booking_id
       where b.job_hiring_stage_id = p_stage
         and b.job_candidate_association_id = p_association
         and b.status <> 'cancelled'
         and at.user_id is not null
    ) x;

  if _expected is null then
    select array_agg(distinct m.user_id) into _expected
      from public.stage_interviewer_assignments s
      join public.members m on m.id = s.member_id
     where s.job_hiring_stage_id = p_stage
       and s.assignment_type = 'required'
       and m.user_id is not null;
  end if;

  if _expected is null then
    return -1;
  end if;

  select count(*) into _owed
    from unnest(_expected) e(u)
   where not exists (
     select 1 from public.job_stage_scorecards sc
      where sc.stage_instance_id = p_stage
        and sc.association_id = p_association
        and sc.moved_from_stage_name is null
        and sc.created_by = e.u
        and not coalesce(sc.is_ai_draft, false)
        and sc.rating is not null);
  return _owed;
end;
$$;

create or replace function public.helper_stage_name(p_stage uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(nullif(btrim(jhs.custom_stage_name), ''), js.stage_name, 'Stage')
    from public.job_hiring_stages jhs
    left join public.job_stages js on js.id = jhs.stage_id
   where jhs.id = p_stage;
$$;

-- ---------- moves ----------

create or replace function public.helper_move_stage(p_job uuid, p_candidate uuid, p_stage uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  a public.job_candidate_associations;
  _name text;
  _cur_pos integer;
  _tgt_pos integer;
  _owed integer;
  _from_name text;
  _to_name text;
  _sends text[];
begin
  if auth.uid() is null then
    raise exception 'Sign in first.' using errcode = '28000';
  end if;
  select * into a from public.job_candidate_associations
   where job_id = p_job and candidate_id = p_candidate
   for update;
  if a.id is null or not public.helper_can_act_on_job(p_job) then
    raise exception 'That candidate isn''t in a job you can work on.' using errcode = 'GHA01';
  end if;
  select coalesce(nullif(btrim(candidate_name), ''), 'Unnamed candidate') into _name
    from public.candidates where id = p_candidate;
  if lower(coalesce(a.status, 'active')) not in ('active', 'new') then
    raise exception '% isn''t active in this job (%).', _name, lower(a.status) using errcode = 'GHA02';
  end if;

  select position into _tgt_pos from public.job_hiring_stages
   where id = p_stage and job_id = p_job and removed_at is null;
  if _tgt_pos is null then
    raise exception 'That stage isn''t in this job''s plan.' using errcode = 'GHA03';
  end if;
  _to_name := public.helper_stage_name(p_stage);
  _from_name := public.helper_stage_name(a.current_stage_id);

  if a.current_stage_id = p_stage then
    return jsonb_build_object('unchanged', true, 'candidate_id', p_candidate, 'candidate_name', _name,
                              'to_stage_id', p_stage, 'to_stage_name', _to_name);
  end if;

  select position into _cur_pos from public.job_hiring_stages where id = a.current_stage_id;
  if _cur_pos is not null and _tgt_pos > _cur_pos then
    _owed := public.helper_scorecards_owed(a.current_stage_id, a.id);
    if _owed = -1 then
      raise exception '% needs a scorecard to move on, and nobody is set to interview % yet.', _from_name, _name
        using errcode = 'GHA04';
    elsif _owed > 0 then
      raise exception '% needs a scorecard to move on: % interviewer% still owe% one for %.',
        _from_name, _owed, case when _owed = 1 then '' else 's' end, case when _owed = 1 then 's' else '' end, _name
        using errcode = 'GHA04';
    end if;
  end if;

  select array_agg(coalesce(nullif(btrim(sa.name), ''), sa.action::text) order by sa.position nulls last, sa.created_at)
    into _sends
    from public.stage_automations sa
   where sa.job_hiring_stage_id = p_stage and sa.is_active;

  update public.job_candidate_associations
     set current_stage_id = p_stage,
         pipeline_position = null,
         booking_link_sent_at = null,
         entered_stage_at = now()
   where id = a.id;

  perform public.helper_mark_activities(p_candidate, p_job);

  return jsonb_build_object(
    'candidate_id', p_candidate,
    'candidate_name', _name,
    'from_stage_id', a.current_stage_id,
    'from_stage_name', _from_name,
    'from_entered_at', a.entered_stage_at,
    'to_stage_id', p_stage,
    'to_stage_name', _to_name,
    'stage_automations', coalesce(to_jsonb(_sends), '[]'::jsonb));
end;
$$;

create or replace function public.helper_undo_move(
  p_job uuid, p_candidate uuid, p_moved_to uuid, p_back_to uuid, p_entered_at timestamptz)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  a public.job_candidate_associations;
  _name text;
begin
  if auth.uid() is null then
    raise exception 'Sign in first.' using errcode = '28000';
  end if;
  select * into a from public.job_candidate_associations
   where job_id = p_job and candidate_id = p_candidate
   for update;
  if a.id is null or not public.helper_can_act_on_job(p_job) then
    raise exception 'That candidate isn''t in a job you can work on.' using errcode = 'GHA01';
  end if;
  select coalesce(nullif(btrim(candidate_name), ''), 'Unnamed candidate') into _name
    from public.candidates where id = p_candidate;
  if a.current_stage_id is distinct from p_moved_to then
    raise exception '% was moved again since, so this can''t be undone.', _name using errcode = 'GHA05';
  end if;
  if lower(coalesce(a.status, 'active')) not in ('active', 'new') then
    raise exception '% isn''t active in this job (%).', _name, lower(a.status) using errcode = 'GHA02';
  end if;
  if p_back_to is null or not exists (
       select 1 from public.job_hiring_stages
        where id = p_back_to and job_id = p_job and removed_at is null) then
    raise exception 'That stage isn''t in this job''s plan any more.' using errcode = 'GHA03';
  end if;

  update public.job_candidate_associations
     set current_stage_id = p_back_to,
         pipeline_position = null
   where id = a.id;
  -- assign_pipeline_position stamps entered_stage_at on every stage change, so the day they
  -- entered the stage goes back in its own step, once the stage is theirs again.
  if p_entered_at is not null then
    update public.job_candidate_associations set entered_stage_at = p_entered_at where id = a.id;
  end if;

  perform public.helper_mark_activities(p_candidate, p_job);
  return jsonb_build_object('candidate_id', p_candidate, 'candidate_name', _name,
                            'stage_id', p_back_to, 'stage_name', public.helper_stage_name(p_back_to));
end;
$$;

-- ---------- rejections ----------

-- Who sends a rejection Gio Helper queues: the recruiter's own mailbox, else the job's sender.
create or replace function public.helper_rejection_sender(p_job uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select i.email_address from public.user_mail_identities i
      where i.user_id = auth.uid() and i.is_active
      order by i.is_default desc, i.created_at
      limit 1),
    public.job_rejection_sender(p_job));
$$;

-- The template a rejection uses: the one asked for, else the job's, else one for the reason,
-- else the workspace's own, else a shared one (job_auto_reject's order).
create or replace function public.helper_rejection_template(p_job uuid, p_reason uuid, p_template uuid)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select t.id
    from public.rejection_email_templates t
    join public.jobs j on j.id = p_job
    left join public.job_settings s on s.job_id = p_job
   where t.is_active
     and (t.tenant_id = j.tenant_id or t.tenant_id is null)
   order by (t.id = p_template) desc nulls last,
            (t.id = s.reject_template_id) desc nulls last,
            (t.rejection_reason_id = p_reason) desc nulls last,
            (t.tenant_id is not null) desc,
            t.created_at
   limit 1;
$$;

create or replace function public.helper_reject_preview(p_job uuid, p_candidates uuid[])
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  j record;
  _sender text;
  _people jsonb;
begin
  if auth.uid() is null then
    raise exception 'Sign in first.' using errcode = '28000';
  end if;
  if not public.helper_can_act_on_job(p_job) then
    raise exception 'That isn''t a job you can work on.' using errcode = 'GHA01';
  end if;
  if coalesce(array_length(p_candidates, 1), 0) not between 1 and 50 then
    raise exception 'Name between 1 and 50 people.' using errcode = 'GHA08';
  end if;
  select id, title, tenant_id into j from public.jobs where id = p_job;
  _sender := public.helper_rejection_sender(p_job);

  select coalesce(jsonb_agg(jsonb_build_object(
           'candidate_id', c.id,
           'name', coalesce(nullif(btrim(c.candidate_name), ''), 'Unnamed candidate'),
           'email', coalesce(nullif(btrim(c.email), ''), nullif(btrim(c.contact_email), '')),
           'stage_name', public.helper_stage_name(a.current_stage_id),
           'status', lower(coalesce(a.status, 'active')),
           'in_job', a.id is not null,
           'upcoming_interviews', (
             select count(*) from public.scheduled_bookings b
              where b.candidate_id = c.id and b.job_id = p_job
                and b.status in ('confirmed', 'rescheduled') and b.scheduled_end > now()))
         order by ord), '[]'::jsonb)
    into _people
    from unnest(p_candidates) with ordinality u(id, ord)
    join public.candidates c on c.id = u.id
    left join public.job_candidate_associations a on a.job_id = p_job and a.candidate_id = c.id;

  return jsonb_build_object(
    'job_id', p_job,
    'job_title', j.title,
    'sender', _sender,
    'morning_at', case when _sender is not null then public.next_morning_nine(_sender) end,
    'default_template_id', public.helper_rejection_template(p_job, null, null),
    'reasons', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name)
                                          order by (r.tenant_id is not null) desc, r.display_order nulls last, r.name), '[]'::jsonb)
                  from public.rejection_reasons r
                 where r.is_active and (r.tenant_id = j.tenant_id or r.tenant_id is null)),
    'templates', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'subject', t.subject,
                                                               'reason_id', t.rejection_reason_id)
                                            order by (t.tenant_id is not null) desc, t.name), '[]'::jsonb)
                    from public.rejection_email_templates t
                   where t.is_active and (t.tenant_id = j.tenant_id or t.tenant_id is null)),
    'people', _people);
end;
$$;

create or replace function public.helper_reject(
  p_job uuid, p_candidate uuid, p_reason uuid, p_notes text, p_email text, p_template uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  a public.job_candidate_associations;
  j record;
  c record;
  tpl record;
  _sender text;
  _send_at timestamptz;
  _email_id uuid;
  _interviews uuid[];
begin
  if auth.uid() is null then
    raise exception 'Sign in first.' using errcode = '28000';
  end if;
  if p_email is null or p_email not in ('none', 'soon', 'morning') then
    raise exception 'Say when the email goes: none, soon or morning.' using errcode = 'GHA08';
  end if;
  select * into a from public.job_candidate_associations
   where job_id = p_job and candidate_id = p_candidate
   for update;
  if a.id is null or not public.helper_can_act_on_job(p_job) then
    raise exception 'That candidate isn''t in a job you can work on.' using errcode = 'GHA01';
  end if;
  select id, title, tenant_id, organization_id into j from public.jobs where id = p_job;
  select id, coalesce(nullif(btrim(candidate_name), ''), 'Unnamed candidate') as name,
         coalesce(nullif(btrim(email), ''), nullif(btrim(contact_email), '')) as email
    into c from public.candidates where id = p_candidate;
  if lower(coalesce(a.status, 'active')) not in ('active', 'new') then
    raise exception '% isn''t active in this job (%).', c.name, lower(a.status) using errcode = 'GHA02';
  end if;
  if p_reason is null or not exists (
       select 1 from public.rejection_reasons r
        where r.id = p_reason and r.is_active and (r.tenant_id = j.tenant_id or r.tenant_id is null)) then
    raise exception 'Pick one of the workspace''s rejection reasons.' using errcode = 'GHA06';
  end if;
  if p_template is not null and not exists (
       select 1 from public.rejection_email_templates t
        where t.id = p_template and t.is_active and (t.tenant_id = j.tenant_id or t.tenant_id is null)) then
    raise exception 'That rejection template isn''t one of the workspace''s.' using errcode = 'GHA06';
  end if;

  if p_email <> 'none' then
    if c.email is null then
      raise exception '% has no email address on file.', c.name using errcode = 'GHA07';
    end if;
    _sender := public.helper_rejection_sender(p_job);
    if _sender is null then
      raise exception 'Nobody on this job has a connected mailbox to send from.' using errcode = 'GHA07';
    end if;
    select t.id, t.subject, t.body into tpl
      from public.rejection_email_templates t
     where t.id = public.helper_rejection_template(p_job, p_reason, p_template);
    if tpl.id is null then
      raise exception 'There''s no rejection email template to send.' using errcode = 'GHA07';
    end if;
    _send_at := case p_email when 'soon' then now() + interval '2 minutes'
                             else public.next_morning_nine(_sender) end;
  end if;

  select array_agg(b.id) into _interviews
    from public.scheduled_bookings b
   where b.candidate_id = p_candidate and b.job_id = p_job
     and b.status in ('confirmed', 'rescheduled') and b.scheduled_end > now();

  update public.job_candidate_associations
     set status = 'rejected',
         rejection_reason_id = p_reason,
         rejection_notes = nullif(btrim(coalesce(p_notes, '')), ''),
         rejected_at = now(),
         rejected_by = auth.uid(),
         rejection_email_scheduled_for = _send_at
   where id = a.id;

  if _send_at is not null then
    insert into public.scheduled_emails (tenant_id, organization_id, scheduled_for, status, email_type, from_email,
                                         to_emails, subject, body_html, candidate_id, job_id, association_id,
                                         jhs_id, rejection_reason_id, created_by)
    values (j.tenant_id, j.organization_id, _send_at, 'pending', 'rejection', _sender,
            array[c.email], tpl.subject, tpl.body, p_candidate, p_job, a.id,
            a.current_stage_id, p_reason, auth.uid())
    returning id into _email_id;
  end if;

  perform public.helper_mark_activities(p_candidate, p_job);

  return jsonb_build_object(
    'candidate_id', p_candidate,
    'candidate_name', c.name,
    'stage_name', public.helper_stage_name(a.current_stage_id),
    'email_id', _email_id,
    'email_at', _send_at,
    'email_to', case when _send_at is not null then c.email end,
    'email_from', _sender,
    'email_subject', tpl.subject,
    'interviews_to_cancel', coalesce(to_jsonb(_interviews), '[]'::jsonb));
end;
$$;

create or replace function public.helper_restore(p_job uuid, p_candidate uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  a public.job_candidate_associations;
  _name text;
  _waiting boolean;
begin
  if auth.uid() is null then
    raise exception 'Sign in first.' using errcode = '28000';
  end if;
  select * into a from public.job_candidate_associations
   where job_id = p_job and candidate_id = p_candidate
   for update;
  if a.id is null or not public.helper_can_act_on_job(p_job) then
    raise exception 'That candidate isn''t in a job you can work on.' using errcode = 'GHA01';
  end if;
  select coalesce(nullif(btrim(candidate_name), ''), 'Unnamed candidate') into _name
    from public.candidates where id = p_candidate;
  if lower(coalesce(a.status, '')) <> 'rejected' then
    raise exception '% isn''t rejected in this job.', _name using errcode = 'GHA02';
  end if;
  if a.current_stage_id is not null and exists (
       select 1 from public.job_hiring_stages where id = a.current_stage_id and removed_at is not null) then
    raise exception '%''s stage was taken out of the plan; restore them in the app and pick a stage.', _name
      using errcode = 'GHA03';
  end if;
  _waiting := exists (select 1 from public.scheduled_emails
                       where association_id = a.id and email_type = 'rejection' and status = 'pending');

  update public.job_candidate_associations set status = 'active' where id = a.id;

  perform public.helper_mark_activities(p_candidate, p_job);
  return jsonb_build_object('candidate_id', p_candidate, 'candidate_name', _name,
                            'stage_name', public.helper_stage_name(a.current_stage_id),
                            'email_cancelled', _waiting);
end;
$$;

-- ---------- who may call what ----------

revoke all on function public.helper_can_act_on_job(uuid) from public, anon, authenticated;
revoke all on function public.helper_mark_activities(uuid, uuid) from public, anon, authenticated;
revoke all on function public.helper_scorecards_owed(uuid, uuid) from public, anon, authenticated;
revoke all on function public.helper_stage_name(uuid) from public, anon, authenticated;
revoke all on function public.helper_rejection_sender(uuid) from public, anon, authenticated;
revoke all on function public.helper_rejection_template(uuid, uuid, uuid) from public, anon, authenticated;

revoke all on function public.helper_move_stage(uuid, uuid, uuid) from public, anon;
revoke all on function public.helper_undo_move(uuid, uuid, uuid, uuid, timestamptz) from public, anon;
revoke all on function public.helper_reject_preview(uuid, uuid[]) from public, anon;
revoke all on function public.helper_reject(uuid, uuid, uuid, text, text, uuid) from public, anon;
revoke all on function public.helper_restore(uuid, uuid) from public, anon;
grant execute on function public.helper_move_stage(uuid, uuid, uuid) to authenticated;
grant execute on function public.helper_undo_move(uuid, uuid, uuid, uuid, timestamptz) to authenticated;
grant execute on function public.helper_reject_preview(uuid, uuid[]) to authenticated;
grant execute on function public.helper_reject(uuid, uuid, uuid, text, text, uuid) to authenticated;
grant execute on function public.helper_restore(uuid, uuid) to authenticated;

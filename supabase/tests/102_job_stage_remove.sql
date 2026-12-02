-- Rolled-back test for job_stage_remove (run after the migration in one
-- transaction). Takes the busiest stage with booked interviews and candidates
-- in it, removes it as someone who manages the job, and checks the plan, the
-- history and the guards. Ends by raising its result: nothing is kept.
do $t$
declare
  st public.job_hiring_stages;
  prev uuid;
  boss uuid;
  outsider uuid;
  cand uuid;
  dflt uuid;
  a jsonb;
  code text;
  n_book int; n_cards int; n_cands int;
  r text := '';
begin
  select h.* into st from public.job_hiring_stages h join public.job_stages s on s.id = h.stage_id
   where not s.is_default and h.removed_at is null
     and exists (select 1 from public.scheduled_bookings b where b.job_hiring_stage_id = h.id)
     and exists (select 1 from public.job_candidate_associations x where x.current_stage_id = h.id)
   order by (select count(*) from public.job_stage_scorecards c where c.stage_instance_id = h.id) desc
   limit 1;
  select h.id into prev from public.job_hiring_stages h
   where h.job_id = st.job_id and h.removed_at is null and h.position < st.position order by h.position desc limit 1;
  select count(*) into n_book from public.scheduled_bookings where job_hiring_stage_id = st.id;
  select count(*) into n_cards from public.job_stage_scorecards where stage_instance_id = st.id;
  select count(*) into n_cands from public.job_candidate_associations where current_stage_id = st.id;

  -- Someone who manages the job: an active admin of its workspace.
  select m.user_id into boss from public.members m join public.jobs j on j.tenant_id = m.tenant_id
   where j.id = st.job_id and m.user_status = 'active' and m.system_role = 'admin' order by m.created_at limit 1;
  select m.user_id into outsider from public.members m join public.jobs j on j.tenant_id = m.tenant_id
   where j.id = st.job_id and m.user_status = 'active' and m.system_role = 'member' and m.user_type = 'member'
     and not exists (select 1 from public.job_assignments ja where ja.job_id = j.id and ja.user_id = m.user_id and ja.deleted_at is null)
   order by m.created_at limit 1;

  r := 'has_history=' || public.job_stage_has_history(st.id)::text;                         -- true

  perform set_config('request.jwt.claims', json_build_object('sub', outsider, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', outsider::text, true);
  begin perform public.job_stage_remove(st.id, prev); code := 'none'; exception when others then code := sqlstate; end;
  r := r || ' outsider=' || code;                                                            -- GJS02

  perform set_config('request.jwt.claims', json_build_object('sub', boss, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', boss::text, true);
  begin perform public.job_stage_remove(st.id, null); code := 'none'; exception when others then code := sqlstate; end;
  r := r || ' no_target=' || code;                                                           -- GJS04
  begin perform public.job_stage_remove(st.id, st.id); code := 'none'; exception when others then code := sqlstate; end;
  r := r || ' self_target=' || code;                                                         -- GJS04

  a := public.job_stage_remove(st.id, prev);
  r := r || ' moved=' || (a->>'candidates_moved') || '/' || n_cands
    || ' removed=' || ((select removed_at from public.job_hiring_stages where id = st.id) is not null)::text
    || ' pos_parked=' || ((select position from public.job_hiring_stages where id = st.id) > 100000)::text
    || ' plan_1_to_n=' || (select (min(position) = 1 and max(position) = count(*))::text
                             from public.job_hiring_stages where job_id = st.job_id and removed_at is null)
    || ' bookings_kept=' || ((select count(*) from public.scheduled_bookings where job_hiring_stage_id = st.id) = n_book)::text
    || ' cards_kept=' || ((select count(*) from public.job_stage_scorecards where stage_instance_id = st.id) = n_cards)::text
    || ' entry_live=' || ((select removed_at is null from public.job_hiring_stages where id = public.job_entry_stage(st.job_id)))::text;

  -- Nobody goes back into it.
  select id into cand from public.job_candidate_associations where current_stage_id = prev limit 1;
  begin
    update public.job_candidate_associations set current_stage_id = st.id where id = cand;
    code := 'none';
  exception when others then code := sqlstate; end;
  r := r || ' move_in=' || code;                                                             -- GJS01

  -- The plan saves with the stages still in it.
  perform public.job_plan_order(st.job_id,
    (select array_agg(id order by position) from public.job_hiring_stages where job_id = st.job_id and removed_at is null));
  r := r || ' plan_saves=ok';

  begin perform public.job_stage_remove(st.id, prev); code := 'none'; exception when others then code := sqlstate; end;
  r := r || ' again=' || code;                                                               -- GJS03

  perform public.job_stage_restore(st.id);
  r := r || ' restored=' || ((select removed_at is null from public.job_hiring_stages where id = st.id))::text  -- true
    || ' plan_1_to_n=' || (select (min(position) = 1 and max(position) = count(*))::text
                             from public.job_hiring_stages where job_id = st.job_id and removed_at is null);

  -- The first of a default stage stays.
  select h.id into dflt from public.job_hiring_stages h join public.job_stages s on s.id = h.stage_id
   where h.job_id = st.job_id and s.is_default and h.removed_at is null order by h.position limit 1;
  begin perform public.job_stage_remove(dflt, prev); code := 'none'; exception when others then code := sqlstate; end;
  r := r || ' default=' || code;                                                             -- GJS06

  raise exception 'RESULT %', r;
end $t$;

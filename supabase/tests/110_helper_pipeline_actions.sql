-- Gio Helper's pipeline functions: a move forward and its Undo (stage and the day they
-- entered it put back), an Undo after someone moved them again is refused, a stage that
-- requires a scorecard holds a move forward but not back, a stage outside the plan and an
-- outsider are refused; the rejection preview, a rejection with its email waiting (or
-- refused without a sender), a second rejection refused, a made-up reason refused, a restore
-- that cancels the waiting email; every Activity line marked as Gio Helper's; the internal
-- helpers and the anonymous caller refused. Runs in Virgilio's tenant on a test candidate and
-- ends by raising its result: nothing is kept.
do $t$
declare
  tenant uuid := '5ba7b145-f251-4b18-8900-724cb06028ab';
  actor uuid; outsider uuid; job uuid; s1 uuid; s2 uuid; cand uuid; assoc uuid; reason uuid;
  r jsonb; entered timestamptz; okay boolean; code text; sender text; n int;
begin
  create temp table t_results (check_name text, ok boolean);
  grant insert, select on t_results to authenticated, anon;
  select m.user_id into actor from public.members m
   where m.tenant_id = tenant and m.user_status = 'active' and m.system_role = 'admin' and m.user_id is not null
   order by m.created_at limit 1;
  outsider := gen_random_uuid(); -- a sign-in that belongs to no workspace
  select j.id into job from public.jobs j
   where j.tenant_id = tenant and j.status = 'open'
     and (select count(*) from public.job_hiring_stages s where s.job_id = j.id and s.removed_at is null) >= 3
   order by j.created_at desc limit 1;
  select id into s1 from public.job_hiring_stages where job_id = job and removed_at is null order by position offset 1 limit 1;
  select id into s2 from public.job_hiring_stages where job_id = job and removed_at is null order by position offset 2 limit 1;
  update public.job_hiring_stages set require_scorecard = false where id in (s1, s2);
  select id into reason from public.rejection_reasons where is_active and (tenant_id = tenant or tenant_id is null) order by created_at limit 1;

  insert into public.candidates (tenant_id, candidate_name, email) values (tenant, 'TEST Gio Helper Person', 'gio-helper-test@example.com') returning id into cand;
  insert into public.job_candidate_associations (job_id, candidate_id, current_stage_id, status, entered_stage_at)
  values (job, cand, s1, 'active', now() - interval '3 days') returning id, entered_stage_at into assoc, entered;

  perform set_config('request.jwt.claims', json_build_object('sub', actor, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  -- 1. Forward, then Undo.
  r := public.helper_move_stage(job, cand, s2);
  insert into t_results select 'move_forward', (r->>'to_stage_id')::uuid = s2 and (r->>'from_stage_id')::uuid = s1;
  r := public.helper_undo_move(job, cand, s2, s1, entered);
  execute 'reset role';
  insert into t_results select 'undo_puts_back', (select current_stage_id = s1 and entered_stage_at = entered from public.job_candidate_associations where id = assoc);
  insert into t_results select 'moves_marked', (select count(*) >= 2 from public.activities
     where entity_id = cand and activity_type = 'candidate_stage_changed' and metadata->>'via' = 'gio_helper');
  execute 'set local role authenticated';

  -- 2. Undo after a later move: refused.
  begin
    perform public.helper_undo_move(job, cand, s2, s1, entered); okay := false;
  exception when others then okay := sqlstate = 'GHA05'; end;
  insert into t_results select 'undo_after_move_refused', okay;

  -- 3. The scorecard rule holds a move forward, not back.
  execute 'reset role';
  update public.job_hiring_stages set require_scorecard = true where id in (s1, s2);
  execute 'set local role authenticated';
  begin
    perform public.helper_move_stage(job, cand, s2); okay := false;
  exception when others then okay := sqlstate = 'GHA04'; end;
  insert into t_results select 'scorecard_holds_forward', okay;
  execute 'reset role';
  update public.job_candidate_associations set current_stage_id = s2 where id = assoc;
  execute 'set local role authenticated';
  r := public.helper_move_stage(job, cand, s1);
  insert into t_results select 'back_not_held', (r->>'to_stage_id')::uuid = s1;

  -- 4. Not a stage of the plan; an outsider.
  begin
    perform public.helper_move_stage(job, cand, gen_random_uuid()); okay := false;
  exception when others then okay := sqlstate = 'GHA03'; end;
  insert into t_results select 'unknown_stage_refused', okay;
  perform set_config('request.jwt.claims', json_build_object('sub', outsider, 'role', 'authenticated')::text, true);
  begin
    perform public.helper_move_stage(job, cand, s2); okay := false;
  exception when others then okay := sqlstate = 'GHA01'; end;
  insert into t_results select 'outsider_refused', okay;
  perform set_config('request.jwt.claims', json_build_object('sub', actor, 'role', 'authenticated')::text, true);

  -- 5. The preview.
  r := public.helper_reject_preview(job, array[cand]);
  insert into t_results select 'preview_person', r->'people'->0->>'name' = 'TEST Gio Helper Person'
     and r->'people'->0->>'email' = 'gio-helper-test@example.com' and jsonb_array_length(r->'reasons') > 0;
  sender := r->>'sender';

  -- 6. A made-up reason; then the rejection, its email waiting when someone can send it.
  begin
    perform public.helper_reject(job, cand, gen_random_uuid(), null, 'none', null); okay := false;
  exception when others then okay := sqlstate = 'GHA06'; end;
  insert into t_results select 'made_up_reason_refused', okay;
  if sender is null then
    begin
      perform public.helper_reject(job, cand, reason, null, 'soon', null); okay := false;
    exception when others then okay := sqlstate = 'GHA07'; end;
    insert into t_results select 'email_needs_sender', okay;
    r := public.helper_reject(job, cand, reason, 'TEST note', 'none', null);
  else
    r := public.helper_reject(job, cand, reason, 'TEST note', 'soon', null);
  end if;
  execute 'reset role';
  insert into t_results select 'rejected', (select status = 'rejected' and rejected_by = actor and rejection_reason_id = reason
     from public.job_candidate_associations where id = assoc);
  if sender is not null then
    insert into t_results select 'email_waits', (select status = 'pending' and created_by = actor and jhs_id = s1
         and scheduled_for > now() + interval '1 minute' and to_emails = array['gio-helper-test@example.com']
       from public.scheduled_emails where id = (r->>'email_id')::uuid);
  end if;
  insert into t_results select 'reject_marked', exists (select 1 from public.activities
     where entity_id = cand and activity_type = 'candidate_status_changed' and metadata->>'via' = 'gio_helper');
  execute 'set local role authenticated';

  -- 7. Twice: refused. Then restored, the waiting email cancelled.
  begin
    perform public.helper_reject(job, cand, reason, null, 'none', null); okay := false;
  exception when others then okay := sqlstate = 'GHA02'; end;
  insert into t_results select 'reject_twice_refused', okay;
  r := public.helper_restore(job, cand);
  execute 'reset role';
  insert into t_results select 'restored', (select status = 'active' and rejected_at is null from public.job_candidate_associations where id = assoc);
  if sender is not null then
    insert into t_results select 'restore_cancels_email', (select status = 'cancelled' and cancel_reason = 'restored'
       from public.scheduled_emails where association_id = assoc and email_type = 'rejection');
  end if;

  -- 8. The internal helpers and the anonymous caller.
  execute 'set local role authenticated';
  begin
    perform public.helper_mark_activities(cand, job); okay := false;
  exception when others then okay := sqlstate = '42501'; end;
  insert into t_results select 'internal_refused', okay;
  execute 'reset role';
  execute 'set local role anon';
  begin
    perform public.helper_move_stage(job, cand, s2); okay := false;
  exception when others then okay := sqlstate = '42501'; end;
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
  insert into t_results select 'anon_refused', okay;

  raise exception 'RESULTS %', (select string_agg(check_name || '=' || ok, ' | ' order by check_name) from t_results);
end $t$;

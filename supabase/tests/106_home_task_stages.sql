-- Rolled-back test for the home_task_stages migration (run after it in one
-- transaction). The last statement raises with the results, so nothing is kept.
-- 2026-12-17: ids_ok=true backfill=5 iq_live=1 made=true code_len=10 open=true
-- outsider_send=GHT01 sent=true due_days=5 sent_line=1 view_state=open opened=true
-- lower_code=true bad_code=null after_submit=replace items=1 bells=1 late=false
-- slack_known=true mailed=true queued=1 outsider_queued=0
-- replaced_items=1 kind=file updated_line=1 missing_file=GHT04 wrong_folder=GHT04
-- rec_queued_after=0 scored_state=locked scored_submit=GHT03 reopened_state=replace
-- team_items=1 shown=false left=left_stage left_submit=GHT02 back_open=true still_one=1
-- rejected=rejected live_is_task=false switched_tasks=0/0 auth_view=false
-- auth_submit=false anon_view=false auth_log=false auth_sent_as=false
-- auth_send=true anon_queue=false auth_recipients=false outsider_reads=0 recruiter_reads=1

do $t$
declare
  r text := '';
  v_job uuid;
  v_stage uuid;          -- the home-task stage
  v_other uuid;          -- another stage of the same plan
  v_assoc uuid;
  v_cand uuid;
  rec uuid;
  outsider uuid;
  t public.home_tasks;
  v jsonb;
  code text;
  got text;
  v_path text;
  v_bells int;
  n int;
begin
  -- An open job whose plan has a home-task stage and a Recruiter.
  select h.job_id, h.id, ja.user_id into v_job, v_stage, rec
    from job_hiring_stages h
    join job_stages s on s.id = h.stage_id and s.stage_type = 'assessment'
    join jobs j on j.id = h.job_id and j.status = 'open' and j.deleted_at is null
    join job_assignments ja on ja.job_id = j.id and ja.role = 'recruiter' and ja.deleted_at is null
    join members m on m.user_id = ja.user_id and m.tenant_id = j.tenant_id and m.user_status = 'active'
   where h.removed_at is null and coalesce(h.assessment_mode, 'home_task') = 'home_task'
   order by (select count(*) from job_candidate_associations a where a.job_id = j.id) desc
   limit 1;
  select h.id into v_other from job_hiring_stages h
   where h.job_id = v_job and h.id <> v_stage and h.removed_at is null order by h.position limit 1;
  select a.id, a.candidate_id into v_assoc, v_cand from job_candidate_associations a
   where a.job_id = v_job and a.current_stage_id = v_other and coalesce(lower(a.status), '') not in ('rejected', 'withdrawn', 'hired')
   limit 1;
  -- An active member of the workspace with no seat on the job and no admin rights.
  select m.user_id into outsider from members m join jobs j on j.tenant_id = m.tenant_id
   where j.id = v_job and m.user_status = 'active' and coalesce(m.system_role::text, '') <> 'admin'
     and m.user_type::text not in ('platform_admin', 'workspace_owner')
     and not exists (select 1 from job_assignments ja where ja.job_id = v_job and ja.user_id = m.user_id and ja.deleted_at is null)
   limit 1;

  r := 'ids_ok=' || (v_job is not null and v_assoc is not null and outsider is not null)
    || ' backfill=' || (select count(*) from home_tasks)                                              -- candidates already in home-task stages
    || ' iq_live=' || (select count(*) from job_hiring_stages where assessment_mode = 'live');        -- 1

  -- Entering the stage makes the task.
  update job_candidate_associations set current_stage_id = v_stage where id = v_assoc;
  select * into t from home_tasks where association_id = v_assoc and jhs_id = v_stage;
  code := t.code;
  r := r || ' made=' || (t.id is not null) || ' code_len=' || length(code) || ' open=' || (t.closed_at is null);

  -- An outsider can't send it; the Recruiter can, and the deadline starts.
  perform set_config('request.jwt.claims', json_build_object('sub', outsider, 'role', 'authenticated')::text, true);
  got := 'ok';
  begin perform public.home_task_mark_sent(t.id); exception when others then got := sqlstate; end;
  r := r || ' outsider_send=' || got;                                                                -- GHT01
  perform set_config('request.jwt.claims', json_build_object('sub', rec, 'role', 'authenticated')::text, true);
  t := public.home_task_mark_sent(t.id);
  r := r || ' sent=' || (t.sent_at is not null)
    || ' due_days=' || round(extract(epoch from (t.due_at - t.sent_at)) / 86400)                       -- 5
    || ' sent_line=' || (select count(*) from activities where entity_id = v_cand and metadata->>'home_task_id' = t.id::text and metadata->>'event' = 'sent');

  -- The candidate opens it (service side).
  v := public.home_task_public_view(code);
  r := r || ' view_state=' || (v->>'state') || ' opened=' || ((select opened_at from home_tasks where id = t.id) is not null)
    || ' lower_code=' || (public.home_task_public_view(lower(code), false) is not null)              -- true
    || ' bad_code=' || coalesce((public.home_task_public_view('NOPE', false))::text, 'null');          -- null

  -- Hand in a link.
  select count(*) into v_bells from notifications where entity_id = t.id;
  v := public.home_task_public_submit(code, '[]'::jsonb, '[{"url":"https://example.com/work","label":"My deck"}]'::jsonb, 'Thanks!');
  r := r || ' after_submit=' || (v->>'state')                                                       -- replace
    || ' items=' || jsonb_array_length(v->'items')
    || ' bells=' || ((select count(*) from notifications where entity_id = t.id) - v_bells)          -- >= 1
    || ' late=' || (v->>'submitted_late');                                                            -- false

  -- Slack knows the event; the reviewers get the email and a queue row.
  r := r || ' slack_known=' || public.slack_event_known('home_task.submitted')                         -- true
    || ' mailed=' || ((select count(*) from public.home_task_review_recipients(t.id)) > 0);            -- true
  select uid into got from public.home_task_reviewers(v_stage) as x(uid) limit 1;
  perform set_config('request.jwt.claims', json_build_object('sub', got, 'role', 'authenticated')::text, true);
  r := r || ' queued=' || (select count(*) from public.queue_home_tasks() q where q.task_id = t.id);   -- 1
  perform set_config('request.jwt.claims', json_build_object('sub', outsider, 'role', 'authenticated')::text, true);
  r := r || ' outsider_queued=' || (select count(*) from public.queue_home_tasks() q where q.task_id = t.id); -- 0
  perform set_config('request.jwt.claims', json_build_object('sub', rec, 'role', 'authenticated')::text, true);

  -- Hand in again with a file that is in storage: the link is replaced.
  v_path := v_cand::text || '/home-task/' || t.id::text || '/test-brief.pdf';
  insert into storage.objects (bucket_id, name, metadata) values ('candidate-attachments', v_path, '{"size": 10, "mimetype": "application/pdf"}');
  v := public.home_task_public_submit(code, jsonb_build_array(jsonb_build_object('path', v_path, 'name', 'brief.pdf', 'size', 10, 'type', 'application/pdf')), '[]'::jsonb, null);
  r := r || ' replaced_items=' || jsonb_array_length(v->'items') || ' kind=' || (v->'items'->0->>'kind')
    || ' updated_line=' || (select count(*) from activities where entity_id = v_cand and metadata->>'home_task_id' = t.id::text and metadata->>'event' = 'updated');

  -- A file that isn't there is refused.
  got := 'ok';
  begin perform public.home_task_public_submit(code, jsonb_build_array(jsonb_build_object('path', v_cand::text || '/home-task/' || t.id::text || '/missing.pdf')), '[]'::jsonb, null);
  exception when others then got := sqlstate; end;
  r := r || ' missing_file=' || got;                                                                  -- GHT04
  got := 'ok';
  begin perform public.home_task_public_submit(code, jsonb_build_array(jsonb_build_object('path', v_cand::text || '/elsewhere.pdf')), '[]'::jsonb, null);
  exception when others then got := sqlstate; end;
  r := r || ' wrong_folder=' || got;                                                                  -- GHT04

  -- A submitted scorecard locks it; reopening opens it again.
  insert into job_stage_scorecards (association_id, stage_instance_id, job_id, candidate_id, created_by, rating, general_overview, is_ai_draft)
  values (v_assoc, v_stage, v_job, v_cand, rec, 'lean_yes', 'Solid work.', false);
  r := r || ' rec_queued_after=' || (select count(*) from public.queue_home_tasks() q where q.task_id = t.id); -- 0
  got := 'ok';
  begin perform public.home_task_public_submit(code, '[]'::jsonb, '[{"url":"https://example.com/v2"}]'::jsonb, null);
  exception when others then got := sqlstate; end;
  r := r || ' scored_state=' || public.home_task_state(t.id) || ' scored_submit=' || got;           -- locked GHT03
  t := public.home_task_reopen(t.id, now() + interval '2 days');
  r := r || ' reopened_state=' || public.home_task_state(t.id);                                     -- replace

  -- The team adds a link; hide it from the client.
  t := public.home_task_add_items(t.id, '[]'::jsonb, '[{"url":"https://example.com/email-copy","label":"From email"}]'::jsonb);
  t := public.home_task_set_shown(t.id, false);
  r := r || ' team_items=' || (select count(*) from home_task_items where home_task_id = t.id and removed_at is null and added_by = rec)
    || ' shown=' || t.shown_to_client;

  -- Leaving the stage closes it; coming back opens it again; rejecting closes it.
  update job_candidate_associations set current_stage_id = v_other where id = v_assoc;
  got := 'ok';
  begin perform public.home_task_public_submit(code, '[]'::jsonb, '[{"url":"https://example.com/v3"}]'::jsonb, null);
  exception when others then got := sqlstate; end;
  r := r || ' left=' || (select closed_reason from home_tasks where id = t.id) || ' left_submit=' || got;  -- left_stage GHT02
  update job_candidate_associations set current_stage_id = v_stage where id = v_assoc;
  r := r || ' back_open=' || ((select closed_at from home_tasks where id = t.id) is null)
    || ' still_one=' || (select count(*) from home_tasks where association_id = v_assoc);
  update job_candidate_associations set status = 'rejected', rejected_at = now() where id = v_assoc;
  r := r || ' rejected=' || (select closed_reason from home_tasks where id = t.id);

  -- Live mode: no task; switching a stage to home task makes tasks for whoever is in it.
  update job_hiring_stages set assessment_mode = 'live' where id = v_stage;
  r := r || ' live_is_task=' || public.stage_is_home_task(v_stage);
  select count(*) into n from job_candidate_associations a
   where a.current_stage_id = v_stage and coalesce(lower(a.status), '') not in ('rejected', 'withdrawn', 'hired');
  update job_hiring_stages set assessment_mode = 'home_task' where id = v_stage;
  r := r || ' switched_tasks=' || (select count(*) from home_tasks ht join job_candidate_associations a on a.id = ht.association_id
                                     where ht.jhs_id = v_stage and a.current_stage_id = v_stage
                                       and coalesce(lower(a.status), '') not in ('rejected', 'withdrawn', 'hired'))
    || '/' || n;

  -- Privileges.
  r := r || ' auth_view=' || has_function_privilege('authenticated', 'public.home_task_public_view(text, boolean)', 'execute')      -- false
    || ' auth_submit=' || has_function_privilege('authenticated', 'public.home_task_public_submit(text, jsonb, jsonb, text)', 'execute') -- false
    || ' anon_view=' || has_function_privilege('anon', 'public.home_task_public_view(text, boolean)', 'execute')                       -- false
    || ' auth_log=' || has_function_privilege('authenticated', 'public.home_task_log(uuid, text, uuid, text, jsonb)', 'execute')      -- false
    || ' auth_sent_as=' || has_function_privilege('authenticated', 'public.home_task_mark_sent_as(uuid, uuid)', 'execute')            -- false
    || ' auth_send=' || has_function_privilege('authenticated', 'public.home_task_mark_sent(uuid)', 'execute')                        -- true
    || ' anon_queue=' || has_function_privilege('anon', 'public.queue_home_tasks()', 'execute')                                       -- false
    || ' auth_recipients=' || has_function_privilege('authenticated', 'public.home_task_review_recipients(uuid)', 'execute');         -- false

  -- An outsider reads nothing.
  perform set_config('request.jwt.claims', json_build_object('sub', outsider, 'role', 'authenticated')::text, true);
  set local role authenticated;
  r := r || ' outsider_reads=' || (select count(*) from home_tasks where id = t.id);                -- 0
  perform set_config('request.jwt.claims', json_build_object('sub', rec, 'role', 'authenticated')::text, true);
  r := r || ' recruiter_reads=' || (select count(*) from home_tasks where id = t.id);               -- 1
  reset role;

  raise exception 'RESULT %', r;
end $t$;

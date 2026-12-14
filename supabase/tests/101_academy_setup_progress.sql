-- Setup in Gio Academy: person.hired carries the candidate's personal email and still nothing
-- about pay; Academy's person.setup_progress lands on the hire and the view shows it; an
-- unknown hire answers found=false; a message with no candidate or no count is refused.
-- Ends by raising its result: nothing is kept.
do $t$
declare
  tenant uuid := '5ba7b145-f251-4b18-8900-724cb06028ab';
  internal_org uuid; adm uuid;
  cand uuid; job uuid; hired uuid; code text;
  v jsonb; o record; h record; p jsonb;
  r text := '';
begin
  select id into internal_org from public.organizations where tenant_id = tenant and is_internal limit 1;
  select m.user_id into adm from public.members m join public.profiles p on p.user_id = m.user_id
   where m.tenant_id = tenant and m.user_status = 'active' and m.system_role = 'admin' and p.email like '%@%'
   order by m.created_at limit 1;

  insert into public.candidates (candidate_name, tenant_id, email, location_country)
  values ('Setup Test Person', tenant, '  Setup.Test@Gmail.test ', 'Mexico') returning id into cand;
  insert into public.jobs (title, tenant_id, organization_id, status, currency, created_by, department)
  values ('Setup test job', tenant, internal_org, 'open', 'MXN', adm, 'Sales') returning id into job;
  select job_code into code from public.jobs where id = job;
  insert into public.job_candidate_associations (candidate_id, job_id, status, hired_at, hire_start_date)
  values (cand, job, 'hired', now(), current_date + 14) returning id into hired;

  create temp table t_results (check_name text, ok boolean);

  -- The message out: the personal email, lower-case and trimmed; nothing about pay.
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', adm::text, true);
  v := public.academy_send_hire(hired);
  insert into t_results select 'view_no_setup_yet', v->>'setup_done' is null and v->>'setup_total' is null and v->>'setup_at' is null;
  select * into o from public.integration_outbox where target = 'gio_academy' and event = 'person.hired'
   and payload->'payload'->>'candidate_id' = cand::text order by created_at desc limit 1;
  p := o.payload->'payload';
  insert into t_results select 'personal_email_out', p->>'personal_email' = 'setup.test@gmail.test';
  insert into t_results select 'nothing_about_pay', not (p ? 'salary') and not (p ? 'base_salary') and not (p ? 'email')
    and not (p ? 'birth_date') and not (p ? 'phone');
  insert into t_results select 'facts_kept', p->>'full_name' = 'Setup Test Person' and p->>'job_code' = code
    and p->>'department' = 'Sales' and p->>'start_date' = (current_date + 14)::text;

  -- A candidate with no email sends none (within one transaction now() is one moment: the
  -- latest row is the one with the latest key).
  update public.candidates set email = null where id = cand;
  perform pg_sleep(0.002);
  v := public.academy_send_hire(hired);
  select * into o from public.integration_outbox where target = 'gio_academy' and event = 'person.hired'
   and payload->'payload'->>'candidate_id' = cand::text order by idempotency_key desc limit 1;
  insert into t_results select 'no_email_no_key', not (o.payload->'payload' ? 'personal_email');

  -- The message in: Academy says where the plan stands.
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  v := public.academy_hire_setup_progress(jsonb_build_object('candidate_id', cand, 'job_code', code,
         'done', 1, 'total', 7, 'next', 'Create Virgilio email', 'joined', false));
  select * into h from public.academy_hires where association_id = hired;
  insert into t_results select 'progress_kept', (v->>'found')::boolean and h.setup_done = 1 and h.setup_total = 7
    and h.setup_next = 'Create Virgilio email' and h.setup_at is not null and h.academy_email is null and h.joined_at is null;

  -- The work email typed: it lands beside the count; the next item moves on.
  v := public.academy_hire_setup_progress(jsonb_build_object('candidate_id', cand, 'job_code', code,
         'done', 2, 'total', 7, 'next', 'Hardware', 'work_email', 'Setup.Test@virgilio.tech', 'joined', false));
  select * into h from public.academy_hires where association_id = hired;
  insert into t_results select 'work_email_kept', h.setup_done = 2 and h.setup_next = 'Hardware'
    and h.academy_email = 'setup.test@virgilio.tech';

  -- All done: no next item; a later message without the email keeps the one on record.
  v := public.academy_hire_setup_progress(jsonb_build_object('candidate_id', cand, 'job_code', code,
         'done', 7, 'total', 7, 'joined', true));
  select * into h from public.academy_hires where association_id = hired;
  insert into t_results select 'all_done', h.setup_done = 7 and h.setup_total = 7 and h.setup_next is null
    and h.academy_email = 'setup.test@virgilio.tech' and h.joined_at is null;

  -- The view hands the plan to the screens.
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', adm::text, true);
  v := public.academy_hire_view(hired);
  insert into t_results select 'view_setup', (v->>'setup_done')::int = 7 and (v->>'setup_total')::int = 7
    and v->>'setup_at' is not null and v->>'academy_email' = 'setup.test@virgilio.tech';
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);

  -- Refusals and misses.
  v := public.academy_hire_setup_progress(jsonb_build_object('candidate_id', gen_random_uuid(), 'job_code', 'VG-ZZZZ', 'done', 1, 'total', 2));
  insert into t_results select 'unknown_not_found', not (v->>'found')::boolean;
  v := public.academy_hire_setup_progress(jsonb_build_object('candidate_id', cand, 'job_code', 'VG-ZZZZ', 'done', 1, 'total', 2));
  insert into t_results select 'other_job_not_found', not (v->>'found')::boolean;
  begin
    perform public.academy_hire_setup_progress(jsonb_build_object('candidate_id', 'nope', 'done', 1, 'total', 2));
    insert into t_results values ('bad_candidate_id', false);
  exception when others then
    insert into t_results select 'bad_candidate_id', sqlstate = 'GAC04';
  end;
  begin
    perform public.academy_hire_setup_progress(jsonb_build_object('candidate_id', cand, 'job_code', code, 'done', 'many'));
    insert into t_results values ('bad_count', false);
  exception when others then
    insert into t_results select 'bad_count', sqlstate = 'GAC05';
  end;
  select * into h from public.academy_hires where association_id = hired;
  insert into t_results select 'refused_changed_nothing', h.setup_done = 7 and h.setup_next is null;

  select string_agg(check_name || '=' || ok, ' | ' order by check_name) into r from t_results;
  raise exception 'RESULTS % checks, % failed: %', (select count(*) from t_results), (select count(*) from t_results where not ok), r;
end $t$;

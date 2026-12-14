-- Send to Gio Academy: admins and the job's Recruiter send a hire on one of Virgilio's own
-- jobs; the message carries the ATS's facts and nothing about pay; sending again updates
-- the same row; a client job, an application that isn't a hire and anyone else are refused;
-- Academy's person.joined marks the hire and rings the sender once.
-- Ends by raising its result: nothing is kept.
do $t$
declare
  tenant uuid := '5ba7b145-f251-4b18-8900-724cb06028ab';
  internal_org uuid; client_org uuid;
  adm uuid; plain uuid; hm uuid; adm_email text;
  cand uuid; cand2 uuid; job uuid; client_job uuid;
  hired uuid; client_hired uuid; active uuid;
  v jsonb; o record; h record; p jsonb;
  n0 int; n1 int; n int;
  r text := '';
begin
  select id into internal_org from public.organizations where tenant_id = tenant and is_internal limit 1;
  select id into client_org from public.organizations where tenant_id = tenant and not is_internal and org_kind = 'client' limit 1;
  select m.user_id, p.email into adm, adm_email from public.members m join public.profiles p on p.user_id = m.user_id
   where m.tenant_id = tenant and m.user_status = 'active' and m.system_role = 'admin' and p.email like '%@%'
   order by m.created_at limit 1;
  select m.user_id into plain from public.members m
   where m.tenant_id = tenant and m.user_status = 'active' and m.system_role = 'member' and m.user_type = 'member'
   order by m.created_at limit 1;
  select m.user_id into hm from public.members m join public.profiles p on p.user_id = m.user_id
   where m.tenant_id = tenant and m.user_status = 'active' and m.user_id not in (adm, plain) and p.email like '%@%'
   order by m.created_at limit 1;

  insert into public.candidates (candidate_name, tenant_id, location_country, location_state, location_city)
  values ('Academy Test Person', tenant, 'Mexico', 'Jalisco', 'Guadalajara') returning id into cand;
  insert into public.jobs (title, tenant_id, organization_id, status, currency, created_by, department)
  values ('Academy test job', tenant, internal_org, 'open', 'MXN', adm, 'Sales') returning id into job;
  insert into public.jobs (title, tenant_id, organization_id, status, currency, created_by)
  values ('Academy client job', tenant, client_org, 'open', 'MXN', adm) returning id into client_job;
  insert into public.job_assignments (job_id, organization_id, user_id, role, assigned_by)
  values (job, internal_org, hm, 'hiring_manager', adm);
  insert into public.job_candidate_associations (candidate_id, job_id, status, hired_at, hire_start_date)
  values (cand, job, 'hired', now(), current_date + 14) returning id into hired;
  insert into public.job_candidate_associations (candidate_id, job_id, status, hired_at)
  values (cand, client_job, 'hired', now()) returning id into client_hired;
  insert into public.candidates (candidate_name, tenant_id) values ('Academy Test Applicant', tenant) returning id into cand2;
  insert into public.job_candidate_associations (candidate_id, job_id, status)
  values (cand2, job, 'active') returning id into active;

  create temp table t_results (check_name text, ok boolean);

  -- An admin sends it.
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', adm::text, true);
  insert into t_results select 'view_before_can_send', (public.academy_hire_view(hired)->>'can_send')::boolean;
  insert into t_results select 'view_before_not_sent', public.academy_hire_view(hired)->>'sent_at' is null;
  v := public.academy_send_hire(hired);
  insert into t_results select 'send_view_sent', v->>'sent_at' is not null and (v->>'sent_count')::int = 1;
  select * into o from public.integration_outbox where target = 'gio_academy' and event = 'person.hired'
   and payload->'payload'->>'candidate_id' = cand::text order by created_at desc limit 1;
  insert into t_results select 'outbox_row', o.id is not null and o.delivered_at is null;
  p := o.payload;
  insert into t_results select 'body_shape', p->>'app' = 'ats' and p->>'kind' = 'person.hired'
    and p->>'idempotency_key' = o.idempotency_key and p->>'occurred_at' is not null;
  p := o.payload->'payload';
  insert into t_results select 'facts', p->>'full_name' = 'Academy Test Person' and p->>'title' = 'Academy test job'
    and p->>'department' = 'Sales' and p->>'start_date' = (current_date + 14)::text
    and p->>'country' = 'Mexico' and p->>'region' = 'Jalisco' and p->>'city' = 'Guadalajara'
    and p->>'job_code' = (select job_code from public.jobs where id = job);
  insert into t_results select 'hiring_manager', p->>'hiring_manager_email' = (select lower(email) from public.profiles where user_id = hm)
    and p->>'hiring_manager_name' is not null;
  insert into t_results select 'workspace_domain', p->>'workspace_domain' = lower(split_part(adm_email, '@', 2));
  insert into t_results select 'nothing_about_pay', not (p ? 'salary') and not (p ? 'base_salary') and not (p ? 'email')
    and not (p ? 'birth_date');
  select * into h from public.academy_hires where association_id = hired;
  insert into t_results select 'hire_row', h.id is not null and h.sent_by = adm and h.sent_count = 1 and h.last_key = o.idempotency_key;

  -- Sent again: the same row, a second message.
  perform pg_sleep(0.002);
  v := public.academy_send_hire(hired);
  select * into h from public.academy_hires where association_id = hired;
  select count(*) into n from public.integration_outbox where target = 'gio_academy' and payload->'payload'->>'candidate_id' = cand::text;
  insert into t_results select 'sent_again', h.sent_count = 2 and n = 2 and h.last_key <> o.idempotency_key and (v->>'sent_count')::int = 2;

  -- Refusals.
  begin
    perform public.academy_send_hire(client_hired);
    insert into t_results values ('client_job_refused', false);
  exception when others then
    insert into t_results select 'client_job_refused', sqlstate = 'GAC03';
  end;
  insert into t_results select 'client_view_not_internal', not (public.academy_hire_view(client_hired)->>'internal')::boolean
    and not (public.academy_hire_view(client_hired)->>'can_send')::boolean;
  begin
    perform public.academy_send_hire(active);
    insert into t_results values ('not_hired_refused', false);
  exception when others then
    insert into t_results select 'not_hired_refused', sqlstate = 'GAC02';
  end;
  begin
    perform public.academy_send_hire(gen_random_uuid());
    insert into t_results values ('unknown_refused', false);
  exception when others then
    insert into t_results select 'unknown_refused', sqlstate = 'GAC01';
  end;

  -- A member with no seat on the job can't; as the job's Recruiter they can.
  perform set_config('request.jwt.claims', json_build_object('sub', plain, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', plain::text, true);
  insert into t_results select 'member_view_cannot', not (public.academy_hire_view(hired)->>'can_send')::boolean
    and public.academy_hire_view(hired)->>'sent_at' is not null;
  begin
    perform public.academy_send_hire(hired);
    insert into t_results values ('member_refused', false);
  exception when others then
    insert into t_results select 'member_refused', sqlstate = '42501';
  end;
  insert into public.job_assignments (job_id, organization_id, user_id, role, assigned_by)
  values (job, internal_org, plain, 'recruiter', adm);
  insert into t_results select 'recruiter_can', (public.academy_hire_view(hired)->>'can_send')::boolean;
  v := public.academy_send_hire(hired);
  select * into h from public.academy_hires where association_id = hired;
  insert into t_results select 'recruiter_sent', h.sent_count = 3 and h.sent_by = plain;

  -- Academy answers: they signed in.
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  select count(*) into n0 from public.notifications where user_id = plain and category = 'team';
  v := public.academy_hire_joined(jsonb_build_object('candidate_id', cand, 'job_code', (select job_code from public.jobs where id = job),
         'employee_code', 'VA-7K3P', 'email', 'Academy.Test@virgilio.tech', 'full_name', 'Academy Test Person', 'joined_at', now()));
  select * into h from public.academy_hires where association_id = hired;
  insert into t_results select 'joined', (v->>'found')::boolean and (v->>'first')::boolean
    and h.joined_at is not null and h.employee_code = 'VA-7K3P' and h.academy_email = 'academy.test@virgilio.tech';
  select count(*) into n1 from public.notifications where user_id = plain and category = 'team';
  insert into t_results select 'sender_bell', n1 = n0 + 1 and exists (
    select 1 from public.notifications where user_id = plain and category = 'team'
      and title = 'Academy Test Person signed in to Gio Academy' and preview = 'In Gio Academy as VA-7K3P');
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', adm::text, true);
  v := public.academy_hire_view(hired);
  insert into t_results select 'view_joined', v->>'joined_at' is not null and v->>'employee_code' = 'VA-7K3P';
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  v := public.academy_hire_joined(jsonb_build_object('candidate_id', cand, 'job_code', (select job_code from public.jobs where id = job)));
  select count(*) into n from public.notifications where user_id = plain and category = 'team';
  insert into t_results select 'joined_again_quiet', (v->>'found')::boolean and not (v->>'first')::boolean and n = n1;
  v := public.academy_hire_joined(jsonb_build_object('candidate_id', gen_random_uuid(), 'job_code', 'VG-ZZZZ'));
  insert into t_results select 'unknown_not_found', not (v->>'found')::boolean;
  begin
    perform public.academy_hire_joined(jsonb_build_object('candidate_id', 'nope'));
    insert into t_results values ('bad_candidate_id', false);
  exception when others then
    insert into t_results select 'bad_candidate_id', sqlstate = 'GAC04';
  end;

  select string_agg(check_name || '=' || ok, ' | ' order by check_name) into r from t_results;
  raise exception 'RESULTS % checks, % failed: %', (select count(*) from t_results), (select count(*) from t_results where not ok), r;
end $t$;

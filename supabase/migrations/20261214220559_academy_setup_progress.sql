-- Setup in Gio Academy (2026-12-14, Gio Academy docs/ia-v2.md 4.9, step 2 of 3). The ATS's
-- Onboarding checklist moved to Academy as the joiner's setup plan. Two changes to the link:
--   out: person.hired now carries the candidate's personal email (personal_email), for one
--        use only: where Academy delivers the invitation before the work inbox exists. Still
--        never pay, a birthday or documents.
--   in:  person.setup_progress (Academy's gio-outbox -> academy-events) on every change to
--        the plan: done, total, the next open item, the work email once typed, whether they
--        joined. academy_hire_setup_progress keeps it on academy_hires (setup_done,
--        setup_total, setup_next, setup_at; the work email goes to academy_email), and
--        academy_hire_view hands it to the screens: the hired banner's Onboarding tab reads
--        "Setup in Gio Academy · 4 of 7 done · next: Create Virgilio email".
-- onboarding_tasks is retired: the screens no longer read or write it; the table stays.

alter table public.academy_hires
  add column setup_done  int,
  add column setup_total int,
  add column setup_next  text,
  add column setup_at    timestamptz;

-- What the screens read: whether the hire can be sent, where it stands, and the setup plan.
create or replace function public.academy_hire_view(_association_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare a record; h record; v_internal boolean; v_delivered timestamptz; v_error text; v_attempts int;
begin
  select * into a from public.job_candidate_associations where id = _association_id;
  if not found then return null; end if;
  if not public.user_has_tenant_access((select tenant_id from public.jobs where id = a.job_id)) then
    return null;
  end if;
  v_internal := public.job_is_internal(a.job_id);
  select * into h from public.academy_hires where association_id = a.id;
  if h.id is not null then
    select o.delivered_at, o.last_error, o.attempts into v_delivered, v_error, v_attempts
      from public.integration_outbox o where o.idempotency_key = h.last_key;
  end if;
  return jsonb_strip_nulls(jsonb_build_object(
    'internal', v_internal,
    'can_send', v_internal and a.status = 'hired' and public.can_manage_job(a.job_id),
    'sent_at', h.sent_at, 'sent_by', h.sent_by, 'sent_count', h.sent_count,
    'delivered_at', v_delivered, 'last_error', v_error, 'attempts', v_attempts,
    'joined_at', h.joined_at, 'employee_code', h.employee_code, 'academy_email', h.academy_email,
    'setup_done', h.setup_done, 'setup_total', h.setup_total, 'setup_next', h.setup_next,
    'setup_at', h.setup_at));
end $$;

-- Send to Gio Academy. Admins and the job's Recruiter (can_manage_job), a hired application
-- on an internal job. Sending again updates the same joiner in Academy (same candidate id).
-- Since 4.9 the message carries the candidate's personal email, where the invitation is
-- delivered before their work inbox exists.
create or replace function public.academy_send_hire(_association_id uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  a record; j record; c record; v_dept text; v_hm record; v_sender record;
  v_key text; v_payload jsonb; v_body jsonb;
begin
  select * into a from public.job_candidate_associations where id = _association_id;
  if not found then
    raise exception 'No such application.' using errcode = 'GAC01';
  end if;
  if a.status <> 'hired' then
    raise exception 'They are not hired on this job.' using errcode = 'GAC02';
  end if;
  if not public.can_manage_job(a.job_id) then
    raise exception 'Only admins and the job''s Recruiter send a hire to Gio Academy.' using errcode = '42501';
  end if;
  if not public.job_is_internal(a.job_id) then
    raise exception 'Only hires on Virgilio''s own jobs go to Gio Academy.' using errcode = 'GAC03';
  end if;
  select * into j from public.jobs where id = a.job_id;
  select * into c from public.candidates where id = a.candidate_id;
  select d.name into v_dept from public.departments d where d.id = j.department_id;
  v_dept := coalesce(nullif(trim(v_dept), ''), nullif(trim(j.department), ''));
  select p.email, trim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')) as name into v_hm
    from public.job_assignments ja join public.profiles p on p.user_id = ja.user_id
   where ja.job_id = j.id and ja.role = 'hiring_manager' and ja.deleted_at is null
   order by ja.created_at limit 1;
  select p.email into v_sender from public.profiles p where p.user_id = auth.uid();

  v_key := 'person.hired:' || a.id || ':' || floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
  v_payload := jsonb_strip_nulls(jsonb_build_object(
    'candidate_id', c.id,
    'job_code', j.job_code,
    'full_name', nullif(trim(c.candidate_name), ''),
    'title', nullif(trim(j.title), ''),
    'department', v_dept,
    'start_date', a.hire_start_date,
    'country', nullif(trim(c.location_country), ''),
    'region', nullif(trim(c.location_state), ''),
    'city', nullif(trim(c.location_city), ''),
    'personal_email', lower(nullif(trim(c.email), '')),
    'hiring_manager_email', lower(nullif(trim(v_hm.email), '')),
    'hiring_manager_name', nullif(v_hm.name, ''),
    'workspace_domain', lower(nullif(split_part(coalesce(v_sender.email, ''), '@', 2), '')),
    'hired_at', a.hired_at));
  v_body := jsonb_build_object(
    'app', 'ats', 'idempotency_key', v_key, 'kind', 'person.hired',
    'occurred_at', coalesce(a.hired_at, now()), 'payload', v_payload);

  insert into public.academy_hires (tenant_id, association_id, candidate_id, job_id, sent_by, last_key)
  values (j.tenant_id, a.id, c.id, j.id, auth.uid(), v_key)
  on conflict (association_id) do update
    set sent_at = now(), sent_by = excluded.sent_by, sent_count = academy_hires.sent_count + 1, last_key = excluded.last_key;
  insert into public.integration_outbox (tenant_id, target, event, payload, idempotency_key)
  values (j.tenant_id, 'gio_academy', 'person.hired', v_body, v_key);
  return public.academy_hire_view(a.id);
end $$;

-- Academy says where the setup plan stands (academy-events, kind person.setup_progress;
-- service role only). Finds the hire by the candidate id and job code it was sent with and
-- keeps the count, the next item and the work email; joining itself stays with person.joined.
create or replace function public.academy_hire_setup_progress(_payload jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare h record; v_cand uuid; v_code text; v_done int; v_total int;
begin
  begin
    v_cand := (_payload->>'candidate_id')::uuid;
  exception when others then
    raise exception 'The message names no candidate.' using errcode = 'GAC04';
  end;
  v_code := nullif(trim(coalesce(_payload->>'job_code', '')), '');
  select h0.* into h from public.academy_hires h0 join public.jobs j0 on j0.id = h0.job_id
   where h0.candidate_id = v_cand and (v_code is null or j0.job_code = v_code)
   order by h0.sent_at desc limit 1;
  if h.id is null then
    return jsonb_build_object('found', false);
  end if;
  begin
    v_done := greatest(0, (_payload->>'done')::int);
    v_total := greatest(0, (_payload->>'total')::int);
  exception when others then
    raise exception 'The message carries no count.' using errcode = 'GAC05';
  end;
  update public.academy_hires
     set setup_done = v_done,
         setup_total = v_total,
         setup_next = nullif(trim(coalesce(_payload->>'next', '')), ''),
         setup_at = now(),
         academy_email = coalesce(lower(nullif(trim(coalesce(_payload->>'work_email', '')), '')), academy_email)
   where id = h.id;
  return jsonb_build_object('found', true, 'id', h.id);
end $$;
revoke all on function public.academy_hire_setup_progress(jsonb) from public, anon, authenticated;
grant execute on function public.academy_hire_setup_progress(jsonb) to service_role;

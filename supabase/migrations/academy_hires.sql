-- Send to Gio Academy (2026-12-14). A candidate hired on one of Virgilio's own jobs (the
-- job's client is the internal organization) can be sent to Gio Academy as a joiner: one
-- signed message, kind person.hired, through the integration outbox (target gio_academy,
-- delivered by deliver-integration-outbox to Academy's gio-events). It is a choice, never
-- automatic (hires for clients are placements, not Virgilio's people), for admins and the
-- job's Recruiter. The message carries the name, the job's title and department, the start
-- date, where the candidate lives, the job's hiring manager (a work email, for Reports to),
-- the candidate id and the job code; never pay, a personal email, a birthday or documents.
-- academy_hires remembers each hire sent (one row per application, sent again in place);
-- Academy answers person.joined (academy-events) when they sign in, which marks the row
-- and rings the bell of whoever sent it.

create table public.academy_hires (
  id              uuid primary key default gen_random_uuid(),
  tenant_id       uuid not null references public.tenants(id) on delete cascade,
  association_id  uuid not null unique references public.job_candidate_associations(id) on delete cascade,
  candidate_id    uuid not null references public.candidates(id) on delete cascade,
  job_id          uuid not null references public.jobs(id) on delete cascade,
  sent_at         timestamptz not null default now(),
  sent_by         uuid references auth.users(id) on delete set null,
  sent_count      int not null default 1,
  last_key        text not null,
  joined_at       timestamptz,
  employee_code   text,
  academy_email   text,
  created_at      timestamptz not null default now()
);
create index academy_hires_candidate_job on public.academy_hires (candidate_id, job_id);

alter table public.academy_hires enable row level security;
grant select on public.academy_hires to authenticated;
grant all on public.academy_hires to service_role;
create policy "Workspace members read academy hires" on public.academy_hires for select to authenticated
  using (public.user_has_tenant_access(tenant_id));

-- Is this job one of Virgilio's own? (its client is the internal organization)
create or replace function public.job_is_internal(_job_id uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.jobs j join public.organizations o on o.id = j.organization_id
    where j.id = _job_id and o.is_internal)
$$;
revoke all on function public.job_is_internal(uuid) from public, anon;
grant execute on function public.job_is_internal(uuid) to authenticated, service_role;

-- What the screens read: whether the hire can be sent, and where it stands.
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
    'joined_at', h.joined_at, 'employee_code', h.employee_code, 'academy_email', h.academy_email));
end $$;
revoke all on function public.academy_hire_view(uuid) from public, anon;
grant execute on function public.academy_hire_view(uuid) to authenticated, service_role;

-- Send to Gio Academy. Admins and the job's Recruiter (can_manage_job), a hired application
-- on an internal job. Sending again updates the same joiner in Academy (same candidate id).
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
revoke all on function public.academy_send_hire(uuid) from public, anon;
grant execute on function public.academy_send_hire(uuid) to authenticated;

-- Academy says they signed in (academy-events, kind person.joined; service role only).
-- Finds the hire by the candidate id and job code it was sent with, keeps the employee code
-- and the work email, and rings the bell of whoever sent it, once.
create or replace function public.academy_hire_joined(_payload jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare h record; j record; v_cand uuid; v_code text; v_name text; v_first boolean;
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
  v_first := h.joined_at is null;
  update public.academy_hires
     set joined_at = coalesce(joined_at, nullif(_payload->>'joined_at', '')::timestamptz, now()),
         employee_code = coalesce(nullif(trim(coalesce(_payload->>'employee_code', '')), ''), employee_code),
         academy_email = coalesce(lower(nullif(trim(coalesce(_payload->>'email', '')), '')), academy_email)
   where id = h.id;
  if v_first and h.sent_by is not null then
    select * into j from public.jobs where id = h.job_id;
    select nullif(trim(coalesce(_payload->>'full_name', '')), '') into v_name;
    if v_name is null then select candidate_name into v_name from public.candidates where id = h.candidate_id; end if;
    perform public.emit_notification(
      h.sent_by, h.tenant_id, 'team', null, v_name, null,
      v_name || ' signed in to Gio Academy', j.title,
      case when nullif(trim(coalesce(_payload->>'employee_code', '')), '') is not null
           then 'In Gio Academy as ' || trim(_payload->>'employee_code') else 'Their record and plans are live.' end,
      'candidate', h.candidate_id, h.job_id, h.candidate_id,
      '/jobs/' || h.job_id || '/candidates/' || h.candidate_id,
      jsonb_build_object('source', 'academy', 'academy_hire_id', h.id));
  end if;
  return jsonb_build_object('found', true, 'first', v_first, 'id', h.id);
end $$;
revoke all on function public.academy_hire_joined(jsonb) from public, anon, authenticated;
grant execute on function public.academy_hire_joined(jsonb) to service_role;

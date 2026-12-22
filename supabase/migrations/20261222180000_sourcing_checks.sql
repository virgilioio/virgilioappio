-- Sourcing checks (2026-12-22, criteria phase 2): what Gio Helper found when it checked a person
-- against a search's criteria before saving them.
--
-- One row per check: the person (their LinkedIn address or Gio record), the conversation and job
-- it was for, each criterion with Gio's verdict (met, not_met, unknown) and its line of evidence,
-- the facts the server worked out from the profile's dates (current title and company, months at
-- the company counting promotions, months in the role), the overall verdict (passed: every must
-- met; failed: a must not met; unsure: a must Gio couldn't confirm) and, when the recruiter pressed
-- Save anyway, who and when.
--
-- Gio Helper saves someone to a job only with a check that passed or a Save anyway: the add step
-- in chrome-extension-api reads this table to decide. Only the server writes it (helper-agent
-- inserts, chrome-extension-api stamps the Save anyway and the candidate it became); nothing is
-- erased. People read their own checks, and a job's checks are read by whoever can open the job
-- (the criteria's own rule); a workspace admin reads them all.
--
-- run_id and job_id have no foreign keys on purpose (as helper_run_projects): a conversation or
-- job that goes away leaves the record of what was checked.

create table public.sourcing_checks (
  id             uuid primary key default gen_random_uuid(),
  tenant_id      uuid not null references public.tenants(id),
  run_id         uuid not null,
  user_id        uuid not null,
  job_id         uuid,
  person_key     text not null check (char_length(person_key) between 4 and 400),
  name           text,
  linkedin_url   text,
  candidate_id   uuid,
  verdict        text not null check (verdict in ('passed', 'failed', 'unsure')),
  checks         jsonb not null default '[]'::jsonb check (jsonb_typeof(checks) = 'array'),
  facts          jsonb not null default '{}'::jsonb check (jsonb_typeof(facts) = 'object'),
  override       boolean not null default false,
  overridden_by  uuid,
  overridden_at  timestamptz,
  created_at     timestamptz not null default now(),
  check (not override or (overridden_by is not null and overridden_at is not null))
);
comment on table public.sourcing_checks is
  'What Gio Helper found when it checked a person against a search''s sourcing criteria before saving them: each criterion''s verdict and evidence, the facts from the profile''s dates, the overall verdict and any Save anyway. Written only by the server; nothing is erased.';
comment on column public.sourcing_checks.person_key is 'li:<LinkedIn address, lower case> or cand:<candidate id>: who was checked.';
comment on column public.sourcing_checks.checks is 'One entry per criterion: { id, body, level must|prefer, verdict met|not_met|unknown, evidence }.';
comment on column public.sourcing_checks.facts is 'Worked out by the server from the profile''s dates: current_title, current_company, company_since, months_at_company (every role there), role_since, months_in_role, other_current, dated.';
comment on column public.sourcing_checks.override is 'The recruiter pressed Save anyway on someone who didn''t make it; overridden_by and overridden_at say who and when.';

create index sourcing_checks_by_run on public.sourcing_checks (run_id, person_key, created_at desc);
create index sourcing_checks_by_user_day on public.sourcing_checks (user_id, created_at desc);
create index sourcing_checks_by_job on public.sourcing_checks (job_id, created_at desc) where job_id is not null;
create index sourcing_checks_by_candidate on public.sourcing_checks (candidate_id) where candidate_id is not null;

alter table public.sourcing_checks enable row level security;

-- Who reads a check: the person who ran it; for a job's search, whoever can open the job;
-- a workspace admin, any. External users never.
create or replace function public.sourcing_checks_can_read(p_tenant uuid, p_job uuid, p_user uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select auth.uid() is not null
     and not public.os_is_external(p_tenant, auth.uid())
     and (
       p_user = auth.uid()
       or public.is_tenant_admin(p_tenant)
       or (p_job is not null and public.sourcing_criteria_can_read(p_tenant, p_job))
     );
$$;
revoke execute on function public.sourcing_checks_can_read(uuid, uuid, uuid) from public, anon;
grant execute on function public.sourcing_checks_can_read(uuid, uuid, uuid) to authenticated;

create policy sourcing_checks_read on public.sourcing_checks for select to authenticated
  using (public.sourcing_checks_can_read(tenant_id, job_id, user_id));

revoke select, insert, update on public.sourcing_checks from anon;
revoke insert, update on public.sourcing_checks from authenticated;

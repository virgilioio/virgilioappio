-- Sourcing criteria (2026-12-22, Allan: "parameters the agent should take a really close look
-- at and reason about, rather than hard coding a rule in stone").
--
-- What Gio Helper checks each person against before it proposes or saves them. Two levels:
--   * Virgilio's standing criteria, the playbook (job_id null): every search in the workspace.
--   * Each job's own (job_id set): what this search needs.
-- Each is plain words that Gio reads and reasons about per person (Met, Not met, Can't tell, with
-- evidence), Must or Prefer, on or off. A job can set a standing criterion aside for itself
-- (sourcing_criteria_job_skips). Nothing is erased: removing stamps removed_at, Undo restores.
--
-- Nobody writes the tables directly: sourcing_criterion_save, sourcing_criterion_remove,
-- sourcing_criterion_restore, sourcing_criterion_skip. Reading is sourcing_criteria_for(job)
-- (and the tables' own read rules for the screens).
--   Playbook: read by the workspace's internal people, changed by its admins.
--   A job's own: read by whoever can open the job, changed by whoever can edit it
--   (admins, its Recruiter and Sourcer: can_edit_job).
-- Refusals: GSR01 not allowed, GSR02 bad input, GSR03 not found.
--
-- job_id has no foreign key on purpose (as helper_run_projects): a job that is erased just
-- drops out of every read.

create table public.sourcing_criteria (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants(id),
  job_id      uuid,
  body        text not null check (char_length(btrim(body)) between 3 and 400),
  level       text not null default 'must' check (level in ('must', 'prefer')),
  active      boolean not null default true,
  position    integer not null default 0,
  origin      text not null default 'person' check (origin in ('person', 'gio', 'seed')),
  created_by  uuid,
  created_at  timestamptz not null default now(),
  updated_by  uuid,
  updated_at  timestamptz not null default now(),
  removed_at  timestamptz,
  removed_by  uuid
);
comment on table public.sourcing_criteria is
  'What Gio Helper checks each person against before proposing or saving them: the workspace playbook (job_id null) and each job''s own. Plain words Gio reasons about, never a coded rule. Written only through the sourcing_criterion_* functions; nothing is erased (removed_at).';
comment on column public.sourcing_criteria.body is 'The criterion in plain words, e.g. "At least 12 months at their current company; a promotion inside the same company counts."';
comment on column public.sourcing_criteria.level is 'must: someone who doesn''t meet it is not proposed or saved by Gio. prefer: weighs in the order, never excludes.';
comment on column public.sourcing_criteria.origin is 'person (written or approved by someone), gio (Gio''s suggestion that a person accepted), seed (written in a migration from Allan''s own words).';

create index sourcing_criteria_by_scope on public.sourcing_criteria (tenant_id, job_id, position) where removed_at is null;

create table public.sourcing_criteria_job_skips (
  job_id       uuid not null,
  criterion_id uuid not null references public.sourcing_criteria(id),
  tenant_id    uuid not null references public.tenants(id),
  skipped      boolean not null default true,
  updated_by   uuid,
  updated_at   timestamptz not null default now(),
  primary key (job_id, criterion_id)
);
comment on table public.sourcing_criteria_job_skips is
  'A playbook criterion set aside for one job (skipped true; e.g. a role where tenure doesn''t matter), or brought back (false). Written only through sourcing_criterion_skip; rows are switched, never removed.';

alter table public.sourcing_criteria enable row level security;
alter table public.sourcing_criteria_job_skips enable row level security;

-- Who reads: the playbook, the workspace's internal people; a job's own and its set-asides,
-- whoever can open the job (helper_can_act_on_job, which signed-in people don't call directly).
create or replace function public.sourcing_criteria_can_read(p_tenant uuid, p_job uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select auth.uid() is not null
     and exists (select 1 from public.members m
                  where m.user_id = auth.uid() and m.tenant_id = p_tenant and m.user_status = 'active')
     and not public.os_is_external(p_tenant, auth.uid())
     and (p_job is null or public.helper_can_act_on_job(p_job));
$$;
revoke execute on function public.sourcing_criteria_can_read(uuid, uuid) from public, anon;
grant execute on function public.sourcing_criteria_can_read(uuid, uuid) to authenticated;

create policy sourcing_criteria_read on public.sourcing_criteria for select to authenticated
  using (public.sourcing_criteria_can_read(tenant_id, job_id));
create policy sourcing_criteria_job_skips_read on public.sourcing_criteria_job_skips for select to authenticated
  using (public.sourcing_criteria_can_read(tenant_id, job_id));

revoke insert, update on public.sourcing_criteria from anon, authenticated;
revoke insert, update on public.sourcing_criteria_job_skips from anon, authenticated;

-- ---------- who may change what ----------

create or replace function public.sourcing_criteria_can_edit(p_tenant uuid, p_job uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select auth.uid() is not null
     and case when p_job is null
       then public.is_tenant_admin(p_tenant)
       else exists (select 1 from public.jobs j where j.id = p_job and j.tenant_id = p_tenant)
            and public.can_edit_job(p_job)
     end;
$$;
revoke execute on function public.sourcing_criteria_can_edit(uuid, uuid) from public, anon;
grant execute on function public.sourcing_criteria_can_edit(uuid, uuid) to authenticated;

-- ---------- reading ----------

-- What Gio checks for a search on this job (or, with no job, the playbook alone): standing
-- criteria first, then the job's own, each with whether it applies here. Set-aside and switched-off
-- criteria come back too (applies false) so screens can show them; Gio reads only applies.
create or replace function public.sourcing_criteria_for(p_job uuid default null)
returns table (id uuid, scope text, body text, level text, active boolean, applies boolean, "position" integer, origin text, can_edit boolean, updated_at timestamptz)
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare
  v_tenant uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in to read sourcing criteria.' using errcode = 'GSR01';
  end if;
  if p_job is not null then
    select j.tenant_id into v_tenant from public.jobs j where j.id = p_job;
    if v_tenant is null then
      raise exception 'That job isn''t in Gio.' using errcode = 'GSR03';
    end if;
    if not public.helper_can_act_on_job(p_job) then
      raise exception 'You can''t open this job.' using errcode = 'GSR01';
    end if;
  else
    v_tenant := public.get_user_tenant_id();
    if v_tenant is null then
      raise exception 'You aren''t in a workspace.' using errcode = 'GSR01';
    end if;
  end if;
  if public.os_is_external(v_tenant, auth.uid()) then
    raise exception 'Sourcing criteria are for Virgilio''s own team.' using errcode = 'GSR01';
  end if;

  return query
  select c.id,
         case when c.job_id is null then 'playbook' else 'job' end,
         c.body, c.level, c.active,
         c.active and not exists (select 1 from public.sourcing_criteria_job_skips s where s.job_id = p_job and s.criterion_id = c.id and s.skipped),
         c.position, c.origin,
         public.sourcing_criteria_can_edit(v_tenant, c.job_id),
         c.updated_at
    from public.sourcing_criteria c
   where c.tenant_id = v_tenant
     and c.removed_at is null
     and (c.job_id is null or (p_job is not null and c.job_id = p_job))
   order by (c.job_id is not null), c.position, c.created_at;
end;
$$;
revoke execute on function public.sourcing_criteria_for(uuid) from public, anon;
grant execute on function public.sourcing_criteria_for(uuid) to authenticated;

-- ---------- changing ----------

-- New (p_id null) or a change to one. p_job null means the playbook. Returns the row's id.
create or replace function public.sourcing_criterion_save(
  p_id uuid,
  p_job uuid,
  p_body text,
  p_level text default 'must',
  p_active boolean default true,
  p_position integer default null,
  p_origin text default 'person'
)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_tenant uuid;
  v_job uuid := p_job;
  v_body text := btrim(coalesce(p_body, ''));
  v_id uuid;
  v_pos integer;
begin
  if auth.uid() is null then
    raise exception 'Sign in to change sourcing criteria.' using errcode = 'GSR01';
  end if;
  if char_length(v_body) < 3 or char_length(v_body) > 400 then
    raise exception 'Write the criterion in 3 to 400 characters.' using errcode = 'GSR02';
  end if;
  if p_level not in ('must', 'prefer') then
    raise exception 'A criterion is a must or a preference.' using errcode = 'GSR02';
  end if;
  if p_origin not in ('person', 'gio') then
    raise exception 'Unknown origin.' using errcode = 'GSR02';
  end if;

  if p_id is not null then
    select c.tenant_id, c.job_id into v_tenant, v_job from public.sourcing_criteria c where c.id = p_id and c.removed_at is null;
    if v_tenant is null then
      raise exception 'That criterion isn''t there any more.' using errcode = 'GSR03';
    end if;
  elsif v_job is not null then
    select j.tenant_id into v_tenant from public.jobs j where j.id = v_job;
    if v_tenant is null then
      raise exception 'That job isn''t in Gio.' using errcode = 'GSR03';
    end if;
  else
    v_tenant := public.get_user_tenant_id();
  end if;

  if v_tenant is null or not public.sourcing_criteria_can_edit(v_tenant, v_job) then
    raise exception '%', case when v_job is null
      then 'Only workspace admins change Virgilio''s standing criteria.'
      else 'Only admins and the job''s Recruiter or Sourcer change its criteria.' end
      using errcode = 'GSR01';
  end if;

  if p_id is null then
    select coalesce(max(c.position), -1) + 1 into v_pos
      from public.sourcing_criteria c
     where c.tenant_id = v_tenant and c.job_id is not distinct from v_job and c.removed_at is null;
    insert into public.sourcing_criteria (tenant_id, job_id, body, level, active, position, origin, created_by, updated_by)
    values (v_tenant, v_job, v_body, p_level, coalesce(p_active, true), coalesce(p_position, v_pos), p_origin, auth.uid(), auth.uid())
    returning id into v_id;
  else
    update public.sourcing_criteria c
       set body = v_body, level = p_level, active = coalesce(p_active, c.active),
           position = coalesce(p_position, c.position), updated_by = auth.uid(), updated_at = now()
     where c.id = p_id
    returning c.id into v_id;
  end if;
  return v_id;
end;
$$;
revoke execute on function public.sourcing_criterion_save(uuid, uuid, text, text, boolean, integer, text) from public, anon;
grant execute on function public.sourcing_criterion_save(uuid, uuid, text, text, boolean, integer, text) to authenticated;

-- Remove (hidden from every read, kept) and Undo.
create or replace function public.sourcing_criterion_remove(p_id uuid, p_removed boolean default true)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_tenant uuid;
  v_job uuid;
  v_removed timestamptz;
begin
  select c.tenant_id, c.job_id, c.removed_at into v_tenant, v_job, v_removed from public.sourcing_criteria c where c.id = p_id;
  if v_tenant is null then
    raise exception 'That criterion isn''t in Gio.' using errcode = 'GSR03';
  end if;
  if auth.uid() is null or not public.sourcing_criteria_can_edit(v_tenant, v_job) then
    raise exception 'You can''t change this criterion.' using errcode = 'GSR01';
  end if;
  update public.sourcing_criteria
     set removed_at = case when p_removed then coalesce(v_removed, now()) else null end,
         removed_by = case when p_removed then coalesce(removed_by, auth.uid()) else null end,
         updated_by = auth.uid(), updated_at = now()
   where id = p_id;
end;
$$;
revoke execute on function public.sourcing_criterion_remove(uuid, boolean) from public, anon;
grant execute on function public.sourcing_criterion_remove(uuid, boolean) to authenticated;

create or replace function public.sourcing_criterion_restore(p_id uuid)
returns void
language sql
security definer
set search_path to 'public'
as $$
  select public.sourcing_criterion_remove(p_id, false);
$$;
revoke execute on function public.sourcing_criterion_restore(uuid) from public, anon;
grant execute on function public.sourcing_criterion_restore(uuid) to authenticated;

-- Sets a playbook criterion aside for one job (p_skip true) or brings it back (false).
-- Whoever can edit the job decides for that job; the playbook itself is unchanged.
create or replace function public.sourcing_criterion_skip(p_job uuid, p_id uuid, p_skip boolean default true)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_tenant uuid;
  v_job_tenant uuid;
  v_scope uuid;
begin
  select c.tenant_id, c.job_id into v_tenant, v_scope from public.sourcing_criteria c where c.id = p_id and c.removed_at is null;
  select j.tenant_id into v_job_tenant from public.jobs j where j.id = p_job;
  if v_tenant is null or v_job_tenant is null then
    raise exception 'That criterion or job isn''t in Gio.' using errcode = 'GSR03';
  end if;
  if v_scope is not null or v_tenant <> v_job_tenant then
    raise exception 'Only a standing criterion of this workspace can be set aside for a job.' using errcode = 'GSR02';
  end if;
  if auth.uid() is null or not public.sourcing_criteria_can_edit(v_job_tenant, p_job) then
    raise exception 'Only admins and the job''s Recruiter or Sourcer change its criteria.' using errcode = 'GSR01';
  end if;
  insert into public.sourcing_criteria_job_skips (job_id, criterion_id, tenant_id, skipped, updated_by)
  values (p_job, p_id, v_tenant, coalesce(p_skip, true), auth.uid())
  on conflict (job_id, criterion_id) do update
    set skipped = excluded.skipped, updated_by = excluded.updated_by, updated_at = now();
end;
$$;
revoke execute on function public.sourcing_criterion_skip(uuid, uuid, boolean) from public, anon;
grant execute on function public.sourcing_criterion_skip(uuid, uuid, boolean) to authenticated;

-- ---------- Virgilio's first standing criterion, in Allan's words (2026-12-22) ----------

insert into public.sourcing_criteria (tenant_id, job_id, body, level, position, origin)
select '5ba7b145-f251-4b18-8900-724cb06028ab', null,
       'At least 12 months at their current company. A promotion inside the same company counts (a year at the company, even if the current title is newer).',
       'must', 0, 'seed'
 where exists (select 1 from public.tenants t where t.id = '5ba7b145-f251-4b18-8900-724cb06028ab');

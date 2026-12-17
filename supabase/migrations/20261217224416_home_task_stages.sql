-- Home task stages (2026-12-17, Allan: "Home Task / Assessment Stages are able to
-- receive assessments uploaded to the candidate's profile specifically at that stage").
--
-- An Assessment stage is done one of two ways (job_hiring_stages.assessment_mode):
--   home_task  the candidate gets a private link, reads the brief, uploads files
--              or links; the team reviews it with the stage's scorecard.
--   live       scheduled like an interview, as every Assessment stage was before.
-- Unset reads as home_task. The one stage set up as a video call (IQ Assessment)
-- stays live.
--
-- One home task per candidate and stage (home_tasks), made by the database when
-- the candidate enters a home-task stage, with its own code for /task/<code>. What
-- was handed in is home_task_items: files (candidate_attachments under
-- {candidate}/home-task/{task}/, so they are the candidate's files like any other)
-- and links. Nobody writes these tables directly: the team acts through the
-- home_task_* functions, the candidate's page through home_task_public_*
-- (service role only, called by the assessment-public function).
--
-- Rules:
--   - The team (admins, the job's Recruiter or Sourcer) sends, extends, reopens,
--     uploads for the candidate and chooses whether the client sees it (GHT01).
--   - The link stops taking work once the candidate leaves the stage, is
--     rejected or hired (GHT02); entering the stage again opens it again.
--   - Late work is taken and marked late. Once something is handed in, the
--     candidate may replace it until the deadline or the first submitted
--     scorecard, whichever comes first (GHT03).
--   - Sent, opened, handed in, late, extended, reopened and uploaded by a
--     teammate are written to the candidate's activity (source 'home_task').
--   - Handing in rings the stage's reviewers (its interviewers, else the job's
--     Recruiters) and sends Slack's "A home task is submitted" (home_task.submitted).

-- 1. How an Assessment stage is done, and its brief.
alter table public.job_hiring_stages
  add column if not exists assessment_mode text,
  add column if not exists home_task_brief text,
  add column if not exists home_task_submit text not null default 'both',
  add column if not exists home_task_due_days integer default 5;

alter table public.job_hiring_stages
  add constraint job_hiring_stages_assessment_mode_check
    check (assessment_mode is null or assessment_mode in ('home_task', 'live')),
  add constraint job_hiring_stages_home_task_submit_check
    check (home_task_submit in ('files', 'links', 'both')),
  add constraint job_hiring_stages_home_task_due_days_check
    check (home_task_due_days is null or home_task_due_days between 1 and 60);

-- The IQ Assessment stage is a video call: it stays live.
update public.job_hiring_stages h
   set assessment_mode = 'live'
  from public.job_stages s
 where s.id = h.stage_id and s.stage_type = 'assessment'
   and h.interview_format is not null and h.assessment_mode is null;

-- Is this plan stage a home task?
create or replace function public.stage_is_home_task(_jhs uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select exists (
    select 1 from public.job_hiring_stages h
    join public.job_stages s on s.id = h.stage_id
    where h.id = _jhs and s.stage_type = 'assessment'
      and coalesce(h.assessment_mode, 'home_task') = 'home_task');
$$;
grant execute on function public.stage_is_home_task(uuid) to authenticated, service_role;

-- Files that go with the brief (a case PDF, a dataset). Bucket job-files under
-- {job_id}/home-task/{stage}/, read and written by whoever can edit the job; the
-- candidate gets them through assessment-public. Removed, never erased.
create table if not exists public.job_stage_task_files (
  id uuid primary key default gen_random_uuid(),
  jhs_id uuid not null references public.job_hiring_stages(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  file_name text not null,
  storage_path text not null,
  mime_type text,
  size_bytes bigint,
  uploaded_by uuid,
  created_at timestamptz not null default now(),
  removed_at timestamptz,
  removed_by uuid,
  constraint job_stage_task_files_path check (storage_path like (job_id::text || '/home-task/' || jhs_id::text || '/%'))
);
create index if not exists job_stage_task_files_stage on public.job_stage_task_files (jhs_id) where removed_at is null;
alter table public.job_stage_task_files enable row level security;

create policy job_stage_task_files_select on public.job_stage_task_files
  for select to authenticated using (public.can_edit_job(job_id));
create policy job_stage_task_files_insert on public.job_stage_task_files
  for insert to authenticated
  with check (public.can_edit_job(job_id) and uploaded_by = auth.uid() and removed_at is null
              and exists (select 1 from public.job_hiring_stages h where h.id = jhs_id and h.job_id = job_stage_task_files.job_id));
create policy job_stage_task_files_update on public.job_stage_task_files
  for update to authenticated using (public.can_edit_job(job_id)) with check (public.can_edit_job(job_id));

-- 2. One home task per candidate and stage.
create table if not exists public.home_tasks (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  job_id uuid not null references public.jobs(id) on delete cascade,
  candidate_id uuid not null references public.candidates(id) on delete cascade,
  association_id uuid not null references public.job_candidate_associations(id) on delete cascade,
  jhs_id uuid not null references public.job_hiring_stages(id) on delete cascade,
  code text not null unique,
  sent_at timestamptz,
  sent_by uuid,
  due_at timestamptz,
  opened_at timestamptz,
  submitted_at timestamptz,
  updated_submission_at timestamptz,
  submitted_late boolean not null default false,
  submitted_by_team uuid,
  note text,
  shown_to_client boolean not null default true,
  closed_at timestamptz,
  closed_reason text,
  reopened_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint home_tasks_one unique (association_id, jhs_id),
  constraint home_tasks_closed_reason check (closed_reason is null or closed_reason in ('left_stage', 'rejected', 'hired', 'withdrawn')),
  constraint home_tasks_note_len check (note is null or char_length(note) <= 2000)
);
create index if not exists home_tasks_job on public.home_tasks (job_id);
create index if not exists home_tasks_candidate on public.home_tasks (candidate_id);
alter table public.home_tasks enable row level security;

-- What was handed in: a file (a candidate attachment) or a link.
create table if not exists public.home_task_items (
  id uuid primary key default gen_random_uuid(),
  home_task_id uuid not null references public.home_tasks(id) on delete cascade,
  kind text not null check (kind in ('file', 'link')),
  attachment_id uuid references public.candidate_attachments(id) on delete cascade,
  url text,
  label text,
  added_by uuid,            -- null: the candidate
  created_at timestamptz not null default now(),
  removed_at timestamptz,
  removed_by uuid,
  constraint home_task_items_shape check (
    (kind = 'file' and attachment_id is not null and url is null)
    or (kind = 'link' and attachment_id is null and url ~* '^https?://' and char_length(url) <= 2000)),
  constraint home_task_items_label_len check (label is null or char_length(label) <= 200)
);
create index if not exists home_task_items_task on public.home_task_items (home_task_id) where removed_at is null;
create index if not exists home_task_items_attachment on public.home_task_items (attachment_id) where attachment_id is not null;
alter table public.home_task_items enable row level security;

-- Read: whoever can open the job's pipeline. Nobody writes from the browser.
create policy home_tasks_select on public.home_tasks
  for select to authenticated using (public.can_access_job_pipeline(job_id));
create policy home_task_items_select on public.home_task_items
  for select to authenticated using (exists (
    select 1 from public.home_tasks t where t.id = home_task_id and public.can_access_job_pipeline(t.job_id)));

-- Who acts on a job's home tasks: admins and the job's Recruiter or Sourcer.
create or replace function public.home_task_can_act(_job uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select public.can_manage_job(_job) or exists (
    select 1 from public.job_assignments ja
    join public.jobs j on j.id = ja.job_id
    join public.members m on m.user_id = ja.user_id and m.tenant_id = j.tenant_id and m.user_status = 'active'
    where ja.job_id = _job and ja.user_id = auth.uid() and ja.deleted_at is null
      and ja.role = 'sourcer' and coalesce(m.user_type::text, '') <> 'external');
$$;
grant execute on function public.home_task_can_act(uuid) to authenticated, service_role;

-- A fresh code for /task/<code>: 10 characters without 0/O, 1/I/L.
create or replace function public.home_task_new_code()
returns text
language plpgsql
volatile
set search_path to 'public'
as $$
declare
  alphabet constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  c text;
begin
  loop
    select string_agg(substr(alphabet, 1 + (get_byte(b, i) % length(alphabet)), 1), '' order by i)
      into c
      from (select extensions.gen_random_bytes(10) b) r, generate_series(0, 9) i;
    exit when not exists (select 1 from public.home_tasks where code = c);
  end loop;
  return c;
end;
$$;

-- One activity line about a home task.
create or replace function public.home_task_log(_task uuid, _event text, _user uuid, _title text, _extra jsonb default '{}'::jsonb)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  t record;
begin
  select ht.*, coalesce(h.custom_stage_name, s.stage_name) as stage_name, j.organization_id, j.title as job_title
    into t
    from public.home_tasks ht
    join public.job_hiring_stages h on h.id = ht.jhs_id
    join public.job_stages s on s.id = h.stage_id
    join public.jobs j on j.id = ht.job_id
   where ht.id = _task;
  if not found then return; end if;
  insert into public.activities (activity_type, title, description, entity_type, entity_id, user_id, organization_id, tenant_id, metadata)
  values ('candidate_status_changed', _title, null, 'candidate', t.candidate_id,
          coalesce(_user, '00000000-0000-0000-0000-000000000000'), t.organization_id, t.tenant_id,
          jsonb_build_object('source', 'home_task', 'event', _event, 'home_task_id', t.id,
                             'stage_id', t.jhs_id, 'stage_name', t.stage_name,
                             'job_id', t.job_id, 'job_title', t.job_title, 'candidate_id', t.candidate_id)
          || coalesce(_extra, '{}'::jsonb)
          || case when _user is null then jsonb_build_object('external_actor', 'candidate') else '{}'::jsonb end);
end;
$$;
revoke all on function public.home_task_log(uuid, text, uuid, text, jsonb) from public, anon, authenticated;

-- 3. The database keeps home tasks in step with the pipeline.
create or replace function public.jca_z_home_task()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_closed_reason text;
begin
  -- Entering a home-task stage (or coming back to it): a task that takes work.
  if new.current_stage_id is not null
     and coalesce(lower(new.status), '') not in ('rejected', 'withdrawn', 'hired')
     and (tg_op = 'INSERT' or new.current_stage_id is distinct from old.current_stage_id
          or lower(coalesce(old.status, '')) in ('rejected', 'withdrawn', 'hired'))
     and public.stage_is_home_task(new.current_stage_id) then
    insert into public.home_tasks (tenant_id, job_id, candidate_id, association_id, jhs_id, code)
    select j.tenant_id, new.job_id, new.candidate_id, new.id, new.current_stage_id, public.home_task_new_code()
      from public.jobs j where j.id = new.job_id
    on conflict (association_id, jhs_id) do update
      set closed_at = null, closed_reason = null, updated_at = now()
      where public.home_tasks.closed_at is not null;
  end if;

  if tg_op = 'UPDATE' then
    -- Leaving the stage: the old stage's task stops taking work.
    if old.current_stage_id is not null and new.current_stage_id is distinct from old.current_stage_id then
      update public.home_tasks
         set closed_at = now(), closed_reason = 'left_stage', updated_at = now()
       where association_id = new.id and jhs_id = old.current_stage_id and closed_at is null;
    end if;
    -- Rejected, withdrawn or hired: every open task on this application closes.
    if lower(coalesce(new.status, '')) in ('rejected', 'withdrawn', 'hired')
       and lower(coalesce(old.status, '')) is distinct from lower(coalesce(new.status, '')) then
      v_closed_reason := lower(new.status);
      update public.home_tasks
         set closed_at = now(), closed_reason = v_closed_reason, updated_at = now()
       where association_id = new.id and closed_at is null;
    end if;
  end if;
  return null;
end;
$$;

create or replace trigger jca_z_home_task
  after insert or update of current_stage_id, status on public.job_candidate_associations
  for each row execute function public.jca_z_home_task();

-- A stage switched to home task while candidates sit in it: their tasks appear.
create or replace function public.jhs_z_home_task()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if public.stage_is_home_task(new.id)
     and coalesce(old.assessment_mode, 'home_task') is distinct from coalesce(new.assessment_mode, 'home_task') then
    insert into public.home_tasks (tenant_id, job_id, candidate_id, association_id, jhs_id, code)
    select j.tenant_id, a.job_id, a.candidate_id, a.id, a.current_stage_id, public.home_task_new_code()
      from public.job_candidate_associations a
      join public.jobs j on j.id = a.job_id
     where a.current_stage_id = new.id
       and coalesce(lower(a.status), '') not in ('rejected', 'withdrawn', 'hired')
    on conflict (association_id, jhs_id) do nothing;
  end if;
  return null;
end;
$$;

create or replace trigger jhs_z_home_task
  after update of assessment_mode on public.job_hiring_stages
  for each row execute function public.jhs_z_home_task();

-- 4. The team's actions.
create or replace function public.home_task_row_for_team(_task uuid)
returns public.home_tasks
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  t public.home_tasks;
begin
  select * into t from public.home_tasks where id = _task;
  if not found then
    raise exception 'This home task no longer exists' using errcode = 'GHT05';
  end if;
  if not public.home_task_can_act(t.job_id) then
    raise exception 'Only admins and the job''s Recruiter or Sourcer can do this' using errcode = 'GHT01';
  end if;
  return t;
end;
$$;
revoke all on function public.home_task_row_for_team(uuid) from public, anon, authenticated;

-- The task for a candidate in a home-task stage, made if it's missing.
create or replace function public.home_task_ensure(_association uuid, _jhs uuid)
returns public.home_tasks
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  a record;
  t public.home_tasks;
begin
  select * into a from public.job_candidate_associations where id = _association;
  if not found or not public.can_access_job_pipeline(a.job_id) then
    raise exception 'This home task no longer exists' using errcode = 'GHT05';
  end if;
  select * into t from public.home_tasks where association_id = _association and jhs_id = _jhs;
  if found then return t; end if;
  if a.current_stage_id is distinct from _jhs or not public.stage_is_home_task(_jhs) then
    raise exception 'This home task no longer exists' using errcode = 'GHT05';
  end if;
  insert into public.home_tasks (tenant_id, job_id, candidate_id, association_id, jhs_id, code)
  select j.tenant_id, a.job_id, a.candidate_id, a.id, _jhs, public.home_task_new_code()
    from public.jobs j where j.id = a.job_id
  on conflict (association_id, jhs_id) do nothing;
  select * into t from public.home_tasks where association_id = _association and jhs_id = _jhs;
  return t;
end;
$$;
grant execute on function public.home_task_ensure(uuid, uuid) to authenticated;

-- Sent: the link went to the candidate (copied, shared, emailed). The deadline
-- starts now. Once per task; later sends change nothing.
create or replace function public.home_task_mark_sent_as(_task uuid, _user uuid)
returns public.home_tasks
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  t public.home_tasks;
  v_days int;
begin
  select ht.* into t from public.home_tasks ht where ht.id = _task;
  if not found then
    raise exception 'This home task no longer exists' using errcode = 'GHT05';
  end if;
  if t.sent_at is not null then return t; end if;
  select h.home_task_due_days into v_days from public.job_hiring_stages h where h.id = t.jhs_id;
  update public.home_tasks
     set sent_at = now(), sent_by = _user,
         due_at = coalesce(due_at, case when v_days is null then null else now() + make_interval(days => v_days) end),
         updated_at = now()
   where id = _task
  returning * into t;
  perform public.home_task_log(_task, 'sent', _user, 'Home task sent',
    jsonb_build_object('due_at', t.due_at));
  return t;
end;
$$;
revoke all on function public.home_task_mark_sent_as(uuid, uuid) from public, anon, authenticated;
grant execute on function public.home_task_mark_sent_as(uuid, uuid) to service_role;

create or replace function public.home_task_mark_sent(_task uuid)
returns public.home_tasks
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  perform public.home_task_row_for_team(_task);
  return public.home_task_mark_sent_as(_task, auth.uid());
end;
$$;
grant execute on function public.home_task_mark_sent(uuid) to authenticated;

-- A new deadline (null: no deadline).
create or replace function public.home_task_extend(_task uuid, _due timestamptz)
returns public.home_tasks
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  t public.home_tasks;
begin
  t := public.home_task_row_for_team(_task);
  if _due is not null and _due <= now() then
    raise exception 'Pick a deadline in the future' using errcode = 'GHT04';
  end if;
  update public.home_tasks set due_at = _due, updated_at = now() where id = _task returning * into t;
  perform public.home_task_log(_task, 'extended', auth.uid(),
    case when _due is null then 'Home task deadline removed' else 'Home task deadline changed' end,
    jsonb_build_object('due_at', _due));
  return t;
end;
$$;
grant execute on function public.home_task_extend(uuid, timestamptz) to authenticated;

-- Reopen: a closed task takes work again (the candidate is still in the stage),
-- or a handed-in one can be replaced again (a new deadline, if given).
create or replace function public.home_task_reopen(_task uuid, _due timestamptz default null)
returns public.home_tasks
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  t public.home_tasks;
  a record;
begin
  t := public.home_task_row_for_team(_task);
  select * into a from public.job_candidate_associations where id = t.association_id;
  if a.current_stage_id is distinct from t.jhs_id or lower(coalesce(a.status, '')) in ('rejected', 'withdrawn', 'hired') then
    raise exception 'Move the candidate back to this stage to reopen the home task' using errcode = 'GHT02';
  end if;
  if _due is not null and _due <= now() then
    raise exception 'Pick a deadline in the future' using errcode = 'GHT04';
  end if;
  update public.home_tasks
     set closed_at = null, closed_reason = null, reopened_at = now(),
         due_at = coalesce(_due, case when due_at <= now() then null else due_at end),
         updated_at = now()
   where id = _task returning * into t;
  perform public.home_task_log(_task, 'reopened', auth.uid(), 'Home task reopened',
    jsonb_build_object('due_at', t.due_at));
  return t;
end;
$$;
grant execute on function public.home_task_reopen(uuid, timestamptz) to authenticated;

-- A submitted scorecard (not Gio's draft, a rating and an overview) on this
-- task's stage, after it was last reopened.
create or replace function public.home_task_scored(_task uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select exists (
    select 1 from public.home_tasks t
    join public.job_stage_scorecards sc on sc.association_id = t.association_id and sc.stage_instance_id = t.jhs_id
    where t.id = _task and not coalesce(sc.is_ai_draft, false) and sc.rating is not null
      and btrim(coalesce(sc.general_overview, '')) <> ''
      and sc.updated_at > coalesce(t.reopened_at, '-infinity'::timestamptz));
$$;
grant execute on function public.home_task_scored(uuid) to authenticated, service_role;

-- What the candidate may do now: 'open' (hand in), 'replace' (hand in again),
-- 'closed' (left the stage, rejected, hired), 'locked' (deadline passed or scored).
create or replace function public.home_task_state(_task uuid)
returns text
language sql
stable
security definer
set search_path to 'public'
as $$
  select case
    when t.closed_at is not null then 'closed'
    when t.submitted_at is null then 'open'
    when (t.due_at is not null and now() >= t.due_at) or public.home_task_scored(t.id) then 'locked'
    else 'replace' end
  from public.home_tasks t where t.id = _task;
$$;
grant execute on function public.home_task_state(uuid) to authenticated, service_role;

-- Reviewers of a stage: its interviewers, else the job's Recruiters.
create or replace function public.home_task_reviewers(_jhs uuid)
returns setof uuid
language sql
stable
security definer
set search_path to 'public'
as $$
  with stage_people as (
    select distinct m.user_id
      from public.stage_interviewer_assignments sia
      join public.members m on m.id = sia.member_id and m.user_status = 'active'
     where sia.job_hiring_stage_id = _jhs and m.user_id is not null)
  select user_id from stage_people
  union
  select distinct ja.user_id
    from public.job_hiring_stages h
    join public.job_assignments ja on ja.job_id = h.job_id and ja.deleted_at is null and ja.role = 'recruiter'
   where h.id = _jhs and not exists (select 1 from stage_people);
$$;
revoke all on function public.home_task_reviewers(uuid) from public, anon, authenticated;

-- Something was handed in: the line in the activity and the reviewers' bell.
create or replace function public.home_task_handed_in(_task uuid, _actor uuid, _again boolean)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  t record;
  r uuid;
  v_name text;
  v_files int;
  v_links int;
begin
  select ht.*, c.candidate_name, j.title as job_title, coalesce(h.custom_stage_name, s.stage_name) as stage_name
    into t
    from public.home_tasks ht
    join public.candidates c on c.id = ht.candidate_id
    join public.jobs j on j.id = ht.job_id
    join public.job_hiring_stages h on h.id = ht.jhs_id
    join public.job_stages s on s.id = h.stage_id
   where ht.id = _task;
  select count(*) filter (where kind = 'file'), count(*) filter (where kind = 'link')
    into v_files, v_links
    from public.home_task_items where home_task_id = _task and removed_at is null;
  v_name := coalesce(nullif(btrim(t.candidate_name), ''), 'The candidate');

  perform public.home_task_log(_task,
    case when _actor is not null then 'uploaded' when _again then 'updated' else 'submitted' end,
    _actor,
    case when _actor is not null then 'Home task added by the team'
         when _again then 'Home task updated'
         when t.submitted_late then 'Home task handed in late'
         else 'Home task handed in' end,
    jsonb_build_object('files', v_files, 'links', v_links, 'late', t.submitted_late, 'due_at', t.due_at));

  if _actor is null then
    for r in select * from public.home_task_reviewers(t.jhs_id) loop
      perform public.emit_notification(
        r, t.tenant_id, 'candidate_update', null, v_name, null,
        case when _again then v_name || ' updated their home task' else v_name || ' handed in their home task' end,
        t.job_title,
        t.stage_name || case when t.submitted_late then ' · late' else '' end,
        'home_task', t.id, t.job_id, t.candidate_id,
        '/jobs/' || t.job_id || '/candidates/' || t.candidate_id || '?tab=scorecards&focus=my-scorecard',
        jsonb_build_object('home_task_id', t.id, 'stage_id', t.jhs_id, 'late', t.submitted_late));
    end loop;
    -- Slack: "A home task is submitted", once per task.
    if not _again then
      perform public.slack_emit(t.tenant_id, 'home_task.submitted', 'home_task:' || t.id,
        jsonb_build_object('home_task_id', t.id, 'candidate_id', t.candidate_id, 'job_id', t.job_id,
                           'association_id', t.association_id, 'stage_id', t.jhs_id, 'late', t.submitted_late));
    end if;
  end if;
end;
$$;
revoke all on function public.home_task_handed_in(uuid, uuid, boolean) from public, anon, authenticated;

-- Who gets the "home task handed in" email (assessment-public sends it): the
-- stage's reviewers with an address, unless they turned scorecard emails off.
create or replace function public.home_task_review_recipients(_task uuid)
returns table (user_id uuid, email text, first_name text)
language sql
stable
security definer
set search_path to 'public'
as $$
  select r.uid, lower(u.email)::text, coalesce(nullif(btrim(p.first_name), ''), split_part(u.email, '@', 1))::text
    from public.home_tasks t
    cross join lateral public.home_task_reviewers(t.jhs_id) as r(uid)
    join auth.users u on u.id = r.uid
    left join public.profiles p on p.user_id = r.uid
    left join public.notification_preferences np on np.user_id = r.uid
   where t.id = _task and u.email is not null and coalesce(np.scorecard_submitted_email, true);
$$;
revoke all on function public.home_task_review_recipients(uuid) from public, anon, authenticated;
grant execute on function public.home_task_review_recipients(uuid) to service_role;

-- Your queue's "Review home task" rows: handed in, still open, in a stage you
-- review, and no scorecard of yours on it since it was handed in or reopened.
create or replace function public.queue_home_tasks()
returns table(task_id uuid, association_id uuid, candidate_id uuid, candidate_name text,
              job_id uuid, job_title text, jhs_id uuid, stage_name text,
              submitted_at timestamptz, submitted_late boolean)
language sql
stable
security definer
set search_path to 'public'
as $$
  select t.id, t.association_id, t.candidate_id, c.candidate_name, t.job_id, j.title,
         t.jhs_id, coalesce(h.custom_stage_name, s.stage_name),
         coalesce(t.updated_submission_at, t.submitted_at), t.submitted_late
    from public.home_tasks t
    join public.job_candidate_associations a on a.id = t.association_id and a.current_stage_id = t.jhs_id
    join public.candidates c on c.id = t.candidate_id
    join public.jobs j on j.id = t.job_id
    join public.job_hiring_stages h on h.id = t.jhs_id
    join public.job_stages s on s.id = h.stage_id
   where auth.uid() is not null
     and t.submitted_at is not null
     and t.closed_at is null
     and auth.uid() in (select public.home_task_reviewers(t.jhs_id))
     and not exists (
       select 1 from public.job_stage_scorecards sc
        where sc.association_id = t.association_id and sc.stage_instance_id = t.jhs_id
          and sc.created_by = auth.uid() and not coalesce(sc.is_ai_draft, false)
          and sc.rating is not null
          and sc.updated_at > coalesce(t.reopened_at, '-infinity'::timestamptz))
   order by t.submitted_at;
$$;
revoke all on function public.queue_home_tasks() from public, anon;
grant execute on function public.queue_home_tasks() to authenticated;

-- The team hands work in for the candidate (it came by email): files already
-- uploaded under {candidate}/home-task/{task}/ and links. Taken whatever the
-- deadline; marks the task handed in if it wasn't.
create or replace function public.home_task_add_items(_task uuid, _files jsonb, _links jsonb)
returns public.home_tasks
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  t public.home_tasks;
  f jsonb;
  l jsonb;
  v_att uuid;
  v_prefix text;
  v_added int := 0;
  v_first boolean;
begin
  t := public.home_task_row_for_team(_task);
  v_prefix := t.candidate_id::text || '/home-task/' || t.id::text || '/';
  v_first := t.submitted_at is null;
  for f in select * from jsonb_array_elements(coalesce(_files, '[]'::jsonb)) loop
    if coalesce(f->>'path', '') not like v_prefix || '%' or (f->>'path') like '%..%' then
      raise exception 'That file isn''t part of this home task' using errcode = 'GHT04';
    end if;
    insert into public.candidate_attachments (candidate_id, file_name, file_url, file_size_bytes, file_type, uploaded_by, is_resume)
    values (t.candidate_id, left(coalesce(nullif(btrim(f->>'name'), ''), 'Home task'), 255), f->>'path',
            nullif(f->>'size', '')::int, nullif(f->>'type', ''), auth.uid(), false)
    returning id into v_att;
    insert into public.home_task_items (home_task_id, kind, attachment_id, added_by)
    values (t.id, 'file', v_att, auth.uid());
    v_added := v_added + 1;
  end loop;
  for l in select * from jsonb_array_elements(coalesce(_links, '[]'::jsonb)) loop
    if coalesce(l->>'url', '') !~* '^https?://\S+$' then
      raise exception 'Links start with https://' using errcode = 'GHT04';
    end if;
    insert into public.home_task_items (home_task_id, kind, url, label, added_by)
    values (t.id, 'link', left(l->>'url', 2000), left(nullif(btrim(l->>'label'), ''), 200), auth.uid());
    v_added := v_added + 1;
  end loop;
  if v_added = 0 then
    raise exception 'Add a file or a link' using errcode = 'GHT04';
  end if;
  update public.home_tasks
     set submitted_at = coalesce(submitted_at, now()),
         submitted_late = case when submitted_at is null then (due_at is not null and now() > due_at) else submitted_late end,
         submitted_by_team = case when submitted_at is null then auth.uid() else submitted_by_team end,
         updated_at = now()
   where id = _task returning * into t;
  perform public.home_task_handed_in(_task, auth.uid(), not v_first);
  return t;
end;
$$;
grant execute on function public.home_task_add_items(uuid, jsonb, jsonb) to authenticated;

-- Take a file or link off a home task (kept; Undo puts it back).
create or replace function public.home_task_set_item_removed(_item uuid, _removed boolean)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_task uuid;
begin
  select home_task_id into v_task from public.home_task_items where id = _item;
  if not found then
    raise exception 'This home task no longer exists' using errcode = 'GHT05';
  end if;
  perform public.home_task_row_for_team(v_task);
  update public.home_task_items
     set removed_at = case when _removed then now() else null end,
         removed_by = case when _removed then auth.uid() else null end
   where id = _item;
end;
$$;
grant execute on function public.home_task_set_item_removed(uuid, boolean) to authenticated;

-- Whether the client sees it in the shared dossier.
create or replace function public.home_task_set_shown(_task uuid, _shown boolean)
returns public.home_tasks
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  t public.home_tasks;
begin
  perform public.home_task_row_for_team(_task);
  update public.home_tasks set shown_to_client = _shown, updated_at = now() where id = _task returning * into t;
  return t;
end;
$$;
grant execute on function public.home_task_set_shown(uuid, boolean) to authenticated;

-- 5. The candidate's page (assessment-public, service role only).
-- Everything the page shows, by code; the first open is recorded.
create or replace function public.home_task_public_view(_code text, _record_open boolean default true)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  t public.home_tasks;
  v jsonb;
begin
  select * into t from public.home_tasks where code = upper(btrim(_code));
  if not found then return null; end if;
  if _record_open and t.opened_at is null and t.closed_at is null then
    update public.home_tasks
       set opened_at = now(),
           sent_at = coalesce(sent_at, now()),
           due_at = coalesce(due_at, (select case when h.home_task_due_days is null then null
                                                  else now() + make_interval(days => h.home_task_due_days) end
                                        from public.job_hiring_stages h where h.id = t.jhs_id)),
           updated_at = now()
     where id = t.id returning * into t;
    perform public.home_task_log(t.id, 'opened', null, 'Home task opened by the candidate', '{}'::jsonb);
  end if;
  select jsonb_build_object(
    'id', t.id,
    'candidate_id', t.candidate_id,
    'job_id', t.job_id,
    'tenant_id', t.tenant_id,
    'state', public.home_task_state(t.id),
    'closed_reason', t.closed_reason,
    'due_at', t.due_at,
    'submitted_at', t.submitted_at,
    'updated_submission_at', t.updated_submission_at,
    'submitted_late', t.submitted_late,
    'note', t.note,
    'candidate_first_name', split_part(btrim(coalesce(c.candidate_name, '')), ' ', 1),
    'job_title', j.title,
    'stage_name', coalesce(h.custom_stage_name, s.stage_name),
    'brief', h.home_task_brief,
    'accepts', h.home_task_submit,
    'brief_files', coalesce((
      select jsonb_agg(jsonb_build_object('id', f.id, 'name', f.file_name, 'path', f.storage_path,
                                          'type', f.mime_type, 'size', f.size_bytes) order by f.created_at)
        from public.job_stage_task_files f where f.jhs_id = t.jhs_id and f.removed_at is null), '[]'::jsonb),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object('id', i.id, 'kind', i.kind, 'url', i.url, 'label', i.label,
                                          'name', a.file_name, 'size', a.file_size_bytes, 'type', a.file_type)
                       order by i.created_at)
        from public.home_task_items i
        left join public.candidate_attachments a on a.id = i.attachment_id
       where i.home_task_id = t.id and i.removed_at is null and i.added_by is null), '[]'::jsonb))
    into v
    from public.candidates c, public.jobs j, public.job_hiring_stages h
    join public.job_stages s on s.id = h.stage_id
   where c.id = t.candidate_id and j.id = t.job_id and h.id = t.jhs_id;
  return v;
end;
$$;
revoke all on function public.home_task_public_view(text, boolean) from public, anon, authenticated;
grant execute on function public.home_task_public_view(text, boolean) to service_role;

-- The candidate hands in: files they uploaded under {candidate}/home-task/{task}/
-- (checked to be there) and links. A second hand-in replaces what they gave
-- before (kept as removed). Refused when closed (GHT02) or locked (GHT03).
create or replace function public.home_task_public_submit(_code text, _files jsonb, _links jsonb, _note text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  t public.home_tasks;
  v_state text;
  v_prefix text;
  v_accepts text;
  f jsonb;
  l jsonb;
  v_att uuid;
  v_count int := 0;
  v_again boolean;
begin
  select * into t from public.home_tasks where code = upper(btrim(_code)) for update;
  if not found then
    raise exception 'This link doesn''t open a home task' using errcode = 'GHT05';
  end if;
  v_state := public.home_task_state(t.id);
  if v_state = 'closed' then
    raise exception 'This home task is closed' using errcode = 'GHT02';
  elsif v_state = 'locked' then
    raise exception 'This home task can''t be changed any more' using errcode = 'GHT03';
  end if;
  select home_task_submit into v_accepts from public.job_hiring_stages where id = t.jhs_id;
  v_prefix := t.candidate_id::text || '/home-task/' || t.id::text || '/';
  v_again := t.submitted_at is not null;

  if jsonb_array_length(coalesce(_files, '[]'::jsonb)) > 20 or jsonb_array_length(coalesce(_links, '[]'::jsonb)) > 10 then
    raise exception 'Up to 20 files and 10 links' using errcode = 'GHT04';
  end if;
  if v_accepts = 'links' and jsonb_array_length(coalesce(_files, '[]'::jsonb)) > 0 then
    raise exception 'This home task takes links only' using errcode = 'GHT04';
  end if;
  if v_accepts = 'files' and jsonb_array_length(coalesce(_links, '[]'::jsonb)) > 0 then
    raise exception 'This home task takes files only' using errcode = 'GHT04';
  end if;

  -- What they gave before goes, kept as removed.
  update public.home_task_items
     set removed_at = now()
   where home_task_id = t.id and added_by is null and removed_at is null;

  for f in select * from jsonb_array_elements(coalesce(_files, '[]'::jsonb)) loop
    -- A file they handed in before and kept.
    if f ? 'item_id' then
      update public.home_task_items set removed_at = null
       where id = (f->>'item_id')::uuid and home_task_id = t.id and added_by is null and kind = 'file';
      if found then v_count := v_count + 1; end if;
      continue;
    end if;
    if coalesce(f->>'path', '') not like v_prefix || '%' or (f->>'path') like '%..%'
       or not exists (select 1 from storage.objects o where o.bucket_id = 'candidate-attachments' and o.name = f->>'path') then
      raise exception 'A file didn''t finish uploading' using errcode = 'GHT04';
    end if;
    select id into v_att from public.candidate_attachments where candidate_id = t.candidate_id and file_url = f->>'path';
    if v_att is null then
      insert into public.candidate_attachments (candidate_id, file_name, file_url, file_size_bytes, file_type, uploaded_by, is_resume)
      values (t.candidate_id, left(coalesce(nullif(btrim(f->>'name'), ''), 'Home task'), 255), f->>'path',
              nullif(f->>'size', '')::int, nullif(f->>'type', ''), null, false)
      returning id into v_att;
    end if;
    insert into public.home_task_items (home_task_id, kind, attachment_id) values (t.id, 'file', v_att);
    v_att := null;
    v_count := v_count + 1;
  end loop;

  for l in select * from jsonb_array_elements(coalesce(_links, '[]'::jsonb)) loop
    if coalesce(l->>'url', '') !~* '^https?://\S+$' or char_length(l->>'url') > 2000 then
      raise exception 'Links start with https://' using errcode = 'GHT04';
    end if;
    insert into public.home_task_items (home_task_id, kind, url, label)
    values (t.id, 'link', l->>'url', left(nullif(btrim(l->>'label'), ''), 200));
    v_count := v_count + 1;
  end loop;

  if v_count = 0 then
    raise exception 'Add a file or a link' using errcode = 'GHT04';
  end if;

  update public.home_tasks
     set submitted_at = coalesce(submitted_at, now()),
         submitted_late = case when submitted_at is null then (due_at is not null and now() > due_at) else submitted_late end,
         updated_submission_at = case when submitted_at is null then null else now() end,
         note = left(nullif(btrim(coalesce(_note, '')), ''), 2000),
         opened_at = coalesce(opened_at, now()),
         sent_at = coalesce(sent_at, now()),
         updated_at = now()
   where id = t.id;
  perform public.home_task_handed_in(t.id, null, v_again);
  return public.home_task_public_view(_code, false);
end;
$$;
revoke all on function public.home_task_public_submit(text, jsonb, jsonb, text) from public, anon, authenticated;
grant execute on function public.home_task_public_submit(text, jsonb, jsonb, text) to service_role;

-- 6. Slack knows the new event (send-to and filters as any candidate event).
create or replace function public.slack_event_known(_event text)
returns boolean
language sql
immutable
set search_path to 'public'
as $$
  select _event in (
    'candidate.applied', 'candidate.stage_changed', 'candidate.hired', 'candidate.rejected',
    'interview.scheduled', 'interview.cancelled', 'scorecard.submitted', 'scorecard.due',
    'home_task.submitted',
    'offer.approval_requested', 'offer.approval_waiting', 'offer.approved', 'offer.sent', 'offer.signed',
    'offer.declined',
    'job.opened', 'job.closed',
    'member.joined', 'member.profile_incomplete', 'member.google_broken', 'member.birthday');
$$;

-- 7. Candidates already in a home-task stage get their task.
insert into public.home_tasks (tenant_id, job_id, candidate_id, association_id, jhs_id, code)
select j.tenant_id, a.job_id, a.candidate_id, a.id, a.current_stage_id, public.home_task_new_code()
  from public.job_candidate_associations a
  join public.jobs j on j.id = a.job_id
 where a.current_stage_id is not null
   and coalesce(lower(a.status), '') not in ('rejected', 'withdrawn', 'hired')
   and public.stage_is_home_task(a.current_stage_id)
on conflict (association_id, jhs_id) do nothing;

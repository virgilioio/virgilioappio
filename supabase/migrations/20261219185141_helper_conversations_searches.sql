-- Gio Helper conversations and sourcing projects (Allan, 2026-12-19: "We should be able to
-- remove sourcing projects / convos from here ... have conversations connected to sourcing
-- projects ... many to one ... if we remove a conversation, it won't remove a sourcing project").
--
-- 1. A conversation can be removed from the side panel's list: removed_at hides it (Undo
--    clears it again). Nothing is erased: its transcript, the sourcing projects it made, the
--    people it saved and its outreach record stay as they are. Only the server writes it.
-- 2. Which conversations worked on which sourcing project: one row per conversation and
--    project, made when Gio runs a Find search (made), runs an existing one again (continued)
--    or files a search under a job (filed). Many conversations can share one project. A
--    project keeps no pointer back, so removing a conversation never touches a project; the
--    project id is kept without a foreign key on purpose, so the Find page can still remove a
--    search (its rows here are then simply left out). The person reads their own rows (their
--    conversations are theirs alone); only the server writes.

alter table public.helper_runs add column removed_at timestamptz;
comment on column public.helper_runs.removed_at is
  'Set when the person removes the conversation from the side panel (null again on Undo). Hidden from the list and refused by the server; nothing is erased.';

create table public.helper_run_projects (
  run_id      uuid not null references public.helper_runs(id),
  project_id  uuid not null,
  tenant_id   uuid not null references public.tenants(id),
  user_id     uuid not null,
  how         text not null check (how in ('made', 'continued', 'filed')),
  first_at    timestamptz not null default now(),
  last_at     timestamptz not null default now(),
  primary key (run_id, project_id)
);
comment on table public.helper_run_projects is
  'Which Gio Helper conversations worked on which sourcing project (many to one). Read by the conversation''s owner; written only by the helper-agent function. project_id has no foreign key on purpose: a search removed on the Find page just drops out.';
comment on column public.helper_run_projects.how is 'How the conversation first touched the project: made (a new Find search), continued (an existing search run again), filed (filed under a job).';

create index helper_run_projects_by_project on public.helper_run_projects (user_id, project_id, last_at desc);

alter table public.helper_run_projects enable row level security;
create policy helper_run_projects_read_own on public.helper_run_projects for select to authenticated
  using (user_id = auth.uid());
revoke insert, update on public.helper_run_projects from anon, authenticated;

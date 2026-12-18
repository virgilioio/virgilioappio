-- Gio Helper phase 3a (2026-12-18): what Gio did for someone from the Chrome side panel.
-- A run is one goal ("Add them to the right job", "Find ten designers and add the best
-- three") worked step by step by the helper-agent Edge Function with Claude: the model
-- transcript (messages), the steps the panel shows, the questions Gio asked and the
-- permissions a yes gave it (adding more than a handful, spending credits), what it
-- used, and how it ended. The person who started a run reads it; only the server
-- writes (service role; there is no insert or update policy on purpose).
-- Status: running (the server is working), waiting (the panel has to act: a browser
-- step or a yes/no), done, stopped (the person pressed Stop), failed.

create table public.helper_runs (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     uuid not null references public.tenants(id),
  user_id       uuid not null,
  goal          text not null,
  status        text not null default 'running'
                check (status in ('running', 'waiting', 'done', 'stopped', 'failed')),
  context       jsonb not null default '{}'::jsonb,
  messages      jsonb not null default '[]'::jsonb,
  steps         jsonb not null default '[]'::jsonb,
  pending       jsonb,
  permissions   jsonb not null default '[]'::jsonb,
  usage         jsonb not null default '{}'::jsonb,
  report        text,
  error         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  finished_at   timestamptz,
  working_until timestamptz,
  constraint helper_runs_goal_length check (char_length(goal) between 1 and 2000)
);
comment on table public.helper_runs is
  'A goal Gio worked on from the Chrome side panel (Gio Helper): the transcript, the steps shown, the permissions given, what it used and how it ended. Read by the person who started it; written only by the helper-agent function.';
comment on column public.helper_runs.context is 'Where it started: the LinkedIn profile open, the candidate found, the person read from the page.';
comment on column public.helper_runs.messages is 'The model transcript, replayed whole on every turn. Never shown as is.';
comment on column public.helper_runs.steps is 'What the panel shows: [{ id, kind, label, detail, state, at }].';
comment on column public.helper_runs.pending is 'What the panel has to do before Gio can go on: browser steps or a yes/no question, with the tool results already in hand.';
comment on column public.helper_runs.permissions is 'What a yes allowed: [{ id, kind (add | credits), count, left, at }]. The server checks these, not the model.';
comment on column public.helper_runs.usage is 'What the run used: { turns, input, output, cache_read, cache_write, model, adds, lookups }.';
comment on column public.helper_runs.working_until is 'While set and ahead, a server call holds this run: a second call for the same run is refused instead of asking the model twice.';

create index helper_runs_user_recent on public.helper_runs (user_id, created_at desc);
create index helper_runs_tenant_recent on public.helper_runs (tenant_id, created_at desc);

alter table public.helper_runs enable row level security;
create policy helper_runs_read_own on public.helper_runs for select to authenticated
  using (user_id = auth.uid());

create trigger helper_runs_updated_at
  before update on public.helper_runs
  for each row execute function public.update_updated_at_column();

-- How many runs this person started today (Mexico City days), for the daily cap.
create or replace function public.helper_runs_today(_user uuid)
returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.helper_runs
  where user_id = _user
    and created_at >= date_trunc('day', now() at time zone 'America/Mexico_City') at time zone 'America/Mexico_City';
$$;
revoke all on function public.helper_runs_today(uuid) from public, anon, authenticated;

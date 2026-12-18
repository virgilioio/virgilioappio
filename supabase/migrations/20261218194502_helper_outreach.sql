-- Gio Helper phase 2 (2026-12-18): what Gio sent on LinkedIn for someone, with their word.
-- Every connection request or message the extension sent from the side panel is one
-- row: who sent it, to whom (name, LinkedIn address, the Gio candidate when known),
-- the text as the recruiter left it on the card, and when. The daily caps count these
-- rows (20 connection requests and 25 messages per person per day, counted by the
-- helper-agent function on Mexico City days). The person who sent it reads their own
-- rows; only the server writes (service role; no insert or update policy on purpose).
-- Nothing here is ever erased.

create table public.helper_outreach (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     uuid not null references public.tenants(id),
  user_id       uuid not null,
  run_id        uuid,
  candidate_id  uuid,
  action        text not null check (action in ('connect', 'message')),
  person_name   text,
  linkedin_url  text,
  text          text not null,
  result        text not null default 'sent' check (result in ('sent', 'failed')),
  sent_at       timestamptz not null default now(),
  constraint helper_outreach_text_length check (char_length(text) between 1 and 2000)
);
comment on table public.helper_outreach is
  'A LinkedIn connection request or message Gio Helper sent for someone from the Chrome side panel, with their word on the card: to whom, the text as sent, when. Counts toward the daily caps. Read by the sender; written only by the helper-agent function.';
comment on column public.helper_outreach.run_id is 'The conversation (helper_runs) it was sent from.';
comment on column public.helper_outreach.candidate_id is 'The Gio candidate, when the person was already in Gio; the Activity line on their profile points here.';
comment on column public.helper_outreach.text is 'The note or message exactly as it went out.';

create index helper_outreach_user_sent on public.helper_outreach (user_id, sent_at desc);
create index helper_outreach_candidate on public.helper_outreach (candidate_id) where candidate_id is not null;

alter table public.helper_outreach enable row level security;
create policy helper_outreach_read_own on public.helper_outreach for select to authenticated
  using (user_id = auth.uid());

-- How many of one kind this person sent today (Mexico City days), for the daily cap.
create or replace function public.helper_outreach_today(_user uuid, _action text)
returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.helper_outreach
  where user_id = _user
    and action = _action
    and result = 'sent'
    and sent_at >= date_trunc('day', now() at time zone 'America/Mexico_City') at time zone 'America/Mexico_City';
$$;
revoke all on function public.helper_outreach_today(uuid, text) from public, anon, authenticated;

-- Profiles this person's conversations opened in the working tab over the last hour, for
-- the hourly cap (60). Counted from each live conversation's usage; a conversation that was
-- active in the hour counts all its opens, which errs on the careful side.
create or replace function public.helper_opens_last_hour(_user uuid)
returns integer
language sql stable security definer set search_path = public as $$
  select coalesce(sum(coalesce((usage ->> 'opens')::int, 0)), 0)::int from public.helper_runs
  where user_id = _user
    and updated_at >= now() - interval '1 hour';
$$;
revoke all on function public.helper_opens_last_hour(uuid) from public, anon, authenticated;

-- The Activity line on a Gio candidate's profile when Gio wrote to them on LinkedIn.
alter type public.activity_type add value if not exists 'linkedin_outreach';

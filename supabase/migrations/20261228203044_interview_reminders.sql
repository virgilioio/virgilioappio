-- The reminder the day before an interview (Allan, Go! 2026-12-28).
--
-- The Schedule Interview sheet has had a "Reminder 24h before" switch that nothing
-- read. create-booking now writes one row here when it's on; 24 hours before the
-- interview starts, the interview-reminders Edge Function emails the candidate (only
-- when they were sent the invite) and every interviewer. Everything is read from the
-- booking at that moment: a moved time moves the reminder, a cancelled interview gets
-- none, an interviewer who was swapped out gets none and their replacement does.
-- One row per person in interview_reminder_sends, so a retry never emails twice.
-- Both tables are the server's only.

create table if not exists public.interview_reminders (
  booking_id uuid primary key references public.scheduled_bookings(id) on delete cascade,
  to_candidate boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.interview_reminders enable row level security;
revoke all on table public.interview_reminders from anon, authenticated;
grant select, insert, update on table public.interview_reminders to service_role;
comment on table public.interview_reminders is
  'Interviews that get a reminder 24 hours before. Written by create-booking; to_candidate is false when the candidate was not sent the invite.';

create table if not exists public.interview_reminder_sends (
  booking_id uuid not null references public.interview_reminders(booking_id) on delete cascade,
  -- 'candidate', or the interviewer's user id.
  recipient text not null,
  attempts integer not null default 0,
  claimed_at timestamptz,
  sent_at timestamptz,
  error text,
  created_at timestamptz not null default now(),
  primary key (booking_id, recipient)
);
alter table public.interview_reminder_sends enable row level security;
revoke all on table public.interview_reminder_sends from anon, authenticated;
grant select, insert, update on table public.interview_reminder_sends to service_role;
comment on table public.interview_reminder_sends is
  'One reminder email per person and interview: attempts, when it went, or the reason it could not. Written by interview_reminder_claim and interview_reminder_finish.';

-- Who is owed a reminder now: the interview is confirmed and starts within 24 hours
-- (after an outage, never with less than an hour left).
create or replace function public.interview_reminders_due()
returns table (booking_id uuid, recipient text)
language sql
stable
security definer
set search_path = public
as $$
  with live as (
    select b.id, b.interviewer_id, r.to_candidate and b.candidate_confirmation_status is distinct from 'declined' as to_candidate
      from public.interview_reminders r
      join public.scheduled_bookings b on b.id = r.booking_id
     where b.status = 'confirmed'
       and b.scheduled_start > now() + interval '1 hour'
       and b.scheduled_start <= now() + interval '24 hours'
  ), people as (
    select l.id, 'candidate'::text as who from live l where l.to_candidate
    union
    select l.id, l.interviewer_id::text from live l where l.interviewer_id is not null
    union
    select l.id, a.user_id::text from live l
      join public.scheduled_booking_attendees a on a.booking_id = l.id
     where a.user_id is not null
  )
  select p.id, p.who
    from people p
    left join public.interview_reminder_sends s on s.booking_id = p.id and s.recipient = p.who
   where s.booking_id is null
      or (s.sent_at is null and s.attempts < 5
          and (s.claimed_at is null or s.claimed_at < now() - interval '9 minutes'));
$$;
revoke all on function public.interview_reminders_due() from public, anon, authenticated;
grant execute on function public.interview_reminders_due() to service_role;

create or replace function public.interview_reminder_claim(_limit integer default 50)
returns table (
  booking_id uuid, recipient text, to_email text, to_name text, time_zone text,
  candidate_name text, headline text, starts_at timestamptz, minutes integer,
  meet_link text, location text, lead_email text, hosts text[], others text[],
  job_id uuid, candidate_id uuid)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  d record;
  v_hosts text[];
begin
  for d in
    select x.booking_id as id, x.recipient as who
      from public.interview_reminders_due() x
     limit greatest(1, least(coalesce(_limit, 50), 200))
  loop
    insert into public.interview_reminder_sends as s (booking_id, recipient, attempts, claimed_at)
    values (d.id, d.who, 1, now())
    on conflict (booking_id, recipient) do update
      set attempts = s.attempts + 1, claimed_at = now()
      where s.sent_at is null
        and (s.claimed_at is null or s.claimed_at < now() - interval '9 minutes');
    -- Another run took it.
    if not found then
      continue;
    end if;

    select array_agg(q.name order by q.lead desc, q.name) into v_hosts
      from (
        select distinct on (u.user_id)
               coalesce(nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), ''), 'The interviewer') as name,
               u.lead
          from (
            select b.interviewer_id as user_id, true as lead from public.scheduled_bookings b where b.id = d.id
            union all
            select a.user_id, false from public.scheduled_booking_attendees a where a.booking_id = d.id
          ) u
          left join public.profiles p on p.user_id = u.user_id
         where u.user_id is not null
         order by u.user_id, u.lead desc
      ) q;

    return query
      select b.id, d.who,
             (case when d.who = 'candidate' then b.candidate_email else lower(au.email) end)::text,
             (case when d.who = 'candidate' then b.candidate_name
                   else coalesce(nullif(btrim(me.first_name), ''), 'there') end)::text,
             (case when d.who = 'candidate' then coalesce(nullif(b.candidate_timezone, ''), 'UTC')
                   else coalesce(nullif(me.timezone, ''), nullif(b.candidate_timezone, ''), 'UTC') end)::text,
             b.candidate_name::text,
             (case when st.id is not null or j.id is not null
                   then coalesce(nullif(btrim(st.custom_stage_name), ''), js.stage_name, 'Interview')
                        || coalesce(' - ' || j.title, '')
                   else coalesce(nullif(b.event_title, ''), 'Interview') end)::text,
             b.scheduled_start, b.duration_minutes,
             b.google_meet_link::text, b.meeting_location::text,
             lower(lead.email)::text,
             coalesce(v_hosts, array[]::text[]),
             array_remove(coalesce(v_hosts, array[]::text[]),
                          nullif(btrim(concat_ws(' ', me.first_name, me.last_name)), '')),
             b.job_id, b.candidate_id
        from public.scheduled_bookings b
        left join public.job_hiring_stages st on st.id = b.job_hiring_stage_id
        left join public.job_stages js on js.id = st.stage_id
        left join public.jobs j on j.id = b.job_id
        left join public.profiles lead on lead.user_id = b.interviewer_id
        left join auth.users au on d.who <> 'candidate' and au.id::text = d.who
        left join public.profiles me on d.who <> 'candidate' and me.user_id::text = d.who
       where b.id = d.id;
  end loop;
end $$;
revoke all on function public.interview_reminder_claim(integer) from public, anon, authenticated;
grant execute on function public.interview_reminder_claim(integer) to service_role;

create or replace function public.interview_reminder_finish(_booking uuid, _recipient text, _ok boolean, _error text default null)
returns void
language sql
security definer
set search_path = public
as $$
  update public.interview_reminder_sends
     set sent_at = case when _ok then now() end,
         error = case when _ok then null else left(coalesce(_error, 'failed'), 500) end
   where booking_id = _booking and recipient = _recipient and sent_at is null;
$$;
revoke all on function public.interview_reminder_finish(uuid, text, boolean, text) from public, anon, authenticated;
grant execute on function public.interview_reminder_finish(uuid, text, boolean, text) to service_role;

-- Every 10 minutes, only when someone is owed one.
select cron.schedule(
  'interview-reminders',
  '3-59/10 * * * *',
  $cmd$
  select net.http_post(
    url := 'https://etrxjxstjfcozdjumfsj.supabase.co/functions/v1/interview-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-internal-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'internal_function_secret')
    ),
    body := '{}'::jsonb
  ) as request_id
  where exists (select 1 from public.interview_reminders_due());
  $cmd$
);

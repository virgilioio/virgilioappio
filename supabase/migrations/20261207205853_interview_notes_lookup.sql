-- Interview notes without the recap email (Allan, Apply! 2026-12-07).
--
-- Gio puts two events on the interviewer's calendar for each interview (theirs, with
-- the ingest address, and the candidate's invite) with the same Meet link. Fireflies
-- records the meeting under one of them and emails the recap to that event's invite,
-- so about half the recaps went to the candidate's event and never reached Gio.
-- Gio no longer waits for the email: after an interview with nothing at its ingest
-- address, it finds the meeting in Fireflies itself (generate-scorecard-from-transcript
-- with find: 'quiet', by time and the candidate's email or name) and drafts the notes.
-- 'quiet' writes nothing when Fireflies has no such meeting, so a Read.ai recap that
-- comes later still lands as it does today.
--
-- When: 30 minutes, 2 hours and 6 hours after the interview ends, interviews that
-- ended in the last 48 hours, confirmed, linked to a job stage, with nothing received,
-- no interview_transcripts row and the interviewer's scorecard not submitted.
-- interview_notes_lookups keeps the attempts and what Fireflies answered (server only).

create table if not exists public.interview_notes_lookups (
  booking_id uuid primary key,
  attempts integer not null default 0,
  last_at timestamptz,
  found boolean,
  last_problem text,
  fireflies_id text,
  created_at timestamptz not null default now()
);

alter table public.interview_notes_lookups enable row level security;
revoke all on table public.interview_notes_lookups from anon, authenticated;
grant select, insert, update on table public.interview_notes_lookups to service_role;

comment on table public.interview_notes_lookups is
  'Gio looking for an interview in Fireflies when no recap reached its ingest address: attempts, when, and what Fireflies answered. Written by interview_notes_lookup_sweep and generate-scorecard-from-transcript; nobody reads it from the browser.';

create or replace function public.interview_notes_lookup_sweep(
  p_since interval default interval '48 hours',
  p_limit integer default 6
)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  r record;
  n integer := 0;
  v_secret text;
begin
  select decrypted_secret into v_secret
  from vault.decrypted_secrets
  where name = 'internal_function_secret';
  if v_secret is null then
    return 0;
  end if;

  for r in
    select b.id
    from public.scheduled_bookings b
    left join public.interview_notes_lookups l on l.booking_id = b.id
    where b.status = 'confirmed'
      and b.transcript_ingest_email is not null
      and b.transcript_received_at is null
      and b.candidate_id is not null
      and b.job_hiring_stage_id is not null
      and b.job_candidate_association_id is not null
      and b.interviewer_id is not null
      and b.scheduled_end between now() - p_since and now() - interval '30 minutes'
      and not exists (select 1 from public.interview_transcripts t where t.booking_id = b.id)
      and not exists (
        select 1 from public.job_stage_scorecards s
        where s.association_id = b.job_candidate_association_id
          and s.stage_instance_id = b.job_hiring_stage_id
          and s.created_by = b.interviewer_id
          and coalesce(s.is_ai_draft, false) = false)
      and coalesce(l.attempts, 0) < 3
      and now() >= b.scheduled_end + case coalesce(l.attempts, 0)
                                       when 0 then interval '30 minutes'
                                       when 1 then interval '2 hours'
                                       else interval '6 hours' end
      and (l.last_at is null or l.last_at < now() - interval '20 minutes')
    order by b.scheduled_end desc
    limit greatest(coalesce(p_limit, 6), 1)
  loop
    insert into public.interview_notes_lookups as x (booking_id, attempts, last_at)
    values (r.id, 1, now())
    on conflict (booking_id) do update
      set attempts = x.attempts + 1, last_at = now();

    perform net.http_post(
      url := 'https://etrxjxstjfcozdjumfsj.supabase.co/functions/v1/generate-scorecard-from-transcript',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-internal-secret', v_secret),
      body := jsonb_build_object('booking_id', r.id, 'find', 'quiet'),
      timeout_milliseconds := 30000);
    n := n + 1;
  end loop;

  return n;
end;
$function$;

revoke all on function public.interview_notes_lookup_sweep(interval, integer) from public, anon, authenticated;

comment on function public.interview_notes_lookup_sweep(interval, integer) is
  'Starts Gio''s Fireflies lookup for interviews whose recap never reached the ingest address (30 min, 2 h and 6 h after the end; at most p_limit per run). pg_cron interview-notes-lookup, every 10 minutes.';

select cron.schedule(
  'interview-notes-lookup',
  '*/10 * * * *',
  $cron$select public.interview_notes_lookup_sweep()$cron$
);

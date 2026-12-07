-- Rolled-back test for the interview_notes_lookup migration (run after it in one
-- transaction). The last statement raises with the results, so nothing is kept, and
-- the queued requests (pg_net) go with the rollback.

do $t$
declare
  r text := '';
  first_run integer;
  second_run integer;
  one_booking uuid := 'a4f75fde-8e0e-46b1-9c54-061fbbd21a74';
begin
  first_run := public.interview_notes_lookup_sweep(interval '25 days', 100);
  second_run := public.interview_notes_lookup_sweep(interval '25 days', 100);
  r := 'first=' || first_run                                                      -- the missed interviews
    || ' second=' || second_run                                                   -- 0: 20 minutes apart
    || ' one_booking=' || coalesce((select attempts::text from public.interview_notes_lookups where booking_id = one_booking), 'none')  -- 1
    || ' with_notes=' || (select count(*) from public.interview_notes_lookups l
                           join public.interview_transcripts t on t.booking_id = l.booking_id)::text  -- 0
    || ' submitted=' || (select count(*) from public.interview_notes_lookups l
                           join public.scheduled_bookings b on b.id = l.booking_id
                           join public.job_stage_scorecards s on s.association_id = b.job_candidate_association_id
                             and s.stage_instance_id = b.job_hiring_stage_id and s.created_by = b.interviewer_id
                             and coalesce(s.is_ai_draft, false) = false)::text                       -- 0
    || ' default_window=' || (select count(*) from public.scheduled_bookings b
                                where b.status = 'confirmed' and b.transcript_ingest_email is not null
                                  and b.scheduled_end between now() - interval '48 hours' and now() - interval '30 minutes')::text
    || ' cron=' || (select count(*) from cron.job where jobname = 'interview-notes-lookup')::text;   -- 1
  raise exception 'RESULT %', r;
end $t$;

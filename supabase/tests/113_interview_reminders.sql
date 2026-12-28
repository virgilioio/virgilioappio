-- The reminder the day before an interview (20261228203044_interview_reminders).
-- Runs on one real booking inside a transaction that always rolls back (the raise at the
-- end undoes everything; nothing is emailed). Expected:
--   30h:0 23h:2 panel:3, three claimed rows, again:0 retry:2 cancelled:0 declined:0 auth:falsefalse
begin;
do $t$
declare b uuid; u uuid; other uuid; n int; o text := ''; r record;
begin
  select id, interviewer_id into b, u from public.scheduled_bookings where status='confirmed' and candidate_confirmation_status is distinct from 'declined' and job_hiring_stage_id is not null and google_meet_link is not null and not exists (select 1 from public.scheduled_booking_attendees a where a.booking_id=scheduled_bookings.id) order by scheduled_start desc limit 1;
  select p.user_id into other from public.profiles p join auth.users x on x.id=p.user_id where p.user_id<>u limit 1;
  insert into public.interview_reminders values (b, true, now());
  update public.scheduled_bookings set scheduled_start=now()+interval '30 hours', scheduled_end=now()+interval '31 hours' where id=b;
  select count(*) into n from public.interview_reminders_due(); o:=o||' 30h:'||n;
  update public.scheduled_bookings set scheduled_start=now()+interval '23 hours', scheduled_end=now()+interval '24 hours' where id=b;
  select count(*) into n from public.interview_reminders_due(); o:=o||' 23h:'||n;
  insert into public.scheduled_booking_attendees(booking_id,user_id,role) values (b,other,'interviewer');
  select count(*) into n from public.interview_reminders_due(); o:=o||' panel:'||n;
  for r in select * from public.interview_reminder_claim(50) loop
    o:=o||' ['||(r.recipient='candidate')||' mail:'||(r.to_email is not null)||' hosts:'||cardinality(r.hosts)||' others:'||cardinality(r.others)||' tz:'||(r.time_zone<>'')||' head:'||(r.headline like '% - %')||' lead:'||(r.lead_email is not null)||']';
  end loop;
  select count(*) into n from public.interview_reminder_claim(50); o:=o||' again:'||n;
  perform public.interview_reminder_finish(b,'candidate',true);
  perform public.interview_reminder_finish(b,u::text,false,'x');
  update public.interview_reminder_sends set claimed_at=now()-interval '10 minutes' where booking_id=b;
  select count(*) into n from public.interview_reminders_due(); o:=o||' retry:'||n;
  update public.scheduled_bookings set status='cancelled' where id=b;
  select count(*) into n from public.interview_reminders_due(); o:=o||' cancelled:'||n;
  update public.scheduled_bookings set status='confirmed', candidate_confirmation_status='declined' where id=b;
  update public.interview_reminder_sends set sent_at=null, attempts=1 where booking_id=b;
  select count(*) into n from public.interview_reminders_due() where recipient='candidate'; o:=o||' declined:'||n;
  o:=o||' auth:'||has_table_privilege('authenticated','public.interview_reminders','select')||has_function_privilege('authenticated','public.interview_reminder_claim(integer)','execute');
  raise exception 'ROLLED BACK %', o;
end $t$;

rollback;

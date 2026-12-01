-- One booking link per person (2026-12-01).
--
-- Nothing stopped a second booking_configurations row for the same person: two
-- parts of the app created one each on someone's first day, and from then on
-- every Settings visit read "exactly one", got two, took that for "none" and
-- made another (one person reached 24, none with event types or bookings).
-- The app now reads the oldest; this keeps only that one per person and makes
-- a second impossible.
--
-- Contains a delete: apply from a desktop chat (cloud chats can't).

-- Every person's extra links, newest first, only those nothing hangs off: an
-- event type or a booking on one stops the index below, and the whole file with it.
delete from public.booking_configurations b
 using (
   select id, row_number() over (partition by user_id order by created_at, id) as n
     from public.booking_configurations
 ) d
 where d.id = b.id
   and d.n > 1
   and not exists (select 1 from public.booking_event_types e where e.booking_config_id = b.id)
   and not exists (select 1 from public.scheduled_bookings s where s.booking_config_id = b.id);

create unique index if not exists booking_configurations_one_per_person
  on public.booking_configurations (user_id);

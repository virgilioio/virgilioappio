-- Customer contacts (Allan, Go! 2026-12-28).
--
-- Most customers don't join Gio ATS, so their people were typed in as guests, email by
-- email, every time. client_contacts keeps them: who they are, which client they
-- belong to, where they are and their time zone. They have no login and no access.
-- A contact can come from Gio Sales (sales_contact_id: the client-contacts Edge
-- Function reads that client's contacts there) or be added here by whoever schedules.
--
-- scheduled_booking_contacts records who from the customer is on an interview, as an
-- interviewer or a guest, with the name and time zone the invite went out with.
-- scheduled_bookings.guest_emails still lists every one of them, so cancelling and
-- rescheduling keep reaching them exactly as before.

-- Who may see and change a client's people: Virgilio's own members (never external
-- users) who see the whole workspace or have a seat on a job with that client.
create or replace function public.client_contacts_access(_client uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.organizations o
      join public.members m on m.tenant_id = o.tenant_id and m.user_id = auth.uid()
     where o.id = _client
       and o.org_kind = 'client'
       and not coalesce(o.is_internal, false)
       and m.user_status = 'active'
       and m.user_type::text <> 'external'
       and (public.has_workspace_wide_access(o.tenant_id)
            or exists (select 1 from public.jobs j
                        where j.organization_id = o.id and j.id in (select public.my_job_ids()))));
$$;
revoke all on function public.client_contacts_access(uuid) from public, anon;
grant execute on function public.client_contacts_access(uuid) to authenticated, service_role;

create table if not exists public.client_contacts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id),
  -- The client (organizations.org_kind = 'client').
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 120),
  title text check (length(title) <= 120),
  email text not null check (email = lower(btrim(email)) and length(email) <= 255 and email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'),
  country text check (length(country) <= 120),
  region text check (length(region) <= 120),
  city text check (length(city) <= 120),
  time_zone text not null,
  -- The same person's contact in Gio Sales, when they are one there.
  sales_contact_id uuid,
  created_by uuid,
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  archived_by uuid
);
create unique index if not exists client_contacts_one_per_email
  on public.client_contacts (organization_id, email) where archived_at is null;
create unique index if not exists client_contacts_one_per_sales_contact
  on public.client_contacts (organization_id, sales_contact_id) where archived_at is null and sales_contact_id is not null;
alter table public.client_contacts enable row level security;
revoke all on table public.client_contacts from anon, authenticated;
grant select on table public.client_contacts to authenticated;
grant select, insert, update on table public.client_contacts to service_role;
create policy client_contacts_read on public.client_contacts
  for select to authenticated using (public.client_contacts_access(organization_id));
comment on table public.client_contacts is
  'A client''s people, for interviews: name, email, place and time zone. No login. Written only by client_contact_save and client_contact_set_archived.';

create or replace function public.client_contact_save(
  _client uuid, _id uuid, _name text, _title text, _email text,
  _country text, _region text, _city text, _time_zone text, _sales_contact_id uuid default null)
returns public.client_contacts
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(btrim(coalesce(_email, '')));
  v_name text := regexp_replace(btrim(coalesce(_name, '')), '[[:space:]]+', ' ', 'g');
  v_other public.client_contacts;
  v_row public.client_contacts;
begin
  if not public.client_contacts_access(_client) then
    raise exception 'You can''t change this client''s contacts.' using errcode = 'GCC01';
  end if;
  if v_name = '' or length(v_name) > 120 then
    raise exception 'Add their name.' using errcode = 'GCC02';
  end if;
  if length(v_email) > 255 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' then
    raise exception 'That email address isn''t valid.' using errcode = 'GCC02';
  end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = _time_zone) then
    raise exception 'Choose their time zone.' using errcode = 'GCC02';
  end if;

  select * into v_other from public.client_contacts c
   where c.organization_id = _client and c.email = v_email and c.id is distinct from _id
   order by c.archived_at is not null, c.archived_at desc
   limit 1;
  if v_other.id is not null and v_other.archived_at is null then
    raise exception '% already has that email.', v_other.name using errcode = 'GCC03';
  end if;

  if _id is not null then
    update public.client_contacts c
       set name = v_name, title = nullif(btrim(_title), ''), email = v_email,
           country = nullif(btrim(_country), ''), region = nullif(btrim(_region), ''), city = nullif(btrim(_city), ''),
           time_zone = _time_zone, sales_contact_id = coalesce(c.sales_contact_id, _sales_contact_id),
           updated_by = auth.uid(), updated_at = now()
     where c.id = _id and c.organization_id = _client and c.archived_at is null
     returning * into v_row;
    if v_row.id is null then
      raise exception 'This contact is no longer here.' using errcode = 'GCC04';
    end if;
    return v_row;
  end if;

  -- Someone archived before comes back as the same person.
  if v_other.id is not null then
    update public.client_contacts c
       set name = v_name, title = nullif(btrim(_title), ''),
           country = nullif(btrim(_country), ''), region = nullif(btrim(_region), ''), city = nullif(btrim(_city), ''),
           time_zone = _time_zone, sales_contact_id = coalesce(_sales_contact_id, c.sales_contact_id),
           archived_at = null, archived_by = null, updated_by = auth.uid(), updated_at = now()
     where c.id = v_other.id
     returning * into v_row;
    return v_row;
  end if;

  insert into public.client_contacts
    (tenant_id, organization_id, name, title, email, country, region, city, time_zone, sales_contact_id, created_by, updated_by)
  select o.tenant_id, o.id, v_name, nullif(btrim(_title), ''), v_email,
         nullif(btrim(_country), ''), nullif(btrim(_region), ''), nullif(btrim(_city), ''), _time_zone,
         _sales_contact_id, auth.uid(), auth.uid()
    from public.organizations o where o.id = _client
  returning * into v_row;
  return v_row;
exception when unique_violation then
  raise exception 'This contact is already saved.' using errcode = 'GCC03';
end $$;
revoke all on function public.client_contact_save(uuid, uuid, text, text, text, text, text, text, text, uuid) from public, anon;
grant execute on function public.client_contact_save(uuid, uuid, text, text, text, text, text, text, text, uuid) to authenticated;

-- Remove from the list (kept, with Undo). Interviews they were on keep their name.
create or replace function public.client_contact_set_archived(_id uuid, _archived boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.client_contacts;
begin
  select * into v from public.client_contacts c where c.id = _id;
  if v.id is null or not public.client_contacts_access(v.organization_id) then
    raise exception 'You can''t change this client''s contacts.' using errcode = 'GCC01';
  end if;
  update public.client_contacts c
     set archived_at = case when _archived then coalesce(c.archived_at, now()) end,
         archived_by = case when _archived then coalesce(c.archived_by, auth.uid()) end,
         updated_by = auth.uid(), updated_at = now()
   where c.id = _id;
exception when unique_violation then
  raise exception 'Someone else has that email now.' using errcode = 'GCC03';
end $$;
revoke all on function public.client_contact_set_archived(uuid, boolean) from public, anon;
grant execute on function public.client_contact_set_archived(uuid, boolean) to authenticated;

-- Who from the customer is on an interview.
create table if not exists public.scheduled_booking_contacts (
  booking_id uuid not null references public.scheduled_bookings(id) on delete cascade,
  email text not null,
  contact_id uuid references public.client_contacts(id) on delete set null,
  role text not null check (role in ('interviewer', 'guest')),
  name text not null,
  company text,
  time_zone text,
  created_at timestamptz not null default now(),
  primary key (booking_id, email)
);
create index if not exists scheduled_booking_contacts_contact on public.scheduled_booking_contacts (contact_id);
alter table public.scheduled_booking_contacts enable row level security;
revoke all on table public.scheduled_booking_contacts from anon, authenticated;
grant select on table public.scheduled_booking_contacts to authenticated;
grant select, insert, update on table public.scheduled_booking_contacts to service_role;
-- Whoever can read the interview (scheduled_bookings' own rules) can read who's on it.
create policy scheduled_booking_contacts_read on public.scheduled_booking_contacts
  for select to authenticated
  using (exists (select 1 from public.scheduled_bookings b where b.id = booking_id));
comment on table public.scheduled_booking_contacts is
  'A customer''s people on an interview, as interviewers or guests, with the name and time zone their invite used. Written by create-booking.';

-- ------------------------------------------------ a city's time zone

alter table public.geo_cities add column if not exists time_zone text;
comment on column public.geo_cities.time_zone is 'IANA zone from GeoNames (geo-load).';

-- The city's own zone; without one we know, its state's biggest city; for a country
-- alone, only when the whole country keeps one zone. Null when it isn't sure.
create or replace function public.geo_time_zone(_country text, _region text default null, _city text default null)
returns text
language sql
stable
set search_path = public
as $$
  with here as (
    select c.time_zone, c.population, c.name, c.ascii_name,
           nullif(btrim(_region), '') is not null and public.geo_fold(r.name) = public.geo_fold(btrim(_region)) as in_region
      from public.geo_cities c
      left join public.geo_regions r on r.country_code = c.country_code and r.code = c.region_code
     where c.country_code = upper(btrim(_country)) and c.time_zone is not null
  )
  select coalesce(
    (select h.time_zone from here h
      where nullif(btrim(_city), '') is not null
        and public.geo_fold(btrim(_city)) in (public.geo_fold(h.name), public.geo_fold(h.ascii_name))
      order by h.in_region desc, h.population desc limit 1),
    (select h.time_zone from here h where h.in_region order by h.population desc limit 1),
    (select min(h.time_zone) from here h having count(distinct h.time_zone) = 1));
$$;
revoke all on function public.geo_time_zone(text, text, text) from public, anon;
grant execute on function public.geo_time_zone(text, text, text) to authenticated;

-- ------------------------------------------------ the reminder the day before

-- Customers who interview get it too, in their own time zone; guests don't.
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
    union
    -- A customer on the panel (never a guest).
    select l.id, 'contact:' || c.email from live l
      join public.scheduled_booking_contacts c on c.booking_id = l.id
     where c.role = 'interviewer'
  )
  select p.id, p.who
    from people p
    left join public.interview_reminder_sends s on s.booking_id = p.id and s.recipient = p.who
   where s.booking_id is null
      or (s.sent_at is null and s.attempts < 5
          and (s.claimed_at is null or s.claimed_at < now() - interval '9 minutes'));
$$;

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
    -- Customers on the panel come after the team.
    select coalesce(v_hosts, array[]::text[]) || coalesce(array_agg(c.name order by c.name), array[]::text[])
      into v_hosts
      from public.scheduled_booking_contacts c
     where c.booking_id = d.id and c.role = 'interviewer';

    return query
      select b.id, d.who,
             (case when d.who = 'candidate' then b.candidate_email when ct.email is not null then ct.email else lower(au.email) end)::text,
             (case when d.who = 'candidate' then b.candidate_name
                   when ct.email is not null then split_part(btrim(ct.name), ' ', 1)
                   else coalesce(nullif(btrim(me.first_name), ''), 'there') end)::text,
             (case when d.who = 'candidate' then coalesce(nullif(b.candidate_timezone, ''), 'UTC')
                   when ct.email is not null then coalesce(nullif(ct.time_zone, ''), nullif(b.candidate_timezone, ''), 'UTC')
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
                          coalesce(ct.name, nullif(btrim(concat_ws(' ', me.first_name, me.last_name)), ''))),
             b.job_id, b.candidate_id
        from public.scheduled_bookings b
        left join public.job_hiring_stages st on st.id = b.job_hiring_stage_id
        left join public.job_stages js on js.id = st.stage_id
        left join public.jobs j on j.id = b.job_id
        left join public.profiles lead on lead.user_id = b.interviewer_id
        left join public.scheduled_booking_contacts ct on ct.booking_id = b.id and 'contact:' || ct.email = d.who
        left join auth.users au on d.who <> 'candidate' and au.id::text = d.who
        left join public.profiles me on d.who <> 'candidate' and me.user_id::text = d.who
       where b.id = d.id;
  end loop;
end $$;

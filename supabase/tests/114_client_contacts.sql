-- Customer contacts (20261229001029_client_contacts).
-- Uses real rows inside a transaction that always rolls back (the raise at the end
-- undoes everything; nothing is emailed). Expected:
--   admin:true internal-client:false ext:false outsider:false seat:true
--   save:Dana Test/dana.test@example.com/null/true dup:GCC03 bademail:GCC02 badzone:GCC02
--   edit:true archive:true gone:GCC04 back:true undo-conflict:GCC03 ext-save:GCC01 ext-read:0
--   write-direct:denied due:3 contact-row:true host-with:Dana Test candidate-hosts:2
--   zone:America/Phoenix/America/New_York/none
begin;
do $t$
declare
  admin uuid; ext uuid; cl uuid; internal uuid; seat uuid; ten uuid;
  b uuid; o text := ''; c public.client_contacts; c2 public.client_contacts; n int; r record; code text;
begin
  select o2.id, o2.tenant_id into cl, ten from public.organizations o2
   where o2.org_kind='client' and not o2.is_internal and o2.sales_company_id is not null
     and exists (select 1 from public.jobs j join public.job_assignments ja on ja.job_id=j.id and ja.deleted_at is null and ja.role='recruiter'
                   join public.members m on m.user_id=ja.user_id and m.tenant_id=o2.tenant_id and m.user_status='active' and m.user_type::text not in ('external','platform_admin','workspace_owner') and m.system_role::text <> 'admin'
                  where j.organization_id=o2.id)
   limit 1;
  select ja.user_id into seat from public.jobs j join public.job_assignments ja on ja.job_id=j.id and ja.deleted_at is null and ja.role='recruiter'
    join public.members m on m.user_id=ja.user_id and m.tenant_id=ten and m.user_status='active' and m.user_type::text not in ('external','platform_admin','workspace_owner') and m.system_role::text <> 'admin'
   where j.organization_id=cl limit 1;
  select id into internal from public.organizations where org_kind='client' and is_internal limit 1;
  select user_id into admin from public.members where tenant_id=ten and user_status='active' and user_type::text in ('platform_admin','workspace_owner') limit 1;
  select user_id into ext from public.members where tenant_id=ten and user_status='active' and user_type::text='external' limit 1;

  perform set_config('request.jwt.claims', json_build_object('sub',admin,'role','authenticated')::text, true);
  o := o||' admin:'||public.client_contacts_access(cl)||' internal-client:'||public.client_contacts_access(internal);
  perform set_config('request.jwt.claims', json_build_object('sub',ext,'role','authenticated')::text, true);
  o := o||' ext:'||public.client_contacts_access(cl);
  perform set_config('request.jwt.claims', json_build_object('sub',gen_random_uuid(),'role','authenticated')::text, true);
  o := o||' outsider:'||public.client_contacts_access(cl);
  perform set_config('request.jwt.claims', json_build_object('sub',seat,'role','authenticated')::text, true);
  o := o||' seat:'||coalesce(public.client_contacts_access(cl)::text,'-');

  c := public.client_contact_save(cl, null, '  Dana   Test ', '', ' Dana.Test@Example.COM ', 'United States', 'New York', 'New York', 'America/New_York');
  o := o||' save:'||c.name||'/'||c.email||'/'||coalesce(c.title,'null')||'/'||(c.tenant_id=ten);
  begin perform public.client_contact_save(cl, null, 'Other', null, 'dana.test@example.com', null, null, null, 'UTC'); exception when others then o := o||' dup:'||sqlstate; end;
  begin perform public.client_contact_save(cl, null, 'Other', null, 'nope', null, null, null, 'UTC'); exception when others then o := o||' bademail:'||sqlstate; end;
  begin perform public.client_contact_save(cl, null, 'Other', null, 'a@example.com', null, null, null, 'Mars/Base'); exception when others then o := o||' badzone:'||sqlstate; end;
  c2 := public.client_contact_save(cl, c.id, 'Dana T', 'VP', 'dana.t@example.com', null, null, null, 'America/Chicago');
  o := o||' edit:'||(c2.id=c.id and c2.email='dana.t@example.com' and c2.time_zone='America/Chicago');
  perform public.client_contact_set_archived(c.id, true);
  select archived_at is not null into code from public.client_contacts where id=c.id; o := o||' archive:'||code;
  begin perform public.client_contact_save(cl, c.id, 'x', null, 'dana.t@example.com', null, null, null, 'UTC'); exception when others then o := o||' gone:'||sqlstate; end;
  c2 := public.client_contact_save(cl, null, 'Dana Again', null, 'dana.t@example.com', null, null, null, 'America/New_York');
  o := o||' back:'||(c2.id=c.id);
  perform public.client_contact_set_archived(c.id, true);
  perform set_config('request.jwt.claims', json_build_object('sub',admin,'role','authenticated')::text, true);
  insert into public.client_contacts(tenant_id,organization_id,name,email,time_zone) values (ten,cl,'Someone','dana.t@example.com','UTC');
  begin perform public.client_contact_set_archived(c.id, false); exception when others then o := o||' undo-conflict:'||sqlstate; end;
  perform set_config('request.jwt.claims', json_build_object('sub',ext,'role','authenticated')::text, true);
  begin perform public.client_contact_save(cl, null, 'x', null, 'z@example.com', null, null, null, 'UTC'); exception when others then o := o||' ext-save:'||sqlstate; end;
  set local role authenticated;
  select count(*) into n from public.client_contacts where organization_id=cl; o := o||' ext-read:'||n;
  begin insert into public.client_contacts(tenant_id,organization_id,name,email,time_zone) values (ten,cl,'x','q@example.com','UTC'); o := o||' write-direct:ALLOWED'; exception when insufficient_privilege then o := o||' write-direct:denied'; end;
  reset role;

  -- The reminder reaches a customer who interviews, not a guest.
  select id into b from public.scheduled_bookings where status='confirmed' and interviewer_id is not null and candidate_confirmation_status is distinct from 'declined'
    and job_hiring_stage_id is not null and not exists (select 1 from public.scheduled_booking_attendees a where a.booking_id=scheduled_bookings.id) order by scheduled_start desc limit 1;
  update public.scheduled_bookings set scheduled_start=now()+interval '23 hours', scheduled_end=now()+interval '24 hours' where id=b;
  insert into public.interview_reminders values (b, true, now()) on conflict (booking_id) do update set to_candidate=true;
  insert into public.scheduled_booking_contacts(booking_id,email,contact_id,role,name,company,time_zone) values
    (b,'dana.t@example.com',c.id,'interviewer','Dana Test','Client','America/New_York'), (b,'omar@example.com',null,'guest','Omar Guest','Client','UTC');
  select count(*) into n from public.interview_reminders_due() d where d.booking_id=b; o := o||' due:'||n;
  for r in select * from public.interview_reminder_claim(200) x where x.booking_id=b loop
    if r.recipient='contact:dana.t@example.com' then
      o := o||' contact-row:'||(r.to_email='dana.t@example.com' and r.to_name='Dana' and r.time_zone='America/New_York' and cardinality(r.hosts)=2 and r.hosts[2]='Dana Test' and cardinality(r.others)=1);
    elsif r.recipient='candidate' then o := o||' candidate-hosts:'||cardinality(r.hosts);
    else o := o||' host-with:'||array_to_string(r.others,','); end if;
    if r.recipient like '%omar%' then o := o||' GUEST'; end if;
  end loop;

  -- A city's zone (rows of our own: the column is empty until geo-load runs again).
  update public.geo_cities set time_zone = case when region_code='AZ' then 'America/Phoenix' else 'America/New_York' end where country_code='US' and region_code in ('AZ','NY');
  o := o||' zone:'||coalesce(public.geo_time_zone('us','Arizona','Phoenix'),'-')||'/'||coalesce(public.geo_time_zone('US','New York','Nowhere At All'),'-')||'/'||coalesce(public.geo_time_zone('US'),'none');
  raise exception 'RESULT%', o;
end $t$;
rollback;

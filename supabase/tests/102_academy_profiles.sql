-- The personal side of a record goes to Gio Academy: an admin sends one person's profile, the
-- message carries the three parts with countries by name and nothing about pay, sending again
-- replaces the message still waiting, Academy's answers land on the person's row, a person
-- with nothing to copy is sent empty, one outside the workspace is skipped, a non-admin is refused, and a
-- hire's person.joined sends their profile by itself. Ends by raising its result: nothing is kept.
do $t$
declare
  tenant uuid := '5ba7b145-f251-4b18-8900-724cb06028ab';
  internal_org uuid; adm uuid; mate uuid; mate_email text; bare uuid; outsider uuid;
  cand uuid; job uuid; hired uuid; code text;
  v jsonb; o record; o2 record; ap record; p jsonb; k1 text; k2 text; n int; c0 int := 0;
  r text := '';
begin
  select id into internal_org from public.organizations where tenant_id = tenant and is_internal limit 1;
  select m.user_id into adm from public.members m join public.profiles p on p.user_id = m.user_id
   where m.tenant_id = tenant and m.user_status = 'active' and m.system_role = 'admin' and p.email like '%@%'
   order by m.created_at limit 1;
  select m.user_id, lower(p.email) into mate, mate_email from public.members m join public.profiles p on p.user_id = m.user_id
   where m.tenant_id = tenant and m.user_status = 'active' and m.system_role::text <> 'admin'
     and coalesce(m.user_type::text, '') <> 'external' and m.user_id <> adm and p.email like '%@%'
   order by m.created_at limit 1;
  -- A member with nothing on the personal side, if there is one.
  select m.user_id into bare from public.members m
   where m.tenant_id = tenant and m.user_status = 'active' and coalesce(m.user_type::text, '') <> 'external'
     and m.user_id not in (adm, mate)
     and not exists (select 1 from public.os_person_details d where d.tenant_id = tenant and d.user_id = m.user_id)
     and not exists (select 1 from public.os_person_shipping s where s.tenant_id = tenant and s.user_id = m.user_id)
     and not exists (select 1 from public.os_person_tax_address a where a.tenant_id = tenant and a.user_id = m.user_id)
   order by m.created_at limit 1;
  select u.id into outsider from auth.users u
   where not exists (select 1 from public.members m where m.user_id = u.id and m.tenant_id = tenant) limit 1;
  outsider := coalesce(outsider, gen_random_uuid());

  -- The mate may have been sent before this run (live rows): count from where they stand, and
  -- take a message of theirs still waiting as delivered, so the checks start from a clean outbox.
  select coalesce(sent_count, 0) into c0 from public.academy_profiles where tenant_id = tenant and user_id = mate;
  c0 := coalesce(c0, 0);
  update public.integration_outbox ox set delivered_at = now()
   from public.academy_profiles apx where apx.tenant_id = tenant and apx.user_id = mate and ox.idempotency_key = apx.last_key and ox.delivered_at is null;

  create temp table t_results (check_name text, ok boolean);

  -- Country names.
  insert into t_results select 'country_names', public.academy_country_name('MX') = 'Mexico'
    and public.academy_country_name(' ci ') = 'Côte d''Ivoire' and public.academy_country_name('US') = 'United States'
    and public.academy_country_name('ZZ') = 'ZZ' and public.academy_country_name(null) is null;

  -- The mate's personal side, as an admin writes it.
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', adm::text, true);
  insert into public.os_person_details (tenant_id, user_id, personal_email, personal_phone, birth_date, country_code, region, city)
  values (tenant, mate, 'Profile.Test@Example.com', '+52 33 1234 5678', date '1994-03-09', 'MX', 'Jalisco', 'Guadalajara')
  on conflict (tenant_id, user_id) do update
    set personal_email = excluded.personal_email, personal_phone = excluded.personal_phone, birth_date = excluded.birth_date,
        country_code = excluded.country_code, region = excluded.region, city = excluded.city;
  insert into public.os_person_shipping (tenant_id, user_id, recipient_name, line1, line2, city, region, postal_code, country_code, phone, notes)
  values (tenant, mate, null, 'Av. Chapultepec 12', 'Int. 4', 'Guadalajara', 'Jalisco', '44100', 'MX', '+52 33 0000 0000', 'Ring twice')
  on conflict (tenant_id, user_id) do update
    set recipient_name = excluded.recipient_name, line1 = excluded.line1, line2 = excluded.line2, city = excluded.city,
        region = excluded.region, postal_code = excluded.postal_code, country_code = excluded.country_code,
        phone = excluded.phone, notes = excluded.notes;
  insert into public.os_person_tax_address (tenant_id, user_id, same_as_shipping, line1, city, country_code)
  values (tenant, mate, false, 'Calle Falsa 123', 'Zapopan', 'MX')
  on conflict (tenant_id, user_id) do update
    set same_as_shipping = excluded.same_as_shipping, line1 = excluded.line1, line2 = null, city = excluded.city,
        region = null, postal_code = null, country_code = excluded.country_code;

  -- A non-admin is refused.
  perform set_config('request.jwt.claims', json_build_object('sub', mate, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', mate::text, true);
  begin
    perform public.academy_send_profiles(tenant, array[mate]);
    insert into t_results values ('non_admin_refused', false);
  exception when others then
    insert into t_results select 'non_admin_refused', sqlstate = '42501';
  end;
  insert into t_results select 'nothing_queued_by_refusal',
    coalesce((select sent_count from public.academy_profiles where tenant_id = tenant and user_id = mate), 0) = c0;

  -- An admin sends one person: the message.
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', adm::text, true);
  v := public.academy_send_profiles(tenant, array[mate]);
  insert into t_results select 'one_queued', (v->>'queued')::int = 1 and (v->>'skipped')::int = 0
    and v->'people'->0->>'replaced' = 'false';
  select * into ap from public.academy_profiles where tenant_id = tenant and user_id = mate;
  k1 := ap.last_key;
  select * into o from public.integration_outbox where idempotency_key = k1;
  insert into t_results select 'outbox_row', o.id is not null and o.target = 'gio_academy' and o.event = 'person.profile'
    and o.delivered_at is null and o.attempts = 0 and o.tenant_id = tenant;
  insert into t_results select 'body_shape', o.payload->>'app' = 'ats' and o.payload->>'kind' = 'person.profile'
    and o.payload->>'idempotency_key' = k1 and o.payload->>'email' = mate_email and o.payload->>'occurred_at' is not null;
  p := o.payload->'payload';
  insert into t_results select 'details_part', p->'details'->>'personal_email' = 'profile.test@example.com'
    and p->'details'->>'personal_phone' = '+52 33 1234 5678' and p->'details'->>'birth_date' = '1994-03-09'
    and p->'details'->>'country' = 'Mexico' and p->'details'->>'region' = 'Jalisco' and p->'details'->>'city' = 'Guadalajara';
  insert into t_results select 'shipping_part', p->'shipping'->>'line1' = 'Av. Chapultepec 12' and p->'shipping'->>'line2' = 'Int. 4'
    and p->'shipping'->>'city' = 'Guadalajara' and p->'shipping'->>'postal_code' = '44100' and p->'shipping'->>'country' = 'Mexico'
    and p->'shipping'->>'phone' = '+52 33 0000 0000' and p->'shipping'->>'notes' = 'Ring twice' and not (p->'shipping' ? 'recipient_name');
  insert into t_results select 'tax_part', (p->'tax_address'->>'same_as_shipping')::boolean = false
    and p->'tax_address'->>'line1' = 'Calle Falsa 123' and p->'tax_address'->>'city' = 'Zapopan' and p->'tax_address'->>'country' = 'Mexico'
    and not (p->'tax_address' ? 'postal_code');
  insert into t_results select 'nothing_about_pay', not (p ? 'bank') and not (p ? 'tax_ids') and not (p ? 'salary')
    and not (p ? 'earnings') and p::text not ilike '%clabe%' and p::text not ilike '%iban%';
  insert into t_results select 'profile_row', ap.email = mate_email and ap.sent_by = adm and ap.sent_count = c0 + 1
    and ap.parts = array['details', 'shipping', 'tax_address'] and ap.answer is null;

  -- Sending again replaces the message still waiting: one outbox row, a new key, fresh data.
  update public.os_person_shipping set notes = 'Ring three times' where tenant_id = tenant and user_id = mate;
  perform pg_sleep(0.002);
  v := public.academy_send_profiles(tenant, array[mate]);
  select * into ap from public.academy_profiles where tenant_id = tenant and user_id = mate;
  k2 := ap.last_key;
  select count(*) into n from public.integration_outbox where target = 'gio_academy' and event = 'person.profile'
    and payload->>'email' = mate_email and delivered_at is null;
  select * into o2 from public.integration_outbox where idempotency_key = k2;
  insert into t_results select 'resend_replaces', v->'people'->0->>'replaced' = 'true' and k2 <> k1 and n = 1
    and o2.id = o.id and o2.payload->'payload'->'shipping'->>'notes' = 'Ring three times' and ap.sent_count = c0 + 2
    and not exists (select 1 from public.integration_outbox where idempotency_key = k1);

  -- Academy's answers (the deliverer, service role).
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  v := public.academy_profile_answer(k2, 409, '{"error": "They are not a member of Gio Academy yet.", "code": "GPR03"}'::jsonb);
  select * into ap from public.academy_profiles where tenant_id = tenant and user_id = mate;
  insert into t_results select 'answer_waiting', (v->>'recorded')::boolean and ap.answer = 'waiting'
    and ap.answer_detail = 'They are not a member of Gio Academy yet.' and ap.answered_at is not null;
  v := public.academy_profile_answer(k2, 500, '{"error": "Could not record the event."}'::jsonb);
  select * into ap from public.academy_profiles where tenant_id = tenant and user_id = mate;
  insert into t_results select 'answer_5xx_ignored', not (v->>'recorded')::boolean and ap.answer = 'waiting';
  v := public.academy_profile_answer(k1, 200, '{"ok": true, "status": "copied"}'::jsonb);
  select * into ap from public.academy_profiles where tenant_id = tenant and user_id = mate;
  insert into t_results select 'stale_key_ignored', not (v->>'recorded')::boolean and ap.answer = 'waiting';
  v := public.academy_profile_answer(k2, 200, '{"ok": true, "status": "kept"}'::jsonb);
  select * into ap from public.academy_profiles where tenant_id = tenant and user_id = mate;
  insert into t_results select 'answer_kept', (v->>'recorded')::boolean and ap.answer = 'kept' and ap.answer_detail is null;
  v := public.academy_profile_answer(k2, 422, '{"error": "No workspace takes this email domain.", "code": "GPR02"}'::jsonb);
  select * into ap from public.academy_profiles where tenant_id = tenant and user_id = mate;
  insert into t_results select 'answer_refused', ap.answer = 'refused' and ap.answer_detail = 'No workspace takes this email domain.';
  v := public.academy_profile_answer(k2, 200, '{"ok": true, "status": "copied"}'::jsonb);
  select * into ap from public.academy_profiles where tenant_id = tenant and user_id = mate;
  insert into t_results select 'answer_copied', ap.answer = 'copied';

  -- Once delivered, sending again queues a new message (the old one stays as delivered).
  update public.integration_outbox set delivered_at = now() where idempotency_key = k2;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', adm::text, true);
  perform pg_sleep(0.002);
  v := public.academy_send_profiles(tenant, array[mate]);
  select * into ap from public.academy_profiles where tenant_id = tenant and user_id = mate;
  insert into t_results select 'after_delivery_new_row', v->'people'->0->>'replaced' = 'false' and ap.last_key <> k2
    and ap.answer is null and ap.sent_count = c0 + 3
    and exists (select 1 from public.integration_outbox where idempotency_key = k2 and delivered_at is not null)
    and exists (select 1 from public.integration_outbox where idempotency_key = ap.last_key and delivered_at is null);

  -- Skips: an outsider, a member with nothing to copy, a duplicate id.
  v := public.academy_send_profiles(tenant, array[outsider, outsider]);
  insert into t_results select 'outsider_skipped', (v->>'queued')::int = 0 and (v->>'skipped')::int = 1
    and v->'people'->0->>'reason' = 'not_active';
  -- Someone with nothing on the personal side is sent too, empty (a membership check; since the redirect step).
  if bare is not null then
    v := public.academy_send_profiles(tenant, array[bare]);
    select * into ap from public.academy_profiles where tenant_id = tenant and user_id = bare;
    insert into t_results select 'bare_pinged', (v->>'queued')::int = 1 and v->'people'->0->'parts' = '[]'::jsonb
      and ap.parts = '{}'::text[]
      and (select o3.payload->'payload' from public.integration_outbox o3 where o3.idempotency_key = ap.last_key) = '{}'::jsonb;
  else
    insert into t_results select 'bare_pinged', public.academy_profile_payload(tenant, gen_random_uuid()) is null;
  end if;

  -- Everyone: every active internal member with a work email, nobody external, nobody twice.
  v := public.academy_send_profiles(tenant);
  select count(*) into n from public.members m
   where m.tenant_id = tenant and m.user_status = 'active' and m.user_id is not null and coalesce(m.user_type::text, '') <> 'external'
     and exists (select 1 from public.profiles p where p.user_id = m.user_id and p.email like '%@%');
  insert into t_results select 'everyone', (v->>'queued')::int = n and (v->>'queued')::int >= 1
    and (select count(*) from public.academy_profiles where tenant_id = tenant) = n
    and not exists (select 1 from public.academy_profiles ap2 join public.members m on m.user_id = ap2.user_id and m.tenant_id = ap2.tenant_id
                     where ap2.tenant_id = tenant and coalesce(m.user_type::text, '') = 'external')
    and (select count(*) from public.integration_outbox where target = 'gio_academy' and event = 'person.profile' and delivered_at is null) = n;

  -- A hire signs in to Academy with the mate's work email: their profile goes by itself (sent by Gio).
  insert into public.candidates (candidate_name, tenant_id, email, location_country)
  values ('Profile Test Hire', tenant, 'profile.hire@gmail.test', 'Mexico') returning id into cand;
  insert into public.jobs (title, tenant_id, organization_id, status, currency, created_by, department)
  values ('Profile test job', tenant, internal_org, 'open', 'MXN', adm, 'Sales') returning id into job;
  select job_code into code from public.jobs where id = job;
  insert into public.job_candidate_associations (candidate_id, job_id, status, hired_at, hire_start_date)
  values (cand, job, 'hired', now(), current_date + 14) returning id into hired;
  perform public.academy_send_hire(hired);
  select * into ap from public.academy_profiles where tenant_id = tenant and user_id = mate;
  k1 := ap.last_key;
  update public.integration_outbox set delivered_at = now() where idempotency_key = k1;
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  perform pg_sleep(0.002);
  v := public.academy_hire_joined(jsonb_build_object('candidate_id', cand, 'job_code', code, 'employee_code', 'VA-TEST',
         'email', upper(mate_email), 'full_name', 'Profile Test Hire', 'joined_at', now()));
  select * into ap from public.academy_profiles where tenant_id = tenant and user_id = mate;
  insert into t_results select 'joined_sends_profile', (v->>'found')::boolean and (v->'profile'->>'queued')::boolean
    and ap.last_key <> k1 and ap.sent_by is null and ap.sent_count = c0 + 5
    and exists (select 1 from public.integration_outbox where idempotency_key = ap.last_key and delivered_at is null);
  insert into t_results select 'hire_still_marked',
    exists (select 1 from public.academy_hires where association_id = hired and joined_at is not null and employee_code = 'VA-TEST');
  -- An email nobody in the workspace has: the hire is marked, no profile goes.
  v := public.academy_hire_joined(jsonb_build_object('candidate_id', cand, 'job_code', code, 'email', 'nobody.here@virgilio.tech'));
  insert into t_results select 'unknown_email_no_profile', (v->>'found')::boolean and not (v ? 'profile');

  select string_agg(check_name || '=' || ok, ' | ' order by check_name) into r from t_results;
  raise exception 'RESULTS % checks, % failed: %', (select count(*) from t_results), (select count(*) from t_results where not ok), r;
end $t$;

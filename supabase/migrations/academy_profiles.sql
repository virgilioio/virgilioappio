-- The personal side of a person's record goes to Gio Academy (2026-12-15; Gio Academy
-- docs/ia-v2.md 8.3 step 4). Academy's My profile now holds the Personal, Shipping address and
-- Tax address cards; the rows the ATS kept (os_person_details, os_person_shipping,
-- os_person_tax_address) are copied over once through the integration outbox (target
-- gio_academy, kind person.profile, delivered by deliver-integration-outbox to Academy's
-- gio-events, which hands it to Academy's profile_receive). Academy fills what it has nothing
-- for and never writes over something someone wrote there; a repeated key answers the first
-- time again. Countries go by their English name (Academy stores names, the ATS codes).
-- Nothing about pay: no bank details, tax IDs, earnings or salaries leave the ATS here.
--
-- academy_profiles keeps one row per person sent: the work email the copy was keyed by, who
-- sent it (null: Gio, on person.joined), how many times, the last message's key and Academy's
-- answer to it (copied, kept, waiting, refused). One message in flight per person: sending
-- again replaces the message still waiting in the outbox instead of queueing a second one.
-- Academy answers 409 while the person is not a member there yet (GPR03): the deliverer keeps
-- the message and tries again every 12 hours without using up attempts, and when Academy says
-- they signed in (person.joined, academy_hire_joined) the ATS sends their profile at once.
--
-- Who: People & Access admins (is_os_admin) send, for one person, several or everyone;
-- active internal members only (never externals), and only those with something to copy.

-- 1. Country names, the list both apps' pickers share (src/constants/countries.ts here,
--    src/lib/countries.ts in Academy). An unknown code comes back as itself.
create or replace function public.academy_country_name(_code text)
returns text
language sql immutable set search_path = public as $$
  select coalesce((
    select n from (values
      ('AF', 'Afghanistan'), ('AL', 'Albania'), ('DZ', 'Algeria'), ('AD', 'Andorra'),
      ('AO', 'Angola'), ('AG', 'Antigua and Barbuda'), ('AR', 'Argentina'), ('AM', 'Armenia'),
      ('AU', 'Australia'), ('AT', 'Austria'), ('AZ', 'Azerbaijan'), ('BS', 'Bahamas'),
      ('BH', 'Bahrain'), ('BD', 'Bangladesh'), ('BB', 'Barbados'), ('BY', 'Belarus'),
      ('BE', 'Belgium'), ('BZ', 'Belize'), ('BJ', 'Benin'), ('BT', 'Bhutan'),
      ('BO', 'Bolivia'), ('BA', 'Bosnia and Herzegovina'), ('BW', 'Botswana'), ('BR', 'Brazil'),
      ('BN', 'Brunei'), ('BG', 'Bulgaria'), ('BF', 'Burkina Faso'), ('BI', 'Burundi'),
      ('CV', 'Cabo Verde'), ('KH', 'Cambodia'), ('CM', 'Cameroon'), ('CA', 'Canada'),
      ('CF', 'Central African Republic'), ('TD', 'Chad'), ('CL', 'Chile'), ('CN', 'China'),
      ('CO', 'Colombia'), ('KM', 'Comoros'), ('CG', 'Congo'), ('CD', 'Congo (Democratic Republic)'),
      ('CR', 'Costa Rica'), ('CI', 'Côte d''Ivoire'), ('HR', 'Croatia'), ('CU', 'Cuba'),
      ('CY', 'Cyprus'), ('CZ', 'Czech Republic'), ('DK', 'Denmark'), ('DJ', 'Djibouti'),
      ('DM', 'Dominica'), ('DO', 'Dominican Republic'), ('EC', 'Ecuador'), ('EG', 'Egypt'),
      ('SV', 'El Salvador'), ('GQ', 'Equatorial Guinea'), ('ER', 'Eritrea'), ('EE', 'Estonia'),
      ('SZ', 'Eswatini'), ('ET', 'Ethiopia'), ('FJ', 'Fiji'), ('FI', 'Finland'),
      ('FR', 'France'), ('GA', 'Gabon'), ('GM', 'Gambia'), ('GE', 'Georgia'),
      ('DE', 'Germany'), ('GH', 'Ghana'), ('GR', 'Greece'), ('GD', 'Grenada'),
      ('GT', 'Guatemala'), ('GN', 'Guinea'), ('GW', 'Guinea-Bissau'), ('GY', 'Guyana'),
      ('HT', 'Haiti'), ('HN', 'Honduras'), ('HU', 'Hungary'), ('IS', 'Iceland'),
      ('IN', 'India'), ('ID', 'Indonesia'), ('IR', 'Iran'), ('IQ', 'Iraq'),
      ('IE', 'Ireland'), ('IL', 'Israel'), ('IT', 'Italy'), ('JM', 'Jamaica'),
      ('JP', 'Japan'), ('JO', 'Jordan'), ('KZ', 'Kazakhstan'), ('KE', 'Kenya'),
      ('KI', 'Kiribati'), ('KP', 'Korea (North)'), ('KR', 'Korea (South)'), ('KW', 'Kuwait'),
      ('KG', 'Kyrgyzstan'), ('LA', 'Laos'), ('LV', 'Latvia'), ('LB', 'Lebanon'),
      ('LS', 'Lesotho'), ('LR', 'Liberia'), ('LY', 'Libya'), ('LI', 'Liechtenstein'),
      ('LT', 'Lithuania'), ('LU', 'Luxembourg'), ('MG', 'Madagascar'), ('MW', 'Malawi'),
      ('MY', 'Malaysia'), ('MV', 'Maldives'), ('ML', 'Mali'), ('MT', 'Malta'),
      ('MH', 'Marshall Islands'), ('MR', 'Mauritania'), ('MU', 'Mauritius'), ('MX', 'Mexico'),
      ('FM', 'Micronesia'), ('MD', 'Moldova'), ('MC', 'Monaco'), ('MN', 'Mongolia'),
      ('ME', 'Montenegro'), ('MA', 'Morocco'), ('MZ', 'Mozambique'), ('MM', 'Myanmar'),
      ('NA', 'Namibia'), ('NR', 'Nauru'), ('NP', 'Nepal'), ('NL', 'Netherlands'),
      ('NZ', 'New Zealand'), ('NI', 'Nicaragua'), ('NE', 'Niger'), ('NG', 'Nigeria'),
      ('MK', 'North Macedonia'), ('NO', 'Norway'), ('OM', 'Oman'), ('PK', 'Pakistan'),
      ('PW', 'Palau'), ('PS', 'Palestine'), ('PA', 'Panama'), ('PG', 'Papua New Guinea'),
      ('PY', 'Paraguay'), ('PE', 'Peru'), ('PH', 'Philippines'), ('PL', 'Poland'),
      ('PT', 'Portugal'), ('QA', 'Qatar'), ('RO', 'Romania'), ('RU', 'Russia'),
      ('RW', 'Rwanda'), ('KN', 'Saint Kitts and Nevis'), ('LC', 'Saint Lucia'), ('VC', 'Saint Vincent and the Grenadines'),
      ('WS', 'Samoa'), ('SM', 'San Marino'), ('ST', 'São Tomé and Príncipe'), ('SA', 'Saudi Arabia'),
      ('SN', 'Senegal'), ('RS', 'Serbia'), ('SC', 'Seychelles'), ('SL', 'Sierra Leone'),
      ('SG', 'Singapore'), ('SK', 'Slovakia'), ('SI', 'Slovenia'), ('SB', 'Solomon Islands'),
      ('SO', 'Somalia'), ('ZA', 'South Africa'), ('SS', 'South Sudan'), ('ES', 'Spain'),
      ('LK', 'Sri Lanka'), ('SD', 'Sudan'), ('SR', 'Suriname'), ('SE', 'Sweden'),
      ('CH', 'Switzerland'), ('SY', 'Syria'), ('TJ', 'Tajikistan'), ('TZ', 'Tanzania'),
      ('TH', 'Thailand'), ('TL', 'Timor-Leste'), ('TG', 'Togo'), ('TO', 'Tonga'),
      ('TT', 'Trinidad and Tobago'), ('TN', 'Tunisia'), ('TR', 'Turkey'), ('TM', 'Turkmenistan'),
      ('TV', 'Tuvalu'), ('UG', 'Uganda'), ('UA', 'Ukraine'), ('AE', 'United Arab Emirates'),
      ('GB', 'United Kingdom'), ('US', 'United States'), ('UY', 'Uruguay'), ('UZ', 'Uzbekistan'),
      ('VU', 'Vanuatu'), ('VA', 'Vatican City'), ('VE', 'Venezuela'), ('VN', 'Vietnam'),
      ('YE', 'Yemen'), ('ZM', 'Zambia'), ('ZW', 'Zimbabwe')
    ) as c(k, n) where c.k = upper(btrim(coalesce(_code, '')))
  ), nullif(upper(btrim(coalesce(_code, ''))), ''))
$$;
revoke all on function public.academy_country_name(text) from public, anon;
grant execute on function public.academy_country_name(text) to authenticated, service_role;

-- 2. What was sent and what Academy answered, per person.
create table public.academy_profiles (
  tenant_id      uuid not null references public.tenants(id) on delete cascade,
  user_id        uuid not null references auth.users(id) on delete cascade,
  email          text not null,
  sent_at        timestamptz not null default now(),
  sent_by        uuid references auth.users(id) on delete set null,
  sent_count     int not null default 1,
  last_key       text not null,
  parts          text[] not null default '{}',
  answer         text check (answer is null or answer in ('copied', 'kept', 'waiting', 'refused')),
  answer_detail  text,
  answered_at    timestamptz,
  created_at     timestamptz not null default now(),
  primary key (tenant_id, user_id)
);
comment on table public.academy_profiles is
  'The personal side of a record sent to Gio Academy: the last message per person and Academy''s answer. sent_by null means Gio sent it on person.joined.';
create index academy_profiles_last_key on public.academy_profiles (last_key);

alter table public.academy_profiles enable row level security;
grant select on public.academy_profiles to authenticated;
grant all on public.academy_profiles to service_role;
create policy "Admins and the person read academy profiles" on public.academy_profiles for select to authenticated
  using (user_id = auth.uid() or public.is_os_admin(tenant_id));

-- 3. The message's payload: the three parts as Academy's profile_receive reads them, each only
--    when the ATS holds a row; null when there is nothing to copy. Countries by name.
create or replace function public.academy_profile_payload(_tenant_id uuid, _user_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d record; s record; t record; v jsonb := '{}'::jsonb;
begin
  select * into d from public.os_person_details where tenant_id = _tenant_id and user_id = _user_id;
  if found then
    v := v || jsonb_build_object('details', jsonb_strip_nulls(jsonb_build_object(
      'personal_email', d.personal_email, 'personal_phone', d.personal_phone, 'birth_date', d.birth_date,
      'country', public.academy_country_name(d.country_code), 'region', d.region, 'city', d.city)));
  end if;
  select * into s from public.os_person_shipping where tenant_id = _tenant_id and user_id = _user_id;
  if found then
    v := v || jsonb_build_object('shipping', jsonb_strip_nulls(jsonb_build_object(
      'recipient_name', s.recipient_name, 'line1', s.line1, 'line2', s.line2, 'city', s.city, 'region', s.region,
      'postal_code', s.postal_code, 'country', public.academy_country_name(s.country_code), 'phone', s.phone, 'notes', s.notes)));
  end if;
  select * into t from public.os_person_tax_address where tenant_id = _tenant_id and user_id = _user_id;
  if found then
    v := v || jsonb_build_object('tax_address', jsonb_strip_nulls(jsonb_build_object(
      'same_as_shipping', t.same_as_shipping, 'line1', t.line1, 'line2', t.line2, 'city', t.city, 'region', t.region,
      'postal_code', t.postal_code, 'country', public.academy_country_name(t.country_code))));
  end if;
  return case when v = '{}'::jsonb then null else v end;
end $$;
revoke all on function public.academy_profile_payload(uuid, uuid) from public, anon, authenticated;
grant execute on function public.academy_profile_payload(uuid, uuid) to service_role;

-- 4. Queue one person's profile (internal; the senders below call it). An active internal
--    member with a work email and something to copy; a message of theirs still waiting in the
--    outbox is replaced in place (fresh data, a new key, attempts back to 0), so at most one is
--    in flight per person. Answers what happened and why.
create or replace function public.academy_queue_profile(_tenant_id uuid, _user_id uuid, _by uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  m record; v_email text; v_payload jsonb; v_parts text[]; v_key text; v_body jsonb; v_at timestamptz; prev record;
begin
  select mm.*, p.email as profile_email into m
    from public.members mm left join public.profiles p on p.user_id = mm.user_id
   where mm.tenant_id = _tenant_id and mm.user_id = _user_id;
  if m.user_id is null or m.user_status <> 'active' then
    return jsonb_build_object('user_id', _user_id, 'queued', false, 'reason', 'not_active');
  end if;
  if coalesce(m.user_type::text, '') = 'external' then
    return jsonb_build_object('user_id', _user_id, 'queued', false, 'reason', 'external');
  end if;
  v_email := lower(nullif(btrim(coalesce(m.profile_email, '')), ''));
  if v_email is null then
    return jsonb_build_object('user_id', _user_id, 'queued', false, 'reason', 'no_email');
  end if;
  v_payload := public.academy_profile_payload(_tenant_id, _user_id);
  if v_payload is null then
    return jsonb_build_object('user_id', _user_id, 'queued', false, 'reason', 'nothing_to_copy');
  end if;
  select array_agg(k order by k) into v_parts from jsonb_object_keys(v_payload) k;
  select greatest(
      (select updated_at from public.os_person_details where tenant_id = _tenant_id and user_id = _user_id),
      (select updated_at from public.os_person_shipping where tenant_id = _tenant_id and user_id = _user_id),
      (select updated_at from public.os_person_tax_address where tenant_id = _tenant_id and user_id = _user_id))
    into v_at;

  v_key := 'person.profile:' || _user_id || ':' || floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
  v_body := jsonb_build_object(
    'app', 'ats', 'idempotency_key', v_key, 'kind', 'person.profile', 'email', v_email,
    'occurred_at', coalesce(v_at, now()), 'payload', v_payload);

  select o.* into prev from public.academy_profiles ap join public.integration_outbox o on o.idempotency_key = ap.last_key
   where ap.tenant_id = _tenant_id and ap.user_id = _user_id and o.delivered_at is null;
  if prev.id is not null then
    update public.integration_outbox
       set payload = v_body, idempotency_key = v_key, attempts = 0, next_attempt_at = now(), last_error = null
     where id = prev.id;
  else
    insert into public.integration_outbox (tenant_id, target, event, payload, idempotency_key)
    values (_tenant_id, 'gio_academy', 'person.profile', v_body, v_key);
  end if;
  insert into public.academy_profiles (tenant_id, user_id, email, sent_by, last_key, parts)
  values (_tenant_id, _user_id, v_email, _by, v_key, v_parts)
  on conflict (tenant_id, user_id) do update
    set email = excluded.email, sent_at = now(), sent_by = excluded.sent_by, sent_count = academy_profiles.sent_count + 1,
        last_key = excluded.last_key, parts = excluded.parts, answer = null, answer_detail = null, answered_at = null;
  return jsonb_build_object('user_id', _user_id, 'queued', true, 'replaced', prev.id is not null, 'key', v_key, 'parts', to_jsonb(v_parts));
end $$;
revoke all on function public.academy_queue_profile(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.academy_queue_profile(uuid, uuid, uuid) to service_role;

-- 5. Send profiles to Gio Academy: People & Access admins, for the people named or, with no
--    list, every active internal member of the workspace. Answers how many were queued and who
--    was skipped and why (not_active, external, no_email, nothing_to_copy).
create or replace function public.academy_send_profiles(_tenant_id uuid, _user_ids uuid[] default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare ids uuid[]; u uuid; r jsonb; results jsonb := '[]'::jsonb; n_queued int := 0; n_skipped int := 0;
begin
  if not public.is_os_admin(_tenant_id) then
    raise exception 'Only People & Access admins send profiles to Gio Academy.' using errcode = '42501';
  end if;
  if _user_ids is null then
    select array_agg(m.user_id order by m.created_at) into ids from public.members m
     where m.tenant_id = _tenant_id and m.user_status = 'active' and m.user_id is not null
       and coalesce(m.user_type::text, '') <> 'external';
  else
    select array_agg(distinct x) into ids from unnest(_user_ids) x where x is not null;
  end if;
  foreach u in array coalesce(ids, '{}'::uuid[]) loop
    r := public.academy_queue_profile(_tenant_id, u, auth.uid());
    if (r->>'queued')::boolean then n_queued := n_queued + 1; else n_skipped := n_skipped + 1; end if;
    results := results || r;
  end loop;
  return jsonb_build_object('queued', n_queued, 'skipped', n_skipped, 'people', results);
end $$;
revoke all on function public.academy_send_profiles(uuid, uuid[]) from public, anon;
grant execute on function public.academy_send_profiles(uuid, uuid[]) to authenticated;

-- 6. Academy's answer to a message (deliver-integration-outbox, service role only): 2xx with
--    its status (copied or kept), 409 waiting (not a member there yet), 422 refused with the
--    reason. Anything else is a delivery problem the outbox row keeps. A key that is no longer
--    the person's last message changes nothing.
create or replace function public.academy_profile_answer(_key text, _status int, _body jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_answer text; v_detail text; n int;
begin
  if _status between 200 and 299 then
    v_answer := case when coalesce(_body->>'status', '') = 'kept' then 'kept' else 'copied' end;
  elsif _status = 409 then
    v_answer := 'waiting'; v_detail := nullif(btrim(coalesce(_body->>'error', '')), '');
  elsif _status = 422 then
    v_answer := 'refused'; v_detail := nullif(btrim(coalesce(_body->>'error', '')), '');
  else
    return jsonb_build_object('recorded', false);
  end if;
  update public.academy_profiles
     set answer = v_answer, answer_detail = left(v_detail, 300), answered_at = now()
   where last_key = _key;
  get diagnostics n = row_count;
  return jsonb_build_object('recorded', n > 0, 'answer', v_answer);
end $$;
revoke all on function public.academy_profile_answer(text, int, jsonb) from public, anon, authenticated;
grant execute on function public.academy_profile_answer(text, int, jsonb) to service_role;

-- 7. When Academy says a hire signed in (person.joined), their profile goes at once: the ATS
--    member with that work email, if there is one with something to copy (sent by Gio). The
--    rest of academy_hire_joined is unchanged (2026-12-14).
create or replace function public.academy_hire_joined(_payload jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare h record; j record; v_cand uuid; v_code text; v_name text; v_first boolean; v_email text; v_member uuid; v_profile jsonb;
begin
  begin
    v_cand := (_payload->>'candidate_id')::uuid;
  exception when others then
    raise exception 'The message names no candidate.' using errcode = 'GAC04';
  end;
  v_code := nullif(trim(coalesce(_payload->>'job_code', '')), '');
  select h0.* into h from public.academy_hires h0 join public.jobs j0 on j0.id = h0.job_id
   where h0.candidate_id = v_cand and (v_code is null or j0.job_code = v_code)
   order by h0.sent_at desc limit 1;
  if h.id is null then
    return jsonb_build_object('found', false);
  end if;
  v_first := h.joined_at is null;
  update public.academy_hires
     set joined_at = coalesce(joined_at, nullif(_payload->>'joined_at', '')::timestamptz, now()),
         employee_code = coalesce(nullif(trim(coalesce(_payload->>'employee_code', '')), ''), employee_code),
         academy_email = coalesce(lower(nullif(trim(coalesce(_payload->>'email', '')), '')), academy_email)
   where id = h.id;
  if v_first and h.sent_by is not null then
    select * into j from public.jobs where id = h.job_id;
    select nullif(trim(coalesce(_payload->>'full_name', '')), '') into v_name;
    if v_name is null then select candidate_name into v_name from public.candidates where id = h.candidate_id; end if;
    perform public.emit_notification(
      h.sent_by, h.tenant_id, 'team', null, v_name, null,
      v_name || ' signed in to Gio Academy', j.title,
      case when nullif(trim(coalesce(_payload->>'employee_code', '')), '') is not null
           then 'In Gio Academy as ' || trim(_payload->>'employee_code') else 'Their record and plans are live.' end,
      'candidate', h.candidate_id, h.job_id, h.candidate_id,
      '/jobs/' || h.job_id || '/candidates/' || h.candidate_id,
      jsonb_build_object('source', 'academy', 'academy_hire_id', h.id));
  end if;
  -- Their profile, now that Academy knows them.
  v_email := lower(nullif(trim(coalesce(_payload->>'email', '')), ''));
  if v_email is not null then
    select m.user_id into v_member from public.members m join public.profiles p on p.user_id = m.user_id
     where m.tenant_id = h.tenant_id and m.user_status = 'active' and coalesce(m.user_type::text, '') <> 'external'
       and lower(p.email) = v_email
     order by m.created_at limit 1;
    if v_member is not null then
      v_profile := public.academy_queue_profile(h.tenant_id, v_member, null);
    end if;
  end if;
  return jsonb_strip_nulls(jsonb_build_object('found', true, 'first', v_first, 'id', h.id, 'profile', v_profile));
end $$;
revoke all on function public.academy_hire_joined(jsonb) from public, anon, authenticated;
grant execute on function public.academy_hire_joined(jsonb) to service_role;

-- The ATS learns who is in Gio Academy, so My profile can open there (Gio Academy docs/ia-v2.md
-- 8.3 step 4, the redirect; 2026-12-15). Two changes to the sender of 20261215042612:
--   1. academy_queue_profile sends a person with nothing on the personal side too, as an empty
--      person.profile: Academy (0017) answers kept for a member and "not a member yet" (409) for
--      anyone else, so every active internal member gets an academy_profiles row whose answer says
--      whether Academy knows them. copied or kept = in Academy; waiting = not yet.
--   2. academy_member_joined takes Academy's member.joined (someone invited by hand accepted their
--      Academy invitation; hires keep person.joined): their profile goes at once, by Gio, instead of
--      on the 12-hour retry. GAC06: the message names no email.
-- No table changes.

-- 1. The sender, with an empty profile for someone with nothing on the personal side.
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
  -- Nothing on the personal side: the message still goes, empty, as a membership check. Academy
  -- answers kept for a member and 409 for anyone else, so the ATS knows who is in Academy even
  -- when there is nothing to copy (2026-12-15, the My profile redirect).
  v_payload := coalesce(public.academy_profile_payload(_tenant_id, _user_id), '{}'::jsonb);
  select coalesce(array_agg(k order by k), '{}'::text[]) into v_parts from jsonb_object_keys(v_payload) k;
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

-- 2. Someone invited to Academy by hand has accepted: send their profile now (sent by Gio). The
--    active internal member with that work email, in every workspace that has one.
create or replace function public.academy_member_joined(_payload jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_email text; m record; results jsonb := '[]'::jsonb;
begin
  v_email := lower(nullif(btrim(coalesce(_payload->>'email', '')), ''));
  if v_email is null then
    raise exception 'The message names no email.' using errcode = 'GAC06';
  end if;
  for m in select mm.tenant_id, mm.user_id from public.members mm join public.profiles p on p.user_id = mm.user_id
            where mm.user_status = 'active' and coalesce(mm.user_type::text, '') <> 'external' and lower(p.email) = v_email
            order by mm.created_at loop
    results := results || public.academy_queue_profile(m.tenant_id, m.user_id, null);
  end loop;
  return jsonb_build_object('found', jsonb_array_length(results) > 0, 'profiles', results);
end $$;
revoke all on function public.academy_member_joined(jsonb) from public, anon, authenticated;
grant execute on function public.academy_member_joined(jsonb) to service_role;

-- Gio Academy adds Virgilio's people: academy_access_grant makes an invited member with no expiry,
-- answers repeats the same, changes roles, withdraws an invitation, refuses what offboarding should
-- do and what the ATS would take as external; a member it made rings Academy when they sign in.
-- Runs in Virgilio's tenant and ends by raising its result: nothing is kept.
do $t$
declare
  tenant uuid := '5ba7b145-f251-4b18-8900-724cb06028ab';
  org uuid := '49105bb0-54c4-459c-8e0d-1833f6676357';
  em text := 'academy-access-test@virgilio.tech';
  r1 uuid := gen_random_uuid(); r2 uuid := gen_random_uuid(); r3 uuid := gen_random_uuid(); r4 uuid := gen_random_uuid();
  r5 uuid := gen_random_uuid(); r6 uuid := gen_random_uuid(); r7 uuid := gen_random_uuid(); r8 uuid := gen_random_uuid();
  u_new uuid := gen_random_uuid(); mate uuid; mate_role text;
  v jsonb; m record; ap record; r text := ''; refused boolean; n int;
begin
  create temp table t_results (check_name text, ok boolean);

  -- 1. A new person: an invited member with no expiry, in Virgilio's organization.
  v := public.academy_access_grant(jsonb_build_object('request_id', r1, 'grant_id', gen_random_uuid(), 'org_id', org,
         'email', ' ' || upper(em) || ' ', 'role', 'member', 'actor_email', 'someone@virgilio.tech'));
  select * into m from public.members where id = (v->>'member_id')::uuid;
  insert into t_results select 'invited_member_made', (v->>'ok')::boolean and v->>'outcome' = 'invited' and not (v->>'repeat')::boolean
    and m.tenant_id = tenant and m.organization_id = tenant and m.user_status = 'invited' and m.user_id is null
    and m.invited_email = em and m.system_role::text = 'member' and m.user_type::text = 'member'
    and m.invite_token is not null and m.invite_expires_at is null;
  insert into t_results select 'request_recorded', exists (select 1 from public.academy_access_requests q
    where q.request_id = r1 and q.tenant_id = tenant and q.email = em and q.role = 'member' and q.outcome = 'invited' and q.member_id = m.id);

  -- 2. The same request again answers the same, repeat true, and makes nothing more.
  v := public.academy_access_grant(jsonb_build_object('request_id', r1, 'org_id', org, 'email', em, 'role', 'member'));
  select count(*) into n from public.members where tenant_id = tenant and invited_email = em;
  insert into t_results select 'repeat_same_answer', (v->>'repeat')::boolean and v->>'outcome' = 'invited' and (v->>'member_id')::uuid = m.id and n = 1;

  -- 3. A role change before they joined moves the invitation's role.
  v := public.academy_access_grant(jsonb_build_object('request_id', r2, 'org_id', org, 'email', em, 'role', 'admin'));
  select * into m from public.members where id = m.id;
  insert into t_results select 'invite_role_changed', v->>'outcome' = 'invite_updated' and m.system_role::text = 'admin' and m.user_status = 'invited';
  v := public.academy_access_grant(jsonb_build_object('request_id', r3, 'org_id', org, 'email', em, 'role', 'admin'));
  insert into t_results select 'same_role_unchanged', v->>'outcome' = 'unchanged' and (v->>'ok')::boolean;

  -- 4. They sign in here (what reconcile_pending_invitation does): Academy hears their profile.
  insert into auth.users (instance_id, id, aud, role, email, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at, confirmation_token, recovery_token, email_change, email_change_token_new)
  values ('00000000-0000-0000-0000-000000000000', u_new, 'authenticated', 'authenticated', em,
    '{}'::jsonb, '{"full_name": "Access Test"}'::jsonb, now(), now(), '', '', '', '');
  insert into public.profiles (user_id, email, first_name, last_name) values (u_new, em, 'Access', 'Test')
  on conflict (user_id) do update set email = excluded.email;
  update public.members set user_id = u_new, user_status = 'active' where id = m.id;
  select * into ap from public.academy_profiles where tenant_id = tenant and user_id = u_new;
  insert into t_results select 'sign_in_sends_profile', ap.user_id is not null and ap.sent_by is null and ap.sent_count = 1
    and exists (select 1 from public.integration_outbox o where o.idempotency_key = ap.last_key and o.target = 'gio_academy'
                 and o.event = 'person.profile' and o.payload->>'email' = em);

  -- 5. Once active: a role change moves system_role; removing is refused (offboarding).
  v := public.academy_access_grant(jsonb_build_object('request_id', r4, 'org_id', org, 'email', em, 'role', 'member'));
  select * into m from public.members where id = m.id;
  insert into t_results select 'active_role_changed', v->>'outcome' = 'role_changed' and m.system_role::text = 'member' and m.user_status = 'active';
  v := public.academy_access_grant(jsonb_build_object('request_id', r5, 'org_id', org, 'email', em, 'role', null));
  select * into m from public.members where id = m.id;
  insert into t_results select 'remove_joined_refused', not (v->>'ok')::boolean and v->>'outcome' = 'refused'
    and v->>'detail' like 'Removing Gio ATS%' and m.user_status = 'active';

  -- 6. Withdrawing an invitation before they joined expires it, so sign-in no longer links it.
  v := public.academy_access_grant(jsonb_build_object('request_id', r6, 'org_id', org, 'email', 'academy-access-other@virgilio.tech', 'role', 'member'));
  v := public.academy_access_grant(jsonb_build_object('request_id', r7, 'org_id', org, 'email', 'academy-access-other@virgilio.tech', 'role', null));
  select * into m from public.members where tenant_id = tenant and invited_email = 'academy-access-other@virgilio.tech';
  insert into t_results select 'invite_withdrawn', v->>'outcome' = 'invite_revoked' and m.user_status = 'invited' and m.invite_expires_at <= now();

  -- 7. An address the ATS would take as external: refused, no membership made.
  v := public.academy_access_grant(jsonb_build_object('request_id', r8, 'org_id', org, 'email', 'client-access-test@client-test.invalid', 'role', 'member'));
  select count(*) into n from public.members where tenant_id = tenant and invited_email = 'client-access-test@client-test.invalid';
  insert into t_results select 'external_refused', not (v->>'ok')::boolean and v->>'outcome' = 'refused' and v->>'detail' like 'Gio ATS would take%' and n = 0;

  -- 8. The last admin keeps the workspace an admin (the test person made the only admin, rolled back with the rest).
  v := public.academy_access_grant(jsonb_build_object('request_id', gen_random_uuid(), 'org_id', org, 'email', em, 'role', 'admin'));
  update public.members set system_role = 'member' where tenant_id = tenant and user_status = 'active' and system_role::text = 'admin' and user_id <> u_new;
  v := public.academy_access_grant(jsonb_build_object('request_id', gen_random_uuid(), 'org_id', org, 'email', em, 'role', 'member'));
  select system_role::text into mate_role from public.members where tenant_id = tenant and user_id = u_new and user_status = 'active';
  insert into t_results select 'last_admin_kept', v->>'outcome' = 'refused' and v->>'detail' like 'Gio ATS keeps at least one admin%' and mate_role = 'admin';
  select mm.user_id into mate from public.members mm where mm.tenant_id = tenant and mm.user_status = 'active' and mm.user_id <> u_new
   and coalesce(mm.user_type::text, '') <> 'external' order by mm.created_at limit 1;

  -- 9. What the sender has to fix.
  refused := false;
  begin perform public.academy_access_grant(jsonb_build_object('org_id', org, 'email', em, 'role', 'member'));
  exception when sqlstate 'GAC09' then refused := true; end;
  insert into t_results select 'no_request_id_refused', refused;
  refused := false;
  begin perform public.academy_access_grant(jsonb_build_object('request_id', gen_random_uuid(), 'org_id', org, 'role', 'member'));
  exception when sqlstate 'GAC06' then refused := true; end;
  insert into t_results select 'no_email_refused', refused;
  refused := false;
  begin perform public.academy_access_grant(jsonb_build_object('request_id', gen_random_uuid(), 'org_id', org, 'email', em, 'role', 'owner'));
  exception when sqlstate 'GAC10' then refused := true; end;
  insert into t_results select 'bad_role_refused', refused;
  refused := false;
  begin perform public.academy_access_grant(jsonb_build_object('request_id', gen_random_uuid(), 'org_id', gen_random_uuid(), 'email', em, 'role', 'member'));
  exception when sqlstate 'GAC11' then refused := true; end;
  insert into t_results select 'unknown_workspace_refused', refused;

  -- 10. Never from a browser.
  refused := false;
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', mate, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.academy_access_grant(jsonb_build_object('request_id', gen_random_uuid(), 'org_id', org, 'email', em, 'role', 'member'));
  exception when insufficient_privilege then refused := true;
  end;
  execute 'reset role';
  insert into t_results select 'browser_refused', refused;

  select string_agg(format('%s %s', case when ok then 'PASS' else 'FAIL' end, check_name), E'\n' order by check_name) into r from t_results;
  select count(*) into n from t_results where not ok;
  raise exception 'RESULTS (% checks, % failed)%', (select count(*) from t_results), n, E'\n' || r;
end $t$;

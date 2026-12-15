-- Who is in Gio Academy: a person with nothing on the personal side is sent as an empty profile,
-- and Academy's member.joined (someone invited by hand accepted) sends the member's profile by
-- itself. Ends by raising its result: nothing is kept.
do $t$
declare
  tenant uuid := '5ba7b145-f251-4b18-8900-724cb06028ab';
  mate uuid; mate_email text; before_count int;
  v jsonb; ap record; r text := ''; refused boolean;
begin
  select m.user_id, lower(p.email) into mate, mate_email from public.members m join public.profiles p on p.user_id = m.user_id
   where m.tenant_id = tenant and m.user_status = 'active' and coalesce(m.user_type::text, '') <> 'external' and p.email like '%@%'
   order by m.created_at limit 1;
  select coalesce(sent_count, 0) into before_count from public.academy_profiles where tenant_id = tenant and user_id = mate;
  before_count := coalesce(before_count, 0);

  create temp table t_results (check_name text, ok boolean);

  -- member.joined with the mate's email, however it is written: their profile goes, sent by Gio.
  v := public.academy_member_joined(jsonb_build_object('email', ' ' || upper(mate_email) || ' ', 'employee_code', 'VA-TEST', 'full_name', 'Someone', 'joined_at', now()));
  select * into ap from public.academy_profiles where tenant_id = tenant and user_id = mate;
  insert into t_results select 'joined_queues_profile', (v->>'found')::boolean and jsonb_array_length(v->'profiles') = 1
    and (v->'profiles'->0->>'queued')::boolean and ap.sent_by is null and ap.sent_count = before_count + 1
    and ap.answer is null
    and exists (select 1 from public.integration_outbox o where o.idempotency_key = ap.last_key and o.target = 'gio_academy'
                 and o.event = 'person.profile' and o.delivered_at is null and o.payload->>'email' = mate_email);

  -- An email nobody in any workspace has: nothing goes.
  v := public.academy_member_joined(jsonb_build_object('email', 'nobody.here@virgilio.tech'));
  insert into t_results select 'unknown_email_nothing', not (v->>'found')::boolean and jsonb_array_length(v->'profiles') = 0;

  -- No email at all: refused, for the sender to fix.
  begin
    v := public.academy_member_joined('{"employee_code": "VA-1"}'::jsonb);
    insert into t_results select 'no_email_refused', false;
  exception when sqlstate 'GAC06' then
    insert into t_results select 'no_email_refused', true;
  end;

  -- The browser can't call it.
  perform set_config('request.jwt.claims', json_build_object('sub', mate, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    v := public.academy_member_joined(jsonb_build_object('email', mate_email));
    refused := false;
  exception when insufficient_privilege or sqlstate '42501' then
    refused := true;
  end;
  execute 'reset role';
  insert into t_results select 'browser_refused', refused;

  select string_agg(check_name || '=' || ok, ' | ' order by check_name) into r from t_results;
  raise exception 'RESULTS % checks, % failed: %', (select count(*) from t_results), (select count(*) from t_results where not ok), r;
end $t$;

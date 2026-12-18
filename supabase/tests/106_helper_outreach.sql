-- Gio Helper outreach: the sender reads their own rows and nobody else's, a signed-in person
-- can neither insert nor update one (the server does, as service role), the action and result
-- lists hold, an empty text is refused, helper_outreach_today counts today's sends of one kind,
-- and helper_opens_last_hour sums the opens of the hour's conversations.
-- Runs in Virgilio's tenant and ends by raising its result: nothing is kept.
do $t$
declare
  tenant uuid := '5ba7b145-f251-4b18-8900-724cb06028ab';
  owner uuid; mate uuid; row1 uuid; row2 uuid; run1 uuid; n int; okay boolean;
  r_sees boolean; r_insert boolean; r_update boolean; r_today boolean; r_hour boolean;
begin
  create temp table t_results (check_name text, ok boolean);
  select user_id into owner from public.members where tenant_id = tenant and user_status = 'active' and user_id is not null order by created_at limit 1;
  select user_id into mate from public.members where tenant_id = tenant and user_status = 'active' and user_id is not null and user_id <> owner order by created_at limit 1;

  -- 1. The server writes a conversation with 3 opens and two sends for the owner, one for the mate.
  insert into public.helper_runs (tenant_id, user_id, goal, usage) values (tenant, owner, 'TEST browse', '{"opens": 3}') returning id into run1;
  insert into public.helper_outreach (tenant_id, user_id, run_id, action, person_name, linkedin_url, text)
    values (tenant, owner, run1, 'connect', 'TEST Diego Luna', 'https://www.linkedin.com/in/test-diego/', 'TEST Hi Diego') returning id into row1;
  insert into public.helper_outreach (tenant_id, user_id, run_id, action, person_name, linkedin_url, text, result)
    values (tenant, owner, run1, 'message', 'TEST Diego Luna', 'https://www.linkedin.com/in/test-diego/', 'TEST a message', 'failed');
  insert into public.helper_outreach (tenant_id, user_id, action, text) values (tenant, mate, 'connect', 'TEST from the mate') returning id into row2;
  insert into t_results select 'rows_made', row1 is not null and row2 is not null;

  -- 2. The lists hold; an empty text is refused.
  begin
    insert into public.helper_outreach (tenant_id, user_id, action, text) values (tenant, owner, 'inmail', 'x'); okay := false;
  exception when check_violation then okay := true; end;
  insert into t_results select 'action_list_holds', okay;
  begin
    update public.helper_outreach set result = 'maybe' where id = row1; okay := false;
  exception when check_violation then okay := true; end;
  insert into t_results select 'result_list_holds', okay;
  begin
    insert into public.helper_outreach (tenant_id, user_id, action, text) values (tenant, owner, 'connect', ''); okay := false;
  exception when check_violation then okay := true; end;
  insert into t_results select 'empty_text_refused', okay;

  -- 3. Today's count: one connect sent by the owner (the failed message does not count), none for messages.
  insert into t_results select 'today_counts_sent_only', public.helper_outreach_today(owner, 'connect') >= 1 and public.helper_outreach_today(owner, 'message') = (select count(*) from public.helper_outreach where user_id = owner and action = 'message' and result = 'sent' and sent_at >= date_trunc('day', now() at time zone 'America/Mexico_City') at time zone 'America/Mexico_City');
  -- 4. The hour's opens include this conversation's 3.
  insert into t_results select 'hour_opens_counted', public.helper_opens_last_hour(owner) >= 3;

  -- 5. As the owner: sees their own row, not the mate's; cannot insert or update; cannot call the counters.
  perform set_config('request.jwt.claims', json_build_object('sub', owner, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.helper_outreach where id in (row1, row2);
  r_sees := n = 1;
  begin
    insert into public.helper_outreach (tenant_id, user_id, action, text) values (tenant, owner, 'connect', 'TEST from the browser'); r_insert := false;
  exception when others then r_insert := sqlstate = '42501'; end;
  update public.helper_outreach set text = 'TEST changed' where id = row1;
  get diagnostics n = row_count;
  r_update := n = 0;
  begin
    perform public.helper_outreach_today(owner, 'connect'); r_today := false;
  exception when others then r_today := sqlstate = '42501'; end;
  begin
    perform public.helper_opens_last_hour(owner); r_hour := false;
  exception when others then r_hour := sqlstate = '42501'; end;
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
  insert into t_results select 'owner_sees_only_own', r_sees;
  insert into t_results select 'browser_cannot_insert', r_insert;
  insert into t_results select 'browser_cannot_update', r_update;
  insert into t_results select 'today_not_callable_from_browser', r_today;
  insert into t_results select 'hour_not_callable_from_browser', r_hour;

  raise exception 'RESULTS %', (select string_agg(check_name || '=' || ok, ' | ' order by check_name) from t_results);
end $t$;

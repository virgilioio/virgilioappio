-- Gio Helper runs: the owner reads their own run and nobody else's, a signed-in person
-- can neither insert nor update one (the server does, as service role), updated_at
-- follows a change, the status list holds, and helper_runs_today counts today's runs.
-- Runs in Virgilio's tenant and ends by raising its result: nothing is kept.
do $t$
declare
  tenant uuid := '5ba7b145-f251-4b18-8900-724cb06028ab';
  owner uuid; mate uuid; run1 uuid; run2 uuid; n int; t1 timestamptz; t2 timestamptz; okay boolean;
  r_sees boolean; r_insert boolean; r_update boolean; r_today boolean;
begin
  create temp table t_results (check_name text, ok boolean);
  select user_id into owner from public.members where tenant_id = tenant and user_status = 'active' and user_id is not null order by created_at limit 1;
  select user_id into mate from public.members where tenant_id = tenant and user_status = 'active' and user_id is not null and user_id <> owner order by created_at limit 1;

  -- 1. The server writes two runs.
  -- (updated_at starts an hour back: now() is fixed for the whole transaction, so the trigger's new value can be seen to move.)
  insert into public.helper_runs (tenant_id, user_id, goal, context, updated_at) values (tenant, owner, 'TEST add them to the right job', '{"linkedin_url":"https://www.linkedin.com/in/test/"}', now() - interval '1 hour') returning id, updated_at into run1, t1;
  insert into public.helper_runs (tenant_id, user_id, goal) values (tenant, mate, 'TEST a mate''s run') returning id into run2;
  insert into t_results select 'rows_made', run1 is not null and run2 is not null;

  -- 2. A bad status is refused; an empty goal is refused.
  begin
    update public.helper_runs set status = 'paused' where id = run1; okay := false;
  exception when check_violation then okay := true; end;
  insert into t_results select 'status_list_holds', okay;
  begin
    insert into public.helper_runs (tenant_id, user_id, goal) values (tenant, owner, ''); okay := false;
  exception when check_violation then okay := true; end;
  insert into t_results select 'empty_goal_refused', okay;

  -- 3. updated_at follows a change.
  update public.helper_runs set status = 'done', report = 'Done.' where id = run1;
  select updated_at into t2 from public.helper_runs where id = run1;
  insert into t_results select 'updated_at_moves', t2 > t1;

  -- 4. Today's count for the owner (at least this run).
  insert into t_results select 'today_counts', public.helper_runs_today(owner) >= 1;

  -- 5. As the owner: sees their own run, not the mate's; cannot insert or update.
  -- (The checks are kept in variables: the temp table can't be written as the authenticated role.)
  perform set_config('request.jwt.claims', json_build_object('sub', owner, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.helper_runs where id in (run1, run2);
  r_sees := n = 1;
  begin
    insert into public.helper_runs (tenant_id, user_id, goal) values (tenant, owner, 'TEST from the browser'); r_insert := false;
  exception when others then r_insert := sqlstate = '42501'; end;
  update public.helper_runs set goal = 'TEST changed' where id = run1;
  get diagnostics n = row_count;
  r_update := n = 0;
  begin
    perform public.helper_runs_today(owner); r_today := false;
  exception when others then r_today := sqlstate = '42501'; end;
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
  insert into t_results select 'owner_sees_only_own', r_sees;
  insert into t_results select 'browser_cannot_insert', r_insert;
  insert into t_results select 'browser_cannot_update', r_update;
  insert into t_results select 'today_not_callable_from_browser', r_today;

  raise exception 'RESULTS %', (select string_agg(check_name || '=' || ok, ' | ' order by check_name) from t_results);
end $t$;

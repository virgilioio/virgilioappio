-- Gio Helper conversations and sourcing projects: the server marks a conversation removed and
-- clears it again; it links a conversation to a project once (a second link writes over the
-- first); the kinds hold; two conversations share one project; a project removed on the Find
-- page leaves its links behind without an error; the owner reads their own links and their
-- conversation through them; someone else reads none; nobody writes from a browser.
-- Runs in Virgilio's tenant and ends by raising its result: nothing is kept.
do $t$
declare
  tenant uuid := '5ba7b145-f251-4b18-8900-724cb06028ab';
  owner uuid; other uuid; run1 uuid; run2 uuid; proj uuid := gen_random_uuid();
  n int; okay boolean; r_insert boolean; r_update boolean; gone timestamptz;
begin
  create temp table t_results (check_name text, ok boolean);
  select user_id into owner from public.members where tenant_id = tenant and user_status = 'active' and user_id is not null order by created_at limit 1;
  select user_id into other from public.members where tenant_id = tenant and user_status = 'active' and user_id is not null and user_id <> owner order by created_at limit 1;
  insert into public.helper_runs (tenant_id, user_id, goal, status) values (tenant, owner, 'TEST find SDRs', 'done') returning id into run1;
  insert into public.helper_runs (tenant_id, user_id, goal, status) values (tenant, owner, 'TEST more SDRs', 'done') returning id into run2;

  -- 1. Removed and back again; nothing else changes.
  update public.helper_runs set removed_at = now() where id = run1;
  select removed_at into gone from public.helper_runs where id = run1;
  insert into t_results select 'removed_marked', gone is not null;
  update public.helper_runs set removed_at = null where id = run1;
  insert into t_results select 'undo_clears', (select removed_at is null and goal = 'TEST find SDRs' from public.helper_runs where id = run1);

  -- 2. Linked once per conversation and project; the server writes over a second link.
  insert into public.helper_run_projects (run_id, project_id, tenant_id, user_id, how) values (run1, proj, tenant, owner, 'made');
  begin
    insert into public.helper_run_projects (run_id, project_id, tenant_id, user_id, how) values (run1, proj, tenant, owner, 'continued'); okay := false;
  exception when unique_violation then okay := true; end;
  insert into t_results select 'one_link_per_pair', okay;
  insert into public.helper_run_projects (run_id, project_id, tenant_id, user_id, how) values (run1, proj, tenant, owner, 'continued')
    on conflict (run_id, project_id) do update set last_at = now();
  insert into t_results select 'first_how_kept', (select how from public.helper_run_projects where run_id = run1 and project_id = proj) = 'made';
  begin
    insert into public.helper_run_projects (run_id, project_id, tenant_id, user_id, how) values (run2, proj, tenant, owner, 'copied'); okay := false;
  exception when check_violation then okay := true; end;
  insert into t_results select 'how_list_holds', okay;

  -- 3. Many conversations, one project; the project need not exist (removed on the Find page).
  insert into public.helper_run_projects (run_id, project_id, tenant_id, user_id, how) values (run2, proj, tenant, owner, 'continued');
  insert into t_results select 'two_conversations_one_project', (select count(*) from public.helper_run_projects where project_id = proj) = 2;
  insert into t_results select 'project_not_required', not exists (select 1 from public.sourcing_projects where id = proj);

  -- 4. As the owner: their links and the conversation through them; nothing written.
  perform set_config('request.jwt.claims', json_build_object('sub', owner, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.helper_run_projects l join public.helper_runs r on r.id = l.run_id where l.project_id = proj and r.removed_at is null;
  okay := n = 2;
  begin
    insert into public.helper_run_projects (run_id, project_id, tenant_id, user_id, how) values (run1, gen_random_uuid(), tenant, owner, 'made'); r_insert := false;
  exception when others then r_insert := sqlstate = '42501'; end;
  begin
    update public.helper_runs set removed_at = now() where id = run2;
    get diagnostics n = row_count; r_update := n = 0;
  exception when others then r_update := sqlstate = '42501'; end;
  execute 'reset role';
  insert into t_results select 'owner_reads_own', okay;
  insert into t_results select 'browser_cannot_link', r_insert;
  insert into t_results select 'browser_cannot_remove', r_update and (select removed_at is null from public.helper_runs where id = run2);

  -- 5. Someone else: none of it.
  perform set_config('request.jwt.claims', json_build_object('sub', other, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.helper_run_projects where project_id = proj;
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
  insert into t_results select 'others_read_none', n = 0;

  raise exception 'RESULTS %', (select string_agg(check_name || '=' || ok, ' | ' order by check_name) from t_results);
end $t$;

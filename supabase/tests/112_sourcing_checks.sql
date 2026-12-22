-- Sourcing checks: the server records a check; the person who ran it reads it; a job's check is
-- read by whoever can open the job, a talent-pool check only by its owner and admins; a member
-- who isn't an admin doesn't read someone else's pool check; a verdict outside passed, failed and
-- unsure and a Save anyway without who and when are refused; a direct write is refused; an
-- outsider and the anonymous caller read nothing.
-- Runs in Virgilio's tenant and ends by raising its result: nothing is kept.
do $t$
declare
  tenant uuid := '5ba7b145-f251-4b18-8900-724cb06028ab';
  actor uuid; member uuid; outsider uuid; job uuid; run uuid := gen_random_uuid();
  job_check uuid; pool_check uuid; okay boolean;
begin
  create temp table t_results (check_name text, ok boolean);
  grant insert, select on t_results to authenticated, anon;
  select m.user_id into actor from public.members m
   where m.tenant_id = tenant and m.user_status = 'active' and m.system_role = 'admin' and m.user_id is not null
   order by m.created_at limit 1;
  select m.user_id into member from public.members m
   where m.tenant_id = tenant and m.user_status = 'active' and m.user_id is not null
     and m.system_role is distinct from 'admin' and m.user_type::text not in ('platform_admin', 'workspace_owner', 'external')
   order by m.created_at limit 1;
  outsider := gen_random_uuid();
  select j.id into job from public.jobs j where j.tenant_id = tenant and j.status = 'open' order by j.created_at desc limit 1;

  -- 1. The server writes (this block runs with the table owner's rights, as the Edge Functions do).
  insert into public.sourcing_checks (tenant_id, run_id, user_id, job_id, person_key, name, verdict, checks, facts)
  values (tenant, run, actor, job, 'li:https://www.linkedin.com/in/test-sdr', 'Test SDR', 'failed',
          '[{"id":"c1","body":"At least 12 months at their current company","level":"must","verdict":"not_met","evidence":"8 months at Keka; needs 12"}]',
          '{"current_title":"SDR","current_company":"Keka","months_at_company":8,"dated":true}')
  returning id into job_check;
  insert into public.sourcing_checks (tenant_id, run_id, user_id, person_key, name, verdict)
  values (tenant, run, actor, 'li:https://www.linkedin.com/in/test-pool', 'Test Pool', 'passed')
  returning id into pool_check;
  insert into t_results select 'server_writes', job_check is not null and pool_check is not null;

  begin
    insert into public.sourcing_checks (tenant_id, run_id, user_id, person_key, verdict) values (tenant, run, actor, 'li:x/y', 'maybe'); okay := false;
  exception when others then okay := sqlstate = '23514'; end;
  insert into t_results select 'bad_verdict_refused', okay;
  begin
    update public.sourcing_checks set override = true where id = job_check; okay := false;
  exception when others then okay := sqlstate = '23514'; end;
  insert into t_results select 'override_needs_who_and_when', okay;
  update public.sourcing_checks set override = true, overridden_by = actor, overridden_at = now() where id = job_check;
  insert into t_results select 'override_stamped', (select override from public.sourcing_checks where id = job_check);

  -- 2. The person who ran them reads both; a direct write is refused.
  perform set_config('request.jwt.claims', json_build_object('sub', actor, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into t_results select 'owner_reads_both', (select count(*) from public.sourcing_checks where id in (job_check, pool_check)) = 2;
  begin
    insert into public.sourcing_checks (tenant_id, run_id, user_id, person_key, verdict) values (tenant, run, actor, 'li:direct', 'passed'); okay := false;
  exception when others then okay := sqlstate = '42501'; end;
  insert into t_results select 'direct_insert_refused', okay;
  begin
    update public.sourcing_checks set verdict = 'passed' where id = job_check; okay := false;
  exception when others then okay := sqlstate = '42501'; end;
  insert into t_results select 'direct_update_refused', okay;
  execute 'reset role';

  -- 3. A member who isn't an admin: never someone else's pool check; the job's only if they can open it.
  if member is not null then
    perform set_config('request.jwt.claims', json_build_object('sub', member, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    insert into t_results select 'member_no_pool_check', not exists (select 1 from public.sourcing_checks where id = pool_check);
    insert into t_results select 'member_job_check_follows_job',
      exists (select 1 from public.sourcing_checks where id = job_check) = public.sourcing_criteria_can_read(tenant, job);
    execute 'reset role';
  end if;

  -- 4. An outsider and the anonymous caller.
  perform set_config('request.jwt.claims', json_build_object('sub', outsider, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into t_results select 'outsider_sees_none', (select count(*) from public.sourcing_checks) = 0;
  execute 'reset role';
  execute 'set local role anon';
  begin
    perform 1 from public.sourcing_checks limit 1; okay := false;
  exception when others then okay := sqlstate = '42501'; end;
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
  insert into t_results select 'anon_refused', okay;

  raise exception 'RESULTS %', (select string_agg(check_name || '=' || ok, ' | ' order by check_name) from t_results);
end $t$;

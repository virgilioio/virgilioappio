-- Sourcing criteria: the seeded standing criterion is there; an admin reads it, adds to the
-- playbook and to a job (job ones listed after the playbook); a member who isn't an admin can't
-- change the playbook; bad words and levels refused; a standing criterion set aside for one job
-- stops applying there only and comes back; a job's own can't be set aside; remove hides it and
-- Undo brings it back; an outsider, the anonymous caller and a direct write are refused.
-- Runs in Virgilio's tenant and ends by raising its result: nothing is kept.
do $t$
declare
  tenant uuid := '5ba7b145-f251-4b18-8900-724cb06028ab';
  actor uuid; member uuid; outsider uuid; job uuid; pb uuid; jc uuid; seed uuid;
  okay boolean; n int;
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
  select c.id into seed from public.sourcing_criteria c where c.tenant_id = tenant and c.job_id is null and c.origin = 'seed';
  insert into t_results select 'seed_present', seed is not null;

  perform set_config('request.jwt.claims', json_build_object('sub', actor, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  -- 1. The playbook reads back, with the seed applying.
  insert into t_results select 'admin_reads_seed', exists (select 1 from public.sourcing_criteria_for(null) f where f.id = seed and f.scope = 'playbook' and f.applies and f.can_edit);

  -- 2. Add to the playbook and to the job: the job's own come after the playbook.
  pb := public.sourcing_criterion_save(null, null, 'Has sold HR or payroll software before', 'prefer');
  jc := public.sourcing_criterion_save(null, job, 'Currently an SDR or BDR doing outbound prospecting; AEs and managers don''t count', 'must');
  insert into t_results select 'job_after_playbook',
    (select string_agg(f.scope, ',') from public.sourcing_criteria_for(job) f) = 'playbook,playbook,job';
  insert into t_results select 'job_one_not_in_playbook', not exists (select 1 from public.sourcing_criteria_for(null) f where f.id = jc);
  insert into t_results select 'rls_reads', (select count(*) from public.sourcing_criteria c where c.id in (pb, jc, seed)) = 3;

  -- 3. Bad words and levels.
  begin
    perform public.sourcing_criterion_save(null, job, 'ab'); okay := false;
  exception when others then okay := sqlstate = 'GSR02'; end;
  insert into t_results select 'too_short_refused', okay;
  begin
    perform public.sourcing_criterion_save(null, job, 'Speaks English', 'maybe'); okay := false;
  exception when others then okay := sqlstate = 'GSR02'; end;
  insert into t_results select 'bad_level_refused', okay;

  -- 4. Set the seed aside for this job only, then bring it back.
  perform public.sourcing_criterion_skip(job, seed, true);
  insert into t_results select 'skip_applies_off_for_job', (select not f.applies from public.sourcing_criteria_for(job) f where f.id = seed);
  insert into t_results select 'skip_keeps_playbook', (select f.applies from public.sourcing_criteria_for(null) f where f.id = seed);
  perform public.sourcing_criterion_skip(job, seed, false);
  insert into t_results select 'unskip_applies_again', (select f.applies from public.sourcing_criteria_for(job) f where f.id = seed);
  begin
    perform public.sourcing_criterion_skip(job, jc, true); okay := false;
  exception when others then okay := sqlstate = 'GSR02'; end;
  insert into t_results select 'job_own_not_skippable', okay;

  -- 5. Remove and Undo.
  perform public.sourcing_criterion_remove(jc);
  insert into t_results select 'removed_hidden', not exists (select 1 from public.sourcing_criteria_for(job) f where f.id = jc);
  perform public.sourcing_criterion_restore(jc);
  insert into t_results select 'restored_back', exists (select 1 from public.sourcing_criteria_for(job) f where f.id = jc);

  -- 6. A direct write is refused.
  begin
    insert into public.sourcing_criteria (tenant_id, body) values (tenant, 'Direct write'); okay := false;
  exception when others then okay := sqlstate = '42501'; end;
  insert into t_results select 'direct_write_refused', okay;
  execute 'reset role';

  -- 7. A member who isn't an admin can't change the playbook (when the workspace has one).
  if member is not null then
    perform set_config('request.jwt.claims', json_build_object('sub', member, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    begin
      perform public.sourcing_criterion_save(null, null, 'Member wrote this'); okay := false;
    exception when others then okay := sqlstate = 'GSR01'; end;
    insert into t_results select 'member_playbook_refused', okay;
    insert into t_results select 'member_reads_playbook', exists (select 1 from public.sourcing_criteria_for(null) f where f.id = seed and not f.can_edit);
    execute 'reset role';
  end if;

  -- 8. An outsider and the anonymous caller.
  perform set_config('request.jwt.claims', json_build_object('sub', outsider, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    perform * from public.sourcing_criteria_for(job); okay := false;
  exception when others then okay := sqlstate = 'GSR01'; end;
  insert into t_results select 'outsider_refused', okay;
  insert into t_results select 'outsider_sees_no_rows', (select count(*) from public.sourcing_criteria) = 0;
  execute 'reset role';
  execute 'set local role anon';
  begin
    perform * from public.sourcing_criteria_for(null); okay := false;
  exception when others then okay := sqlstate = '42501'; end;
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
  insert into t_results select 'anon_refused', okay;

  raise exception 'RESULTS %', (select string_agg(check_name || '=' || ok, ' | ' order by check_name) from t_results);
end $t$;

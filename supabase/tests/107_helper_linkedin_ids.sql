-- Gio Helper's LinkedIn numbers: the server writes one per workspace, kind and name; a second
-- row for the same name is refused (the server writes over it instead); the kinds hold; a
-- number that isn't digits is refused; and a signed-in person can neither read nor write any.
-- Runs in Virgilio's tenant and ends by raising its result: nothing is kept.
do $t$
declare
  tenant uuid := '5ba7b145-f251-4b18-8900-724cb06028ab';
  owner uuid; row1 uuid; n int; okay boolean;
  r_read boolean; r_insert boolean; r_update boolean;
begin
  create temp table t_results (check_name text, ok boolean);
  select user_id into owner from public.members where tenant_id = tenant and user_status = 'active' and user_id is not null order by created_at limit 1;

  -- 1. The server keeps a place.
  insert into public.helper_linkedin_ids (tenant_id, kind, name, name_key, linkedin_id, learned_by)
    values (tenant, 'geo', 'TEST Ciudad Gio', 'test ciudad gio', '900000001', owner) returning id into row1;
  insert into t_results select 'row_made', row1 is not null;

  -- 2. The same name twice is refused; the server writes over it.
  begin
    insert into public.helper_linkedin_ids (tenant_id, kind, name, name_key, linkedin_id) values (tenant, 'geo', 'TEST Ciudad Gio', 'test ciudad gio', '900000002'); okay := false;
  exception when unique_violation then okay := true; end;
  insert into t_results select 'one_per_name', okay;
  insert into public.helper_linkedin_ids (tenant_id, kind, name, name_key, linkedin_id) values (tenant, 'geo', 'TEST Ciudad Gio', 'test ciudad gio', '900000003')
    on conflict (tenant_id, kind, name_key) do update set linkedin_id = excluded.linkedin_id;
  insert into t_results select 'written_over', (select linkedin_id from public.helper_linkedin_ids where id = row1) = '900000003';

  -- 3. The kinds and the number hold.
  begin
    insert into public.helper_linkedin_ids (tenant_id, kind, name, name_key, linkedin_id) values (tenant, 'skill', 'TEST', 'test', '1'); okay := false;
  exception when check_violation then okay := true; end;
  insert into t_results select 'kind_list_holds', okay;
  begin
    insert into public.helper_linkedin_ids (tenant_id, kind, name, name_key, linkedin_id) values (tenant, 'company', 'TEST Co', 'test co', 'urn:li:1'); okay := false;
  exception when check_violation then okay := true; end;
  insert into t_results select 'number_only_digits', okay;

  -- 4. As a signed-in person: nothing to read, nothing to write.
  perform set_config('request.jwt.claims', json_build_object('sub', owner, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    select count(*) into n from public.helper_linkedin_ids; r_read := false;
  exception when others then r_read := sqlstate = '42501'; end;
  begin
    insert into public.helper_linkedin_ids (tenant_id, kind, name, name_key, linkedin_id) values (tenant, 'geo', 'TEST x', 'test x', '5'); r_insert := false;
  exception when others then r_insert := sqlstate = '42501'; end;
  begin
    update public.helper_linkedin_ids set linkedin_id = '7' where id = row1; r_update := false;
  exception when others then r_update := sqlstate = '42501'; end;
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
  insert into t_results select 'browser_cannot_read', r_read;
  insert into t_results select 'browser_cannot_insert', r_insert;
  insert into t_results select 'browser_cannot_update', r_update;

  raise exception 'RESULTS %', (select string_agg(check_name || '=' || ok, ' | ' order by check_name) from t_results);
end $t$;

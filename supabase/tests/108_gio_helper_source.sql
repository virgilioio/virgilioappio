-- Gio Helper as a source: its candidates keep the LinkedIn extension's rules (provenance,
-- the do-not-add check, the privacy notice) and the people it added before are relabelled.
-- Runs in Virgilio's tenant on made-up people and ends by raising its result: nothing is kept.
do $t$
declare
  tenant uuid := '5ba7b145-f251-4b18-8900-724cb06028ab';
  org uuid; cand uuid; n int;
begin
  create temp table t_results (check_name text, ok boolean);
  select organization_id into org from public.members where tenant_id = tenant and user_status = 'active' and organization_id is not null order by created_at limit 1;

  -- 1. Provenance: Gio Helper's values come from the extension.
  insert into t_results select 'provenance', public.provenance_source_for('gio_helper') = 'extension'
    and public.provenance_source_for('linkedin_extension') = 'extension';

  -- 2. Someone who asked to be removed is never added again by Gio Helper.
  insert into public.privacy_suppressions (tenant_id, kind, value_hash)
    values (tenant, 'email', public.privacy_hash('email', 'test.removed.gio.helper@example.com'));
  insert into public.candidates (candidate_name, email, source, tenant_id, organization_id, status)
    values ('TEST Removed Person', 'test.removed.gio.helper@example.com', 'gio_helper', tenant, org, 'available')
    returning id into cand;
  insert into t_results select 'suppressed_skipped', cand is null;

  -- 3. Someone new from Gio Helper is added and is due their privacy notice.
  insert into public.candidates (candidate_name, email, source, tenant_id, organization_id, status)
    values ('TEST Gio Helper Person', 'test.new.gio.helper@example.com', 'gio_helper', tenant, org, 'available')
    returning id into cand;
  insert into t_results select 'new_added', cand is not null;
  insert into t_results select 'notice_due', exists (
    select 1 from public.candidates_due_for_notice(tenant, 1000) d where d.candidate_id = cand);

  -- 4. Nobody added by Gio Helper still reads as the old extension.
  select count(*) into n from public.candidates where source = 'linkedin_extension' and created_at >= '2026-12-17 00:00:00+00';
  insert into t_results select 'relabelled', n = 0;

  raise exception 'RESULTS %', (select string_agg(check_name || '=' || ok, ' | ' order by check_name) from t_results);
end $t$;

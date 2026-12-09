-- Rolled-back test for the find_contact_details migration (run after it in one
-- transaction). The last statement raises with the results, so nothing is kept.

do $t$
declare
  r text := '';
  cand uuid;
  rec uuid;
  src uuid;
  intv uuid;
  admin_user uuid;
  outsider uuid;
  ext uuid;
  queued int;
begin
  -- A candidate in an open job that has a Recruiter, a Sourcer and an interviewer who isn't an admin.
  select a.candidate_id, r1.user_id, s1.user_id, i1.user_id
    into cand, rec, src, intv
    from job_candidate_associations a
    join jobs j on j.id = a.job_id and j.deleted_at is null and j.status = 'open'
    join job_assignments r1 on r1.job_id = j.id and r1.role = 'recruiter' and r1.deleted_at is null
    left join job_assignments s1 on s1.job_id = j.id and s1.role = 'sourcer' and s1.deleted_at is null
    left join job_assignments i1 on i1.job_id = j.id and i1.role = 'interviewer' and i1.deleted_at is null
     and not exists (select 1 from members m where m.user_id = i1.user_id
                      and (m.system_role::text = 'admin' or m.user_type::text in ('platform_admin', 'workspace_owner')))
   where a.ai_fit_analysis is not null and lower(coalesce(a.status, '')) in ('active', 'new')
   order by (s1.user_id is null), (i1.user_id is null)
   limit 1;

  select m.user_id into admin_user from members m join candidates c on c.tenant_id = m.tenant_id
   where c.id = cand and m.user_status = 'active' and m.system_role = 'admin' and m.user_type <> 'platform_admin' limit 1;

  -- An active non-admin member with no Recruiter or Sourcer seat on any of the candidate's jobs.
  select m.user_id into outsider from members m join candidates c on c.tenant_id = m.tenant_id
   where c.id = cand and m.user_status = 'active' and coalesce(m.system_role::text, '') <> 'admin'
     and m.user_type::text not in ('platform_admin', 'workspace_owner', 'external')
     and not exists (select 1 from job_assignments ja join job_candidate_associations a on a.job_id = ja.job_id
                      where a.candidate_id = cand and ja.user_id = m.user_id and ja.deleted_at is null
                        and ja.role in ('recruiter', 'sourcer'))
   limit 1;

  select m.user_id into ext from members m join candidates c on c.tenant_id = m.tenant_id
   where c.id = cand and m.user_type::text = 'external' limit 1;

  update fit_analysis_queue set status = 'done'
   where association_id in (select id from job_candidate_associations where candidate_id = cand);
  queued := public.contact_details_rescore(array[cand]);

  r := 'recruiter=' || public.contact_lookup_allowed(rec, cand)                                   -- true
    || ' sourcer=' || coalesce(public.contact_lookup_allowed(src, cand)::text, 'n/a')             -- true
    || ' interviewer=' || coalesce(public.contact_lookup_allowed(intv, cand)::text, 'n/a')        -- false
    || ' admin=' || coalesce(public.contact_lookup_allowed(admin_user, cand)::text, 'n/a')        -- true
    || ' outsider=' || coalesce(public.contact_lookup_allowed(outsider, cand)::text, 'n/a')       -- false
    || ' external=' || coalesce(public.contact_lookup_allowed(ext, cand)::text, 'n/a')            -- false
    || ' nobody=' || coalesce(public.contact_lookup_allowed(null, cand)::text, 'null')            -- false
    || ' signed_out=' || coalesce(public.can_find_contact_details(cand)::text, 'null')            -- false (no auth.uid())
    || ' queued=' || queued                                                                       -- >= 1
    || ' priority=' || (select string_agg(distinct q.priority::text, ',') from fit_analysis_queue q
                         join job_candidate_associations a on a.id = q.association_id
                        where a.candidate_id = cand and q.status = 'pending')                    -- 1
    || ' authenticated_rescore=' || has_function_privilege('authenticated', 'public.contact_details_rescore(uuid[])', 'execute')  -- false
    || ' authenticated_allowed=' || has_function_privilege('authenticated', 'public.contact_lookup_allowed(uuid, uuid)', 'execute') -- false
    || ' authenticated_can=' || has_function_privilege('authenticated', 'public.can_find_contact_details(uuid)', 'execute');        -- true
  perform set_config('request.jwt.claims', json_build_object('sub', rec, 'role', 'authenticated')::text, true);
  r := r || ' signed_in_recruiter=' || public.can_find_contact_details(cand);                     -- true
  raise exception 'RESULT %', r;
end $t$;

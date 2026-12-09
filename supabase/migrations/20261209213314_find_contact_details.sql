-- Find contact details (2026-12-09).
--
-- Looking a candidate up by their LinkedIn link spends the workspace's paid
-- enrichment credits, so only admins and the Recruiter or Sourcer of a job the
-- candidate is in may do it (Allan, 2026-12-09). External users never can:
-- they are never admins (GEX01) and never hold those seats (GEX03).
--
-- What a lookup finds (title, work history, location) is what Gio Fit reads,
-- so the candidate's scored applications on open jobs are re-scored.

create or replace function public.contact_lookup_allowed(_user uuid, _candidate uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select _user is not null and exists (
    select 1 from public.candidates c
    where c.id = _candidate
      and (
        exists (
          select 1 from public.members m
          where m.user_id = _user
            and m.user_status = 'active'
            and (m.user_type = 'platform_admin'
                 or (m.tenant_id = c.tenant_id
                     and (m.user_type = 'workspace_owner' or m.system_role = 'admin'))))
        or exists (
          select 1
          from public.job_candidate_associations a
          join public.jobs j on j.id = a.job_id and j.deleted_at is null
          join public.job_assignments ja
            on ja.job_id = j.id and ja.user_id = _user and ja.deleted_at is null
           and ja.role in ('recruiter', 'sourcer')
          join public.members m
            on m.user_id = _user and m.tenant_id = j.tenant_id and m.user_status = 'active'
           and coalesce(m.user_type::text, '') <> 'external'
          where a.candidate_id = c.id)
      ));
$$;

revoke all on function public.contact_lookup_allowed(uuid, uuid) from public, anon, authenticated;
grant execute on function public.contact_lookup_allowed(uuid, uuid) to service_role;

-- For screens: may the signed-in person find this candidate's contact details?
create or replace function public.can_find_contact_details(_candidate uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select public.contact_lookup_allowed(auth.uid(), _candidate);
$$;

revoke all on function public.can_find_contact_details(uuid) from public, anon;
grant execute on function public.can_find_contact_details(uuid) to authenticated, service_role;

-- After a lookup saved something: re-score the candidate's scored, active
-- applications on open jobs that score (job_settings.auto_score), as a
-- scorecard does. A score already due goes ahead as it is.
create or replace function public.contact_details_rescore(_candidates uuid[])
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  queued int := 0;
begin
  if coalesce(array_length(_candidates, 1), 0) = 0 then
    return 0;
  end if;
  insert into fit_analysis_queue (association_id, reason, priority, status, attempts, next_attempt_at, last_error)
  select a.id, 'rescore', 1, 'pending', 0, now(), null
    from job_candidate_associations a
    join jobs j on j.id = a.job_id and j.deleted_at is null and j.status = 'open'
   where a.candidate_id = any (_candidates)
     and a.ai_fit_analysis is not null
     and lower(coalesce(a.status, '')) not in ('rejected', 'withdrawn')
     and coalesce((select s.auto_score from job_settings s where s.job_id = j.id), true)
  on conflict (association_id) do update
     set status = 'pending', reason = 'rescore', priority = least(fit_analysis_queue.priority, 1),
         attempts = 0, next_attempt_at = now(), last_error = null, updated_at = now()
   where fit_analysis_queue.status in ('done', 'failed')
      or (fit_analysis_queue.status = 'pending' and fit_analysis_queue.priority = 2);
  get diagnostics queued = row_count;
  if queued > 0 then
    perform fit_queue_wake();
  end if;
  return queued;
end;
$$;

revoke all on function public.contact_details_rescore(uuid[]) from public, anon, authenticated;
grant execute on function public.contact_details_rescore(uuid[]) to service_role;

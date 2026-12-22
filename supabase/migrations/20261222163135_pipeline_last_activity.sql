-- Latest activity for the job pipeline's Sort menu (Allan, 2026-12-22).
-- One row per candidate in the job: when their newest entry in this job's Activity feed
-- happened. Read only, the same entries the in-job feed shows (get_candidate_activities):
-- activities tagged with the job, plus emails whose email record belongs to the job;
-- offer, approval and agreement entries count only for people who may see the job's offers.

create or replace function public.pipeline_last_activity(p_job_id uuid)
returns table (candidate_id uuid, last_activity_at timestamptz)
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  v_offers boolean;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_job_id is null or not public.can_access_job_pipeline(p_job_id) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  v_offers := coalesce(public.can_view_job_offers(p_job_id), false);

  return query
  with in_job as (
    select jca.candidate_id
    from public.job_candidate_associations jca
    where jca.job_id = p_job_id
  ),
  tagged as (
    select
      case
        when a.entity_type = 'candidate' then a.entity_id
        when a.metadata->>'candidate_id' ~ '^[0-9a-f-]{36}$' then (a.metadata->>'candidate_id')::uuid
      end as cid,
      a.created_at,
      a.activity_type::text as kind,
      a.metadata
    from public.activities a
    where a.metadata @> jsonb_build_object('job_id', p_job_id::text)
    union all
    select e.candidate_id, a.created_at, a.activity_type::text, a.metadata
    from public.email_logs e
    join lateral (
      select x.created_at, x.activity_type, x.metadata
      from public.activities x
      where x.metadata @> jsonb_build_object('email_log_id', e.id::text)
        and x.entity_type = 'candidate'
        and x.entity_id = e.candidate_id
        and x.activity_type::text in ('candidate_email_sent', 'candidate_email_received', 'candidate_email_automated')
    ) a on true
    where e.job_id = p_job_id
      and e.candidate_id is not null
  )
  select t.cid, max(t.created_at)
  from tagged t
  join in_job j on j.candidate_id = t.cid
  where v_offers
     or not (
       coalesce(t.metadata->>'source', '') = 'offer_trail'
       or t.kind ~ '^(offer_|approval_|agreement_)'
       or (coalesce(t.metadata->>'source', '') = 'slack' and coalesce(t.metadata->>'slack_event', '') like 'offer.%')
     )
  group by t.cid;
end;
$function$;

revoke all on function public.pipeline_last_activity(uuid) from public, anon;
grant execute on function public.pipeline_last_activity(uuid) to authenticated;

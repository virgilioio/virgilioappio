-- Latest activity for the pipeline's Sort menu: the newest entry in this job's feed per
-- candidate, offer entries only for the offer team, other jobs never counted, nobody
-- signed out. Runs on made-up activity rows and ends by raising its result: nothing is kept.
do $t$
declare
  job uuid; other_job uuid; cand uuid; viewer uuid; adm uuid; org uuid;
  t_stage timestamptz := now() + interval '1 day';
  t_offer timestamptz := now() + interval '2 days';
  t_other timestamptz := now() + interval '3 days';
  got timestamptz;
  r text := '';
begin
  -- A job seat with no offer access (an interviewer or sourcer who isn't an admin), on a job with candidates.
  select ja.job_id, ja.user_id into job, viewer
  from public.job_assignments ja
  join public.members m on m.user_id = ja.user_id and m.user_status = 'active' and m.system_role = 'member'
  where ja.deleted_at is null and ja.role::text in ('interviewer', 'sourcer')
    and exists (select 1 from public.job_candidate_associations x where x.job_id = ja.job_id)
  order by ja.created_at limit 1;
  select jca.candidate_id into cand from public.job_candidate_associations jca where jca.job_id = job order by jca.created_at limit 1;
  select j.organization_id into org from public.jobs j where j.id = job;
  select jca.job_id into other_job from public.job_candidate_associations jca where jca.candidate_id = cand and jca.job_id <> job limit 1;
  if other_job is null then select j.id into other_job from public.jobs j where j.id <> job limit 1; end if;
  select ja.user_id into adm from public.job_assignments ja
  join public.members m on m.user_id = ja.user_id and m.user_status = 'active' and m.system_role::text in ('admin', 'owner')
  where ja.job_id = job and ja.deleted_at is null limit 1;
  if adm is null then
    select m.user_id into adm from public.members m join public.jobs j on j.id = job
    where m.tenant_id = j.tenant_id and m.user_status = 'active' and m.system_role::text in ('admin', 'owner') limit 1;
  end if;

  insert into public.activities (user_id, organization_id, activity_type, title, metadata, entity_type, entity_id, created_at)
  values
    (adm, org, 'candidate_stage_changed', 'TEST stage', jsonb_build_object('job_id', job::text), 'candidate', cand, t_stage),
    (adm, org, 'offer_created', 'TEST offer', jsonb_build_object('job_id', job::text, 'candidate_id', cand::text), 'candidate', cand, t_offer),
    (adm, org, 'candidate_note_added', 'TEST other job', jsonb_build_object('job_id', other_job::text, 'candidate_id', cand::text), 'candidate_comment', gen_random_uuid(), t_other);

  -- The offer team sees the offer as the latest; another job's note never counts.
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', adm::text, true);
  select l.last_activity_at into got from public.pipeline_last_activity(job) l where l.candidate_id = cand;
  r := r || 'admin_offer=' || (got = t_offer)::text;                                                        -- true

  -- Someone on the job without offer access: the stage change is the latest.
  perform set_config('request.jwt.claims', json_build_object('sub', viewer, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', viewer::text, true);
  r := r || ' viewer_no_offers=' || (not public.can_view_job_offers(job))::text;                         -- true
  select l.last_activity_at into got from public.pipeline_last_activity(job) l where l.candidate_id = cand;
  r := r || ' viewer_stage=' || (got = t_stage)::text;                                                     -- true

  -- Nobody signed in.
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  begin
    perform public.pipeline_last_activity(job);
    r := r || ' signed_out=ok';
  exception when others then r := r || ' signed_out=' || sqlstate; end;                                   -- 42501

  raise exception 'RESULTS %', r;
end $t$;

-- Rolled-back test for offer_approval_recall (run after the migration in one
-- transaction). Takes the newest pending approval request with someone else's
-- step still waiting, withdraws it as whoever sent it, and checks every
-- undecided step went with it. Ends by raising its result: nothing is kept.
do $t$
declare
  q public.offer_approval_requests;
  outsider uuid;
  a jsonb;
  code text;
  r text := '';
begin
  -- The leftover from before: no recalled request still has a waiting step.
  r := 'leftover_pending=' || (select count(*) from public.offer_approval_request_steps s
         join public.offer_approval_requests x on x.id = s.request_id
        where x.status = 'recalled' and s.status = 'pending')::text;                         -- 0

  select * into q from public.offer_approval_requests x
   where x.status = 'pending'
     and exists (select 1 from public.offer_approval_request_steps s
                  where s.request_id = x.id and s.status = 'pending' and s.approver_user_id <> x.requested_by)
   order by x.created_at desc limit 1;
  if q.id is null then
    raise exception 'RESULT % no_pending_request', r;
  end if;

  -- Someone active in the workspace who neither sent it nor is on the job's offer team.
  select m.user_id into outsider from public.members m join public.jobs j on j.tenant_id = m.tenant_id
   where j.id = q.job_id and m.user_status = 'active' and m.system_role = 'member' and m.user_type = 'member'
     and m.user_id <> q.requested_by
     and not exists (select 1 from public.job_assignments ja where ja.job_id = j.id and ja.user_id = m.user_id
                      and ja.deleted_at is null and ja.role in ('recruiter', 'hiring_manager'))
   order by m.created_at limit 1;

  perform set_config('request.jwt.claims', json_build_object('sub', outsider, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', outsider::text, true);
  begin
    perform public.offer_approval_recall(q.id);
    code := 'none';
  exception when others then
    code := sqlstate;
  end;
  r := r || ' outsider=' || code;                                                            -- GOA01

  perform set_config('request.jwt.claims', json_build_object('sub', q.requested_by, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', q.requested_by::text, true);
  a := public.offer_approval_recall(q.id);
  r := r || ' recalled=' || (a->>'steps_recalled')
    || ' request=' || (select status from public.offer_approval_requests where id = q.id)      -- recalled
    || ' pending_left=' || (select count(*) from public.offer_approval_request_steps
                             where request_id = q.id and status = 'pending')::text            -- 0
    || ' approved_kept=' || (select count(*) from public.offer_approval_request_steps
                              where request_id = q.id and status = 'approved')::text
    || ' offer=' || (select status from public.offer_letters where id = q.offer_letter_id)    -- draft
    || ' trail=' || (select count(*) from public.activities
                      where activity_type = 'approval_recalled' and metadata->>'request_id' = q.id::text)::text  -- 1
    || ' notices_open=' || (select count(*) from public.offer_approval_notices
                             where request_id = q.id and sent_at is null and cancelled_at is null)::text;     -- 0

  begin
    perform public.offer_approval_recall(q.id);
    code := 'none';
  exception when others then
    code := sqlstate;
  end;
  r := r || ' again=' || code;                                                               -- GOA03

  raise exception 'RESULT %', r;
end $t$;

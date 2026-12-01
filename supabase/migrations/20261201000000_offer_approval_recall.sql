-- Withdrawing an offer's approval request (2026-12-01).
--
-- The browser used to withdraw a request itself, step by step. The rules on
-- offer_approval_request_steps let each approver change only their own step,
-- so a withdrawal by the recruiter changed only the steps that were theirs:
-- the request read "recalled" while the others' steps still waited, and the
-- approvals card showed the old run as if it were still going.
--
-- offer_approval_recall(request) does it in one go, for whoever sent it for
-- approval or the job's offer team (can_view_job_offers): the request is
-- recalled, every undecided step with it, and the offer goes back to draft.
-- Decisions already made stay on the old request as history; the next
-- Request approval starts a new run from step 1.
--
-- Also settles the one request left half-withdrawn before this.

create or replace function public.offer_approval_recall(_request_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  q public.offer_approval_requests;
  n int;
begin
  if me is null then
    raise exception 'Sign in to do this.' using errcode = 'GOA01';
  end if;

  select * into q from public.offer_approval_requests where id = _request_id for update;
  if q.id is null or not (q.requested_by = me or public.can_view_job_offers(q.job_id)) then
    raise exception 'Only the offer''s team can withdraw this approval request.' using errcode = 'GOA01';
  end if;
  if q.status not in ('pending', 'approved') then
    raise exception 'This approval request is no longer open.' using errcode = 'GOA03';
  end if;

  -- The request first: its triggers cancel the notices it still owed, so the
  -- steps that follow find nothing left to announce.
  update public.offer_approval_requests set status = 'recalled' where id = q.id;

  update public.offer_approval_request_steps
     set status = 'recalled'
   where request_id = q.id and status = 'pending';
  get diagnostics n = row_count;

  update public.offer_letters
     set status = 'draft'
   where id = q.offer_letter_id and status is distinct from 'draft';

  return jsonb_build_object('request_status', 'recalled', 'steps_recalled', n);
end;
$$;

revoke all on function public.offer_approval_recall(uuid) from public, anon;
grant execute on function public.offer_approval_recall(uuid) to authenticated;

-- Steps still waiting on a request that was withdrawn before this.
update public.offer_approval_request_steps s
   set status = 'recalled'
  from public.offer_approval_requests r
 where r.id = s.request_id
   and r.status = 'recalled'
   and s.status = 'pending';

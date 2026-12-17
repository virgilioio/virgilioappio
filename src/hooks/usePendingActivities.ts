import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { QUEUE_QUERY_OPTIONS } from '@/lib/queueRefresh';
import { chunk, mapLimit } from '@/lib/parallel';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/hooks/usePermissions';
import { isRestrictedRole, fetchAssignedJobIds } from '@/utils/jobScoping';

export type ActivityType = 'scorecard' | 'decision' | 'email' | 'offer_approval';

export interface PendingActivity {
  type: ActivityType;
  id: string;
  candidateId: string;
  candidateName: string;
  jobId: string;
  jobTitle: string;
  stageName?: string;
  timestamp: string;
  stageInstanceId?: string;
  associationId?: string;
  emailId?: string;
  emailSubject?: string;
  emailSnippet?: string;
  /** RFC822 message id — stable across Gmail-sync / webhook duplicate rows. */
  messageId?: string;
  interviewerId?: string;
  interviewerName?: string;
  isOwnTask?: boolean;
  /** A scorecard Gio has drafted from the interview (not yet submitted). */
  hasGioDraft?: boolean;
  /** A reply row's conversation in your own mailbox (queue_replies). */
  threadId?: string;
  /** An offer approval: the approver's step, for offer_approval_decide. */
  offerStepId?: string;
  /** A handed-in home task waiting for your scorecard (queue_home_tasks). */
  homeTaskId?: string;
  homeTaskLate?: boolean;
}

export function usePendingActivities() {
  const { user } = useAuth();
  const permissions = usePermissions();
  const queryClient = useQueryClient();
  
  const isAdmin = permissions.isAdmin || permissions.isWorkspaceOwner || permissions.isPlatformAdmin;
  const restricted = isRestrictedRole(permissions);

  const query = useQuery({
    queryKey: ['pending-activities', user?.id, isAdmin, restricted],
    queryFn: async (): Promise<PendingActivity[]> => {
      if (!user?.id) return [];

      // For restricted roles, fetch assigned job IDs once for all sub-queries
      let assignedJobIds: string[] | null = null;
      if (restricted) {
        assignedJobIds = await fetchAssignedJobIds(user.id);
        if (assignedJobIds.length === 0) return [];
      }

      const activities: PendingActivity[] = [];

      // 1. Fetch pending scorecards (already filtered by interviewer_id for non-admins)
      const scorecardActivities = await fetchPendingScorecards(user.id, isAdmin);
      activities.push(...scorecardActivities);

      // 2. Fetch candidates needing decision
      const decisionActivities = await fetchNeedsDecision(user.id, isAdmin, assignedJobIds);
      activities.push(...decisionActivities);

      // 3. Fetch unread email replies
      const emailActivities = await fetchWaitingReplies();
      activities.push(...emailActivities);

      // 3b. Home tasks handed in and waiting for your scorecard
      activities.push(...(await fetchHomeTaskReviews()));

      // 4. Fetch pending offer approvals for this user
      const approvalActivities = await fetchPendingOfferApprovals(user.id);
      activities.push(...approvalActivities);


      // Sort all activities by timestamp (oldest/most urgent first)
      return activities.sort((a, b) => 
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      );
    },
    enabled: !!user?.id,
    // Fresh whenever the dashboard opens: work done elsewhere must not linger.
    ...QUEUE_QUERY_OPTIONS,
  });

  const markEmailAsRead = useMutation({
    mutationFn: async (emailId: string) => {
      // Inbound emails can be recorded twice (Gmail sync + inbound webhook) as
      // separate rows sharing the same rfc822_message_id. Mark all duplicates
      // as read so the deduped fetch can't resurface a sibling row.
      const { data: row } = await supabase
        .from('email_logs')
        .select('rfc822_message_id')
        .eq('id', emailId)
        .maybeSingle();

      const msgId = (row as any)?.rfc822_message_id as string | null | undefined;

      if (msgId) {
        const { error } = await supabase
          .from('email_logs')
          .update({ is_read: true })
          .eq('rfc822_message_id', msgId);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('email_logs')
          .update({ is_read: true })
          .eq('id', emailId);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pending-activities'] });
    },
  });

  return {
    ...query,
    markEmailAsRead,
  };
}

async function fetchPendingScorecards(userId: string, isAdmin: boolean): Promise<PendingActivity[]> {
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  let bookingsQuery = supabase
    .from('scheduled_bookings')
    .select(`
      id,
      scheduled_start,
      scheduled_end,
      status,
      interviewer_id,
      job_hiring_stage_id,
      job_candidate_association_id,
      job_candidate_associations!inner(
        id,
        candidate_id,
        job_id,
        status,
        candidates(id, candidate_name),
        jobs(id, title)
      ),
      job_hiring_stages!inner(
        id,
        job_stages(stage_name)
      )
    `)
    .lt('scheduled_start', new Date().toISOString())
    .gte('scheduled_start', thirtyDaysAgo.toISOString())
    .not('status', 'eq', 'cancelled')
    .order('scheduled_start', { ascending: false });

  if (!isAdmin) {
    bookingsQuery = bookingsQuery.eq('interviewer_id', userId);
  }

  const { data: bookings, error: bookingsError } = await bookingsQuery;

  if (bookingsError || !bookings || bookings.length === 0) return [];

  // Get association IDs from past bookings
  const associationIds = [...new Set(
    bookings.map(b => (b.job_candidate_associations as any)?.id).filter(Boolean)
  )];

  // Fetch future bookings for rescheduled detection
  const { data: futureBookings } = await supabase
    .from('scheduled_bookings')
    .select('job_candidate_association_id, job_hiring_stage_id, interviewer_id')
    .in('job_candidate_association_id', associationIds)
    .gte('scheduled_start', new Date().toISOString())
    .not('status', 'eq', 'cancelled');

  const futureBookingKeys = new Set(
    (futureBookings || []).map(fb => 
      `${fb.job_candidate_association_id}:${fb.job_hiring_stage_id}:${fb.interviewer_id}`
    )
  );

  // Fetch interviewer profiles
  const interviewerIds = [...new Set(bookings.map(b => b.interviewer_id).filter(Boolean))];
  const { data: profiles } = await supabase
    .from('profiles')
    .select('user_id, first_name, last_name')
    .in('user_id', interviewerIds);

  const profileMap = new Map(
    (profiles || []).map(p => [p.user_id, p])
  );

  // Scorecards for these interviews' candidates only, read in batches: an unbounded
  // read stops at 1,000 rows and submitted scorecards would go missing from the check.
  let scorecards: { id: string; association_id: string; stage_instance_id: string; created_by: string; is_ai_draft: boolean | null }[];
  try {
    scorecards = (
      await mapLimit(chunk(associationIds, 100), 4, async (ids) => {
        let q = supabase
          .from('job_stage_scorecards')
          .select('id, association_id, stage_instance_id, created_by, is_ai_draft')
          .in('association_id', ids)
          .is('moved_from_stage_name', null);
        if (!isAdmin) q = q.eq('created_by', userId);
        const { data, error } = await q;
        if (error) throw error;
        return data ?? [];
      })
    ).flat();
  } catch (e) {
    // Without the scorecards we can't tell which are done: leave these rows out
    // rather than show submitted ones as due.
    console.warn('[queue] scorecards read failed', e);
    return [];
  }

  // A submitted scorecard clears the row; Gio's draft (is_ai_draft) doesn't: the
  // interviewer still has to review and submit it, so it stays, marked as drafted.
  const scorecardKeys = new Set(
    scorecards
      .filter(sc => !(sc as any).is_ai_draft)
      .map(sc => `${sc.association_id}:${sc.stage_instance_id}:${sc.created_by}`)
  );
  const draftKeys = new Set(
    scorecards
      .filter(sc => (sc as any).is_ai_draft)
      .map(sc => `${sc.association_id}:${sc.stage_instance_id}:${sc.created_by}`)
  );

  const activities: PendingActivity[] = [];
  
  for (const booking of bookings) {
    const association = booking.job_candidate_associations as any;
    const stage = booking.job_hiring_stages as any;
    
    if (!association || !stage) continue;
    if (association.status !== 'active' && association.status !== 'offer') continue;
    
    const key = `${association.id}:${booking.job_hiring_stage_id}:${booking.interviewer_id}`;
    if (scorecardKeys.has(key)) continue;

    const rescheduledKey = `${association.id}:${booking.job_hiring_stage_id}:${booking.interviewer_id}`;
    if (futureBookingKeys.has(rescheduledKey)) continue;
    
    const profile = profileMap.get(booking.interviewer_id);
    const interviewerName = profile 
      ? `${profile.first_name || ''} ${profile.last_name || ''}`.trim() || 'Unknown'
      : 'Unknown';
    
    activities.push({
      type: 'scorecard',
      id: booking.id,
      candidateId: association.candidates?.id || association.candidate_id,
      candidateName: association.candidates?.candidate_name || 'Unknown',
      jobId: association.jobs?.id || association.job_id,
      jobTitle: association.jobs?.title || 'Unknown Job',
      stageName: stage.job_stages?.stage_name || 'Interview',
      stageInstanceId: booking.job_hiring_stage_id,
      associationId: association.id,
      timestamp: booking.scheduled_start,
      interviewerId: booking.interviewer_id,
      interviewerName,
      isOwnTask: booking.interviewer_id === userId,
      hasGioDraft: draftKeys.has(key),
    });
  }

  return activities;
}

async function fetchNeedsDecision(userId: string, isAdmin: boolean, assignedJobIds: string[] | null): Promise<PendingActivity[]> {
  // Fetch active candidates that have scorecards submitted for their current stage
  
  let query = supabase
    .from('job_candidate_associations')
    .select(`
      id,
      candidate_id,
      job_id,
      current_stage_id,
      entered_stage_at,
      candidates(id, candidate_name),
      jobs!inner(id, title, organization_id),
      job_hiring_stages!job_candidate_associations_current_stage_id_fkey(
        id,
        job_stages(stage_name)
      )
    `)
    .eq('status', 'active')
    .not('current_stage_id', 'is', null);

  // Apply job-scoping for restricted roles
  if (assignedJobIds) {
    query = query.in('job_id', assignedJobIds);
  }

  const { data: associations, error } = await query;

  if (error || !associations || associations.length === 0) return [];

  // Get association IDs to check for scorecards
  const associationIds = associations.map(a => a.id);

  // Human scorecards for these associations, read in batches (one request with
  // every active candidate's id grows too long and fails).
  let scorecards: { id: string; association_id: string; stage_instance_id: string; created_at: string; is_ai_draft: boolean | null }[];
  try {
    scorecards = (
      await mapLimit(chunk(associationIds, 100), 4, async (ids) => {
        const { data, error } = await supabase
          .from('job_stage_scorecards')
          .select('id, association_id, stage_instance_id, created_at, is_ai_draft')
          .in('association_id', ids)
          .eq('is_ai_draft', false)
          .is('moved_from_stage_name', null);
        if (error) throw error;
        return data ?? [];
      })
    ).flat();
  } catch (e) {
    console.warn('[queue] decision scorecards read failed', e);
    return [];
  }

  if (scorecards.length === 0) return [];

  // Create map of association+stage -> latest scorecard date
  const scorecardMap = new Map<string, string>();
  for (const sc of scorecards) {
    const key = `${sc.association_id}:${sc.stage_instance_id}`;
    const existing = scorecardMap.get(key);
    if (!existing || new Date(sc.created_at) > new Date(existing)) {
      scorecardMap.set(key, sc.created_at);
    }
  }

  const activities: PendingActivity[] = [];

  for (const assoc of associations) {
    const stage = assoc.job_hiring_stages as any;
    if (!stage) continue;

    const key = `${assoc.id}:${assoc.current_stage_id}`;
    const scorecardDate = scorecardMap.get(key);
    
    // Only include if there's a scorecard for this stage
    if (!scorecardDate) continue;

    activities.push({
      type: 'decision',
      id: `decision-${assoc.id}`,
      candidateId: assoc.candidates?.id || assoc.candidate_id,
      candidateName: assoc.candidates?.candidate_name || 'Unknown',
      jobId: assoc.jobs?.id || assoc.job_id,
      jobTitle: assoc.jobs?.title || 'Unknown Job',
      stageName: stage.job_stages?.stage_name || 'Stage',
      stageInstanceId: assoc.current_stage_id || undefined,
      associationId: assoc.id,
      timestamp: scorecardDate,
    });
  }

  return activities;
}

/**
 * Conversations in your own mailbox waiting on your reply (queue_replies, 2026-11-14):
 * one per conversation, the candidate's last real message after yours, not Done in the
 * Inbox, from the last 30 days; calendar answers and automatic replies left out. Never
 * another person's mailbox, admins included.
 */
/**
 * Home tasks handed in for a stage you review, with no scorecard of yours since
 * (2026-12-17). The database decides who reviews (`queue_home_tasks`).
 */
async function fetchHomeTaskReviews(): Promise<PendingActivity[]> {
  type Row = {
    task_id: string
    association_id: string
    candidate_id: string
    candidate_name: string | null
    job_id: string
    job_title: string | null
    jhs_id: string
    stage_name: string | null
    submitted_at: string
    submitted_late: boolean | null
  }
  const { data, error } = await (supabase.rpc as unknown as (fn: string, args?: object) => Promise<{ data: Row[] | null; error: unknown }>)(
    'queue_home_tasks',
  )
  if (error) {
    console.warn('[queue] queue_home_tasks failed', error)
    return []
  }
  return (data ?? []).map((r) => ({
    type: 'scorecard' as const,
    id: r.task_id,
    homeTaskId: r.task_id,
    homeTaskLate: !!r.submitted_late,
    candidateId: r.candidate_id,
    candidateName: r.candidate_name || 'Unnamed candidate',
    jobId: r.job_id,
    jobTitle: r.job_title || 'Unknown Job',
    stageName: r.stage_name || undefined,
    stageInstanceId: r.jhs_id,
    associationId: r.association_id,
    timestamp: r.submitted_at,
    isOwnTask: true,
  }))
}

async function fetchWaitingReplies(): Promise<PendingActivity[]> {
  type Row = {
    thread_id: string
    email_id: string
    message_id: string | null
    candidate_id: string
    candidate_name: string | null
    job_id: string | null
    job_title: string | null
    subject: string | null
    received_at: string
  }
  const { data, error } = await (supabase.rpc as unknown as (fn: string, args?: object) => Promise<{ data: Row[] | null; error: unknown }>)(
    'queue_replies',
    { _days: 30 },
  )
  // A failed read leaves replies out instead of taking the whole queue down.
  if (error) {
    console.warn('[queue] queue_replies failed', error)
    return []
  }
  return (data ?? []).map((r) => ({
    type: 'email' as const,
    id: r.thread_id,
    threadId: r.thread_id,
    emailId: r.email_id,
    messageId: r.message_id || undefined,
    candidateId: r.candidate_id,
    candidateName: r.candidate_name || 'Unnamed candidate',
    jobId: r.job_id || '',
    jobTitle: r.job_title || 'Unknown Job',
    emailSubject: r.subject || 'No subject',
    timestamp: r.received_at,
  }))
}

async function fetchPendingOfferApprovals(userId: string): Promise<PendingActivity[]> {
  // Fetch steps where this user is the approver and status is pending
  const { data: steps, error } = await supabase
    .from('offer_approval_request_steps')
    .select('*')
    .eq('approver_user_id', userId)
    .eq('status', 'pending');

  if (error || !steps || steps.length === 0) return [];

  // Get the request IDs
  const requestIds = [...new Set(steps.map(s => s.request_id))];

  // Fetch the requests
  const { data: requests } = await supabase
    .from('offer_approval_requests')
    .select('*')
    .in('id', requestIds)
    .eq('status', 'pending');

  if (!requests || requests.length === 0) return [];

  // Only steps where it's their turn: in a parallel chain every pending step,
  // in a sequential one the step at current_step_order.
  const requestMap = new Map(requests.map(r => [r.id, r]));
  const { data: chains } = await supabase
    .from('offer_approval_chains')
    .select('job_id, mode')
    .in('job_id', [...new Set(requests.map(r => r.job_id))]);
  const parallel = new Set((chains || []).filter(c => c.mode === 'parallel').map(c => c.job_id));
  const activeSteps = steps.filter(s => {
    const req = requestMap.get(s.request_id);
    return req && (parallel.has(req.job_id) || s.step_order === req.current_step_order);
  });

  if (activeSteps.length === 0) return [];

  // Fetch candidate and job info
  const candidateIds = [...new Set(requests.map(r => r.candidate_id))];
  const jobIds = [...new Set(requests.map(r => r.job_id))];

  const [{ data: candidates }, { data: jobs }] = await Promise.all([
    supabase.from('candidates').select('id, candidate_name').in('id', candidateIds),
    supabase.from('jobs').select('id, title').in('id', jobIds),
  ]);

  const candidateMap = new Map((candidates || []).map(c => [c.id, c.candidate_name]));
  const jobMap = new Map((jobs || []).map(j => [j.id, j.title]));

  return activeSteps.map(step => {
    const req = requestMap.get(step.request_id)!;
    return {
      type: 'offer_approval' as const,
      id: `approval-${step.id}`,
      candidateId: req.candidate_id,
      candidateName: candidateMap.get(req.candidate_id) || 'Unknown',
      jobId: req.job_id,
      jobTitle: jobMap.get(req.job_id) || 'Unknown Job',
      timestamp: req.created_at,
      offerStepId: step.id,
    };
  });
}


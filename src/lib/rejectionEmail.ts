/**
 * The rejection email as the Reject dialog sends it (2026-12-07): one candidate, one
 * email, the template as written. send-user-email fills the variables for that
 * candidate, job, stage and application, the same fill Application review and
 * scheduled emails get, so the dialog's preview (src/lib/reviewEmail.ts) is what
 * arrives. Until now bulk filled the variables in the browser with half the keys,
 * and the single reject left the stage out, so {{stage.name}} and the stage's booking
 * link went out blank.
 *
 * send-user-email takes its ids as a value or left out, never null (a null jhs_id
 * refused every scheduled rejection until 2026-11-23), so empty ids are left out.
 */
export interface RejectionEmailInput {
  fromEmail: string
  to: string[]
  subject: string
  bodyHtml: string
  candidateId?: string | null
  jobId?: string | null
  /** The candidate's current stage (job_hiring_stages.id): {{stage.name}}, the stage booking link. */
  stageId?: string | null
  associationId?: string | null
}

const present = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''

/** The body for send-user-email. */
export function rejectionSendBody(e: RejectionEmailInput) {
  const body: {
    from_email: string
    to: string[]
    subject: string
    body_html: string
    body_text: string
    candidate_id?: string
    job_id?: string
    jhs_id?: string
    association_id?: string
  } = {
    from_email: e.fromEmail,
    to: e.to,
    subject: e.subject,
    body_html: e.bodyHtml,
    body_text: e.bodyHtml.replace(/<[^>]*>/g, ''),
  }
  if (present(e.candidateId)) body.candidate_id = e.candidateId
  if (present(e.jobId)) body.job_id = e.jobId
  if (present(e.stageId)) body.jhs_id = e.stageId
  if (present(e.associationId)) body.association_id = e.associationId
  return body
}

/** The ids a scheduled rejection keeps, so send-scheduled-emails fills it the same way. */
export function rejectionScheduleIds(e: Pick<RejectionEmailInput, 'candidateId' | 'jobId' | 'stageId' | 'associationId'>) {
  return {
    candidate_id: present(e.candidateId) ? e.candidateId : null,
    job_id: present(e.jobId) ? e.jobId : null,
    jhs_id: present(e.stageId) ? e.stageId : null,
    association_id: present(e.associationId) ? e.associationId : null,
  }
}

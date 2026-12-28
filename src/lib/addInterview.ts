// Add interview (2026-12-28): one more interview at the candidate's current stage,
// with a person of your choosing (a second opinion), scheduled or through that
// person's booking link for this stage. These are the dialog's rules, kept apart
// from the screen so they can be tested.

export type JobSeat = 'recruiter' | 'sourcer' | 'hiring_manager' | 'interviewer'

export const SEAT_LABEL: Record<JobSeat, string> = {
  recruiter: 'Recruiter',
  sourcer: 'Sourcer',
  hiring_manager: 'Hiring manager',
  interviewer: 'Interviewer',
}

export interface InterviewPerson {
  userId: string
  name: string
  email: string | null
  avatarUrl: string | null
  /** Their seat on the job; null for a teammate who isn't on it. */
  seat: JobSeat | null
  /** Set up as an interviewer of this stage. */
  onStage: boolean
  /** Has an active booking page: needed to schedule with them or send their link. */
  hasBookingPage: boolean
}

/** An interview at the stage, as the card has it: when, and who was on it. */
export interface StageInterviewLite {
  scheduled_start: string
  interviewers: Array<{ user_id: string }> | null
}

export interface PersonRow extends InterviewPerson {
  /** Their latest interview with the candidate at this stage that's over, if any. */
  interviewedAt: string | null
  /** Their next interview with the candidate at this stage, if any. */
  upcomingAt: string | null
}

const SEAT_ORDER: Record<JobSeat, number> = { hiring_manager: 0, interviewer: 1, recruiter: 2, sourcer: 3 }

export function withInterviews(people: InterviewPerson[], interviews: StageInterviewLite[], now = Date.now()): PersonRow[] {
  return people.map((p) => {
    let interviewedAt: string | null = null
    let upcomingAt: string | null = null
    for (const b of interviews) {
      if (!(b.interviewers || []).some((i) => i.user_id === p.userId)) continue
      const t = Date.parse(b.scheduled_start)
      if (!Number.isFinite(t)) continue
      if (t >= now) {
        if (!upcomingAt || t < Date.parse(upcomingAt)) upcomingAt = b.scheduled_start
      } else if (!interviewedAt || t > Date.parse(interviewedAt)) {
        interviewedAt = b.scheduled_start
      }
    }
    return { ...p, interviewedAt, upcomingAt }
  })
}

/**
 * The job's team first (who hasn't met the candidate here yet, then the stage's own
 * interviewers, then by seat and name), people without a booking page last; then
 * teammates who aren't on the job, by name.
 */
export function orderPeople(rows: PersonRow[]): PersonRow[] {
  const rank = (r: PersonRow) => [
    r.seat ? 0 : 1,
    r.hasBookingPage ? 0 : 1,
    r.interviewedAt || r.upcomingAt ? 1 : 0,
    r.onStage ? 0 : 1,
    r.seat ? SEAT_ORDER[r.seat] : 9,
  ]
  return [...rows].sort((a, b) => {
    const ra = rank(a)
    const rb = rank(b)
    for (let i = 0; i < ra.length; i++) if (ra[i] !== rb[i]) return ra[i] - rb[i]
    return a.name.localeCompare(b.name)
  })
}

function day(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

/** The grey line under a person's name. */
export function personLine(r: PersonRow): string {
  const parts: string[] = []
  parts.push(r.seat ? SEAT_LABEL[r.seat] : 'Not on this job')
  if (r.onStage) parts.push('Interviews at this stage')
  if (r.upcomingAt) parts.push(`Interview ${day(r.upcomingAt)}`)
  else if (r.interviewedAt) parts.push(`Interviewed ${day(r.interviewedAt)}`)
  if (!r.hasBookingPage) parts.push('No booking page yet')
  return parts.join(' · ')
}

export function firstName(name: string | null | undefined): string {
  return (name || '').trim().split(/\s+/)[0] || ''
}

/** Name search over the "not on this job" list: any word's start, accents ignored. */
export function matchesName(name: string, q: string): boolean {
  const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const query = fold(q.trim())
  if (!query) return true
  return fold(name).split(/\s+/).some((w) => w.startsWith(query)) || fold(name).includes(query)
}

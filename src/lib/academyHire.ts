import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { format, formatDistanceStrict } from 'date-fns'

import { supabase } from '@/integrations/supabase/client'

/**
 * Send to Gio Academy (2026-12-14, Gio Academy docs/ia-v2.md 4.8). A hire on one of
 * Virgilio's own jobs is sent to Gio Academy by an admin or the job's Recruiter
 * (`academy_send_hire`: a `person.hired` message through the outbox, one `academy_hires`
 * row per application); Academy answers `person.joined` when they sign in there
 * (`academy_hire_joined`), which fills in `joined_at` and the employee code and rings
 * whoever sent it. `academy_hire_view` is what the screens read.
 *
 * Setup in Gio Academy (docs/ia-v2.md 4.9, step 2): the ATS's Onboarding checklist moved
 * to Academy as the joiner's setup plan. Academy says where it stands on every change
 * (`person.setup_progress` → `academy_hire_setup_progress`: done, total, the next open
 * item, the work email once typed), and the Onboarding tab reads it here as "Setup in
 * Gio Academy · 4 of 7 done · next: Create Virgilio email" with Open in Gio Academy.
 * `onboarding_tasks` is retired: nothing reads or writes it.
 */

/** Where Gio Academy lives, as Gio Sales is `GIO_SALES_COMPANIES_URL`: a constant, no setting. */
export const GIO_ACADEMY_URL = 'https://academy.gogio.io'
/** The page in Gio Academy where a joiner's setup plan is: People › Joining. */
export const academyJoiningUrl = () => `${GIO_ACADEMY_URL}/people`

export interface AcademyHireView {
  internal: boolean
  canSend: boolean
  sentAt: string | null
  sentBy: string | null
  sentCount: number
  deliveredAt: string | null
  lastError: string | null
  attempts: number
  joinedAt: string | null
  employeeCode: string | null
  academyEmail: string | null
  /** The setup plan in Academy: null until Academy has said anything. */
  setupDone: number | null
  setupTotal: number | null
  setupNext: string | null
  setupAt: string | null
}

export const academyHireKey = (associationId: string | null | undefined) => ['academy-hire', associationId] as const

export function readAcademyHireView(raw: unknown): AcademyHireView | null {
  const v = raw as Record<string, unknown> | null
  if (!v || typeof v !== 'object') return null
  const str = (k: string) => (typeof v[k] === 'string' ? (v[k] as string) : null)
  const num = (k: string) => (typeof v[k] === 'number' ? (v[k] as number) : 0)
  return {
    internal: v.internal === true,
    canSend: v.can_send === true,
    sentAt: str('sent_at'),
    sentBy: str('sent_by'),
    sentCount: num('sent_count'),
    deliveredAt: str('delivered_at'),
    lastError: str('last_error'),
    attempts: num('attempts'),
    joinedAt: str('joined_at'),
    employeeCode: str('employee_code'),
    academyEmail: str('academy_email'),
    setupDone: typeof v.setup_done === 'number' ? (v.setup_done as number) : null,
    setupTotal: typeof v.setup_total === 'number' ? (v.setup_total as number) : null,
    setupNext: str('setup_next'),
    setupAt: str('setup_at'),
  }
}

/** The setup plan's count, once Academy has sent one with items in it. */
export function academySetup(view: AcademyHireView | null | undefined): { done: number; total: number; next: string | null; allDone: boolean } | null {
  if (!view?.sentAt || view.setupTotal == null || view.setupTotal <= 0) return null
  const total = view.setupTotal
  const done = Math.min(total, Math.max(0, view.setupDone ?? 0))
  return { done, total, next: view.setupNext, allDone: done >= total }
}

/** Whether a sent hire is still on its way (the outbox hasn't delivered it yet). */
export function academyHireInFlight(view: AcademyHireView | null | undefined) {
  return !!view?.sentAt && !view.deliveredAt && !view.joinedAt
}

/** Where the hire stands with Gio Academy, as the hired banner says it; null when there's nothing to say. */
export function academyHireLine(view: AcademyHireView | null | undefined): string | null {
  if (!view?.internal || !view.sentAt) return null
  if (!view.deliveredAt && !view.joinedAt && view.lastError) return 'Couldn’t reach Gio Academy yet · retrying'
  const setup = academySetup(view)
  if (setup && !setup.allDone) return `Setup in Gio Academy · ${setup.done} of ${setup.total}`
  if (view.joinedAt) return view.employeeCode ? `In Gio Academy · ${view.employeeCode}` : 'In Gio Academy'
  if (setup) return 'Set up in Gio Academy · Joining'
  return 'Sent to Gio Academy · Joining'
}

/** "Updated 5 minutes ago": when Academy last said where the plan stands. */
export function academySetupUpdated(view: AcademyHireView | null | undefined, now = new Date()): string | null {
  if (!view?.setupAt) return null
  const at = new Date(view.setupAt)
  if (Number.isNaN(at.getTime())) return null
  const ms = now.getTime() - at.getTime()
  if (ms < 60_000) return 'Updated just now'
  return `Updated ${formatDistanceStrict(at, now, { addSuffix: true })}`
}

/**
 * The hired section's Onboarding column, from the job's `academy_hires` row (what the
 * section reads directly, under RLS) and whether the job is Virgilio's own.
 */
export interface AcademyHireRow {
  sent_at: string | null
  joined_at: string | null
  employee_code: string | null
  setup_done: number | null
  setup_total: number | null
  setup_next: string | null
}
export type AcademySetupTone = 'amber' | 'green'
export function academySetupStatus(
  internal: boolean,
  row: AcademyHireRow | null | undefined,
): { label: string; tone: AcademySetupTone; done: boolean; note: string | null } | null {
  if (!internal) return null
  if (!row?.sent_at) return { label: 'Not sent to Gio Academy', tone: 'amber', done: false, note: 'Send them from the profile' }
  const total = row.setup_total ?? 0
  const done = Math.min(total, Math.max(0, row.setup_done ?? 0))
  const code = row.employee_code ? `In Gio Academy · ${row.employee_code}` : 'In Gio Academy'
  if (total > 0 && done < total) {
    return { label: `Setup · ${done} of ${total}`, tone: 'amber', done: false, note: row.setup_next ? `Next: ${row.setup_next}` : row.joined_at ? code : null }
  }
  if (total > 0) {
    return { label: 'Ready to start', tone: 'green', done: true, note: row.joined_at ? code : `All ${total} setup items done` }
  }
  if (row.joined_at) return { label: code, tone: 'green', done: true, note: 'No setup plan yet' }
  return { label: 'Sent to Gio Academy', tone: 'amber', done: false, note: 'Setting up their record' }
}

/** The hint beside "Send to Gio Academy" in the profile's menu. */
export function academySendHint(view: AcademyHireView | null | undefined): string | undefined {
  if (!view?.sentAt) return undefined
  if (view.joinedAt) return 'In Gio Academy'
  return `Sent ${format(new Date(view.sentAt), 'MMM d')}`
}

const MESSAGES: Record<string, string> = {
  GAC01: 'This application isn’t in Gio any more.',
  GAC02: 'Mark them hired first.',
  GAC03: 'Only hires on Virgilio’s own jobs go to Gio Academy.',
  '42501': 'Only admins and the job’s Recruiter send a hire to Gio Academy.',
}

/** The database's own reason for a refused send, never the server's text. */
export function academySendMessage(error: unknown, fallback = 'Couldn’t send to Gio Academy.') {
  const code = (error as { code?: string } | null)?.code
  return (code && MESSAGES[code]) || fallback
}

export function useAcademyHire(associationId: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: academyHireKey(associationId),
    enabled: !!associationId && enabled,
    staleTime: 15_000,
    // A sent hire is polled until the outbox has delivered it, so the banner moves on by itself.
    refetchInterval: (q) => (academyHireInFlight(q.state.data) ? 15_000 : false),
    queryFn: async (): Promise<AcademyHireView | null> => {
      const { data, error } = await supabase.rpc('academy_hire_view', { _association_id: associationId! })
      if (error) throw error
      return readAcademyHireView(data)
    },
  })
}

export function useSendToAcademy(associationId: string | null | undefined) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('academy_send_hire', { _association_id: associationId! })
      if (error) throw error
      return readAcademyHireView(data)
    },
    onSuccess: (view) => {
      qc.setQueryData(academyHireKey(associationId), view)
    },
  })
}

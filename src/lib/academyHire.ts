import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'

import { supabase } from '@/integrations/supabase/client'

/**
 * Send to Gio Academy (2026-12-14, Gio Academy docs/ia-v2.md 4.8). A hire on one of
 * Virgilio's own jobs is sent to Gio Academy by an admin or the job's Recruiter
 * (`academy_send_hire`: a `person.hired` message through the outbox, one `academy_hires`
 * row per application); Academy answers `person.joined` when they sign in there
 * (`academy_hire_joined`), which fills in `joined_at` and the employee code and rings
 * whoever sent it. `academy_hire_view` is what the screens read.
 */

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
  }
}

/** Whether a sent hire is still on its way (the outbox hasn't delivered it yet). */
export function academyHireInFlight(view: AcademyHireView | null | undefined) {
  return !!view?.sentAt && !view.deliveredAt && !view.joinedAt
}

/** Where the hire stands with Gio Academy, as the hired banner says it; null when there's nothing to say. */
export function academyHireLine(view: AcademyHireView | null | undefined): string | null {
  if (!view?.internal || !view.sentAt) return null
  if (view.joinedAt) return view.employeeCode ? `In Gio Academy · ${view.employeeCode}` : 'In Gio Academy'
  if (!view.deliveredAt && view.lastError) return 'Couldn’t reach Gio Academy yet · retrying'
  return 'Sent to Gio Academy · Joining'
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

/**
 * Find contact details (2026-12-09): look a candidate up by their LinkedIn
 * link and fill in their email, title, place and work history, then, on its
 * own, their phone. The provider (Apollo today) is never named on screen
 * (Allan, 2026-12-09): more may come, and it needs no brand.
 *
 * Who may spend credits: admins and the Recruiter or Sourcer of a job the
 * candidate is in (`contact_lookup_allowed` in the database). The server
 * function is `enrich-by-linkedin`; it re-scores Gio Fit on what it finds.
 */
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabaseClient'

export const LOOKUP_CREDITS = 1
export const PHONE_LOOKUP_CREDITS = 9
/** More than this many asks first (bulk). */
export const CONFIRM_ABOVE = 25
/** The server takes this many per request; a bigger selection goes in turns. */
export const PER_REQUEST = 100

export interface LookupCandidate {
  id?: string
  linkedin_url?: string | null
  apollo_id?: string | null
  apollo_collected_at?: string | null
  phone?: string | null
}

export type LookupState = 'details' | 'phone' | null

/** What the Details card offers: details first, then the phone on its own. */
export function lookupState(c: LookupCandidate | null | undefined): LookupState {
  if (!c) return null
  if (!c.apollo_collected_at) return c.linkedin_url?.trim() ? 'details' : null
  if (c.phone?.trim()) return null
  return c.linkedin_url?.trim() || c.apollo_id ? 'phone' : null
}

export interface FoundFields {
  email?: boolean
  phone?: boolean
  title?: boolean
  work_history?: boolean
  location?: boolean
}

export interface LookupResult {
  candidate_id: string
  success: boolean
  error?: 'no_match' | 'lookup_failed' | 'save_failed'
  found?: FoundFields
  phone_requested?: boolean
}

export interface LookupResponse {
  results?: LookupResult[]
  enriched_count?: number
  no_match?: number
  credits_used?: number
  credits_remaining?: number
  cycle_end?: string | null
  phone_requested?: number
  already_enriched?: number
  missing_linkedin?: number
  not_allowed?: number
  skipped_for_credits?: number
  rescored?: number
  error?: string
  error_code?: 'SIGN_IN' | 'NOT_ALLOWED' | 'CREDITS_EXHAUSTED' | 'TOO_MANY' | 'NOT_FOUND' | 'NOT_CONFIGURED' | 'BAD_REQUEST' | 'FAILED'
}

/** Calls the server; a refusal comes back as its body, never as a thrown text. */
export async function findContactDetails(ids: string[], opts: { phone?: boolean } = {}): Promise<LookupResponse> {
  const { data, error } = await supabase.functions.invoke('enrich-by-linkedin', {
    body: {
      candidate_ids: ids,
      ...(opts.phone ? { with_phone: true, phone_only: true } : {}),
    },
  })
  if (error) {
    const ctx = (error as { context?: Response }).context
    if (ctx && typeof ctx.json === 'function') {
      try { return (await ctx.json()) as LookupResponse } catch { /* fall through */ }
    }
    return { error: 'failed', error_code: 'FAILED' }
  }
  return (data ?? {}) as LookupResponse
}

/** "Dec 19": when the credits come back. */
export function renewDay(cycleEnd: string | null | undefined): string | null {
  if (!cycleEnd) return null
  const d = new Date(cycleEnd)
  if (Number.isNaN(d.getTime())) return null
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
}

/** A refusal in words; never the server's own text. */
export function lookupErrorText(res: LookupResponse): string {
  switch (res.error_code) {
    case 'CREDITS_EXHAUSTED': {
      const day = renewDay(res.cycle_end)
      return day ? `No credits left until ${day}` : 'No credits left this month'
    }
    case 'NOT_ALLOWED':
      return 'Only admins and the job’s Recruiter or Sourcer can find contact details'
    case 'NOT_CONFIGURED':
      return 'Contact lookups aren’t set up for this workspace'
    default:
      return 'Couldn’t find contact details'
  }
}

/** "an email, a title and work history" */
export function foundList(f: FoundFields | undefined): string | null {
  if (!f) return null
  const parts: string[] = []
  if (f.email) parts.push('an email')
  if (f.phone) parts.push('a phone')
  if (f.title) parts.push('a title')
  if (f.location) parts.push('a location')
  if (f.work_history) parts.push('work history')
  if (parts.length === 0) return null
  if (parts.length === 1) return parts[0]
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
}

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`

export interface LookupToast {
  title: string
  description?: string
  tone: 'success' | 'neutral' | 'error'
}

/** One candidate, from the Details card. */
export function singleLookupToast(res: LookupResponse, name: string, phone = false): LookupToast {
  if (res.error_code) return { title: lookupErrorText(res), tone: 'error' }
  const r = res.results?.[0]
  if (!r) {
    if (phone && (res.already_enriched ?? 0) > 0) return { title: `${name} already has a phone`, tone: 'neutral' }
    if ((res.already_enriched ?? 0) > 0) return { title: `${name}’s contact details were already looked up`, tone: 'neutral' }
    if ((res.missing_linkedin ?? 0) > 0) return { title: `Add ${name}’s LinkedIn link first`, tone: 'neutral' }
    return { title: 'Couldn’t find contact details', tone: 'error' }
  }
  if (!r.success) {
    if (r.error === 'no_match') {
      return {
        title: phone ? `No phone found for ${name}` : `No contact details found for ${name}`,
        description: (res.credits_used ?? 0) === 0 ? 'No credit used.' : undefined,
        tone: 'neutral',
      }
    }
    return { title: 'Couldn’t find contact details', tone: 'error' }
  }
  if (phone) {
    return r.found?.phone
      ? { title: `Found a phone for ${name}`, tone: 'success' }
      : { title: `Looking for ${name}’s phone`, description: 'It can take a few minutes. It shows here when it arrives.', tone: 'neutral' }
  }
  const list = foundList(r.found)
  return {
    title: list ? `Found ${list}` : `Found ${name}, with nothing new to add`,
    description: (res.rescored ?? 0) > 0 ? 'Gio Fit is re-scoring with it.' : undefined,
    tone: 'success',
  }
}

/** Several, from the selection bar. */
export function bulkLookupToast(res: LookupResponse, asked: number): LookupToast {
  if (res.error_code && !(res.enriched_count ?? 0)) return { title: lookupErrorText(res), tone: 'error' }
  const found = res.enriched_count ?? 0
  const extra: string[] = []
  if (res.no_match) extra.push(`${plural(res.no_match, 'person', 'people')} not found`)
  if (res.not_allowed) extra.push(`${plural(res.not_allowed, 'candidate')} on jobs you don’t recruit for`)
  if (res.skipped_for_credits) extra.push(`${plural(res.skipped_for_credits, 'candidate')} left for lack of credits`)
  if (res.error_code === 'CREDITS_EXHAUSTED') extra.push(lookupErrorText(res))
  const used = res.credits_used ?? 0
  extra.push(used === 0 ? 'No credits used' : `${plural(used, 'credit')} used`)
  return {
    title: found > 0
      ? `Found contact details for ${found.toLocaleString('en-US')} of ${plural(asked, 'candidate')}`
      : asked === 1 ? 'No contact details found' : `No contact details found for ${plural(asked, 'candidate')}`,
    description: extra.join(' · '),
    tone: found > 0 ? 'success' : 'neutral',
  }
}

/** Adds two answers from consecutive requests of a big selection. */
export function mergeLookups(a: LookupResponse, b: LookupResponse): LookupResponse {
  const sum = (k: keyof LookupResponse) => ((a[k] as number) ?? 0) + ((b[k] as number) ?? 0)
  return {
    results: [...(a.results ?? []), ...(b.results ?? [])],
    enriched_count: sum('enriched_count'),
    no_match: sum('no_match'),
    credits_used: sum('credits_used'),
    not_allowed: sum('not_allowed'),
    skipped_for_credits: sum('skipped_for_credits'),
    already_enriched: sum('already_enriched'),
    missing_linkedin: sum('missing_linkedin'),
    rescored: sum('rescored'),
    cycle_end: b.cycle_end ?? a.cycle_end ?? null,
    error_code: b.error_code ?? a.error_code,
  }
}

/** May the signed-in person spend credits on this candidate? (`can_find_contact_details`) */
export function useCanFindContactDetails(candidateId: string | null | undefined) {
  return useQuery({
    queryKey: ['can-find-contact-details', candidateId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('can_find_contact_details' as never, { _candidate: candidateId } as never)
      if (error) return false
      return data === true
    },
    enabled: !!candidateId,
    staleTime: 5 * 60_000,
  })
}

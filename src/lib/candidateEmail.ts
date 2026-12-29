import { useEffect, useState } from 'react'
import * as z from 'zod'
import { supabase } from '@/lib/supabaseClient'
import type { LookupResponse } from '@/lib/contactDetails'
import { lookupErrorText } from '@/lib/contactDetails'

/* ------------------------------------------------------------------ *
 * Scheduling with someone who has no email (2026-12-29): the sheets ask
 * for it in place (CandidateEmailCard) and never stop there. Without one
 * the interview is still booked, and only the interviewers are invited.
 * ------------------------------------------------------------------ */

const address = z.string().trim().email().max(255)

/** The address when it can be written to, else ''. */
export const usableEmail = (value: string | null | undefined): string => {
  const parsed = address.safeParse(value ?? '')
  return parsed.success ? parsed.data : ''
}

export function emailProblem(value: string): string | null {
  if (!value.trim()) return 'Type their email address.'
  return usableEmail(value) ? null : 'That isn\u2019t a valid email address.'
}

/**
 * The email a scheduling sheet works with: the profile's, or the one just added in the
 * sheet until the profile behind it catches up. `email` is '' when there's nobody to email.
 */
export function useCandidateAddress(candidateId: string, profileEmail: string) {
  const [added, setAdded] = useState<{ id: string; email: string } | null>(null)
  useEffect(() => setAdded(null), [candidateId, profileEmail])
  const raw = (added?.id === candidateId ? added.email : profileEmail).trim()
  return { raw, email: usableEmail(raw), add: (email: string) => setAdded({ id: candidateId, email }) }
}

/** Saves it on the candidate's profile. Resolves to a sentence when it couldn't. */
export async function saveCandidateEmail(candidateId: string, value: string): Promise<string | null> {
  const { data, error } = await supabase
    .from('candidates').update({ email: usableEmail(value) }).eq('id', candidateId).select('id')
  if (error?.code === '23505') return 'Someone with the same name already has that email in Gio.'
  if (error) return 'Couldn\u2019t save the email. Try again.'
  // The database let nothing through: this person can't edit candidates.
  if (!data?.length) return 'You can\u2019t edit this candidate. Ask their recruiter to add the email.'
  return null
}

/** What the LinkedIn lookup came back with when it wasn't an email. */
export function noEmailFoundText(res: LookupResponse): string {
  if (res.error_code) return `${lookupErrorText(res)}.`
  const r = res.results?.[0]
  if (r && !r.success && r.error !== 'no_match') return 'Couldn\u2019t look it up. Try again.'
  if (!r && !res.already_enriched) return 'Couldn\u2019t look it up. Try again.'
  return res.credits_used ? 'No email found. Type it if you have it.' : 'No email found, no credit used. Type it if you have it.'
}

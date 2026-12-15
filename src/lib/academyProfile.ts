import { useQuery } from '@tanstack/react-query'

import { supabase } from '@/integrations/supabase/client'
import { GIO_ACADEMY_URL } from '@/lib/academyHire'

/**
 * Who is in Gio Academy (2026-12-15, Gio Academy docs/ia-v2.md 8.3 step 4). Once one
 * of Virgilio's people has accepted their Academy invitation, their personal details,
 * shipping address and tax address are kept there: the ATS's My profile and the member
 * profile point at Academy for them, and the rail avatar, the account menu's My profile
 * and the phone's You sheet open Academy's /me. Bank details, tax IDs, Balance and
 * Earnings, agreements and Google Workspace stay here until their own steps (8.3, 6 to 8).
 *
 * The signal is `academy_profiles.answer`: `copied` when Academy took the profile the ATS
 * sent, `kept` when Academy answered that they are a member there with nothing to copy
 * (an empty ping, or a profile Academy already had). `waiting` and `refused` mean they
 * aren't there yet, and no row means nothing was ever sent. The row is read under RLS:
 * your own, or anyone's for a People & Access admin.
 */

export interface AcademyProfileRow {
  answer: string | null
  answered_at: string | null
  sent_at: string
}

/** True once Academy has them as a member (the profile was copied, or kept as already theirs). */
export function inAcademy(row: AcademyProfileRow | null | undefined): boolean {
  return row?.answer === 'copied' || row?.answer === 'kept'
}

/** The member's own profile in Gio Academy. */
export const academyMeUrl = () => `${GIO_ACADEMY_URL}/me`
/** People in Gio Academy: where an admin finds someone else's profile (the ATS holds no Academy ids). */
export const academyPeopleUrl = () => `${GIO_ACADEMY_URL}/people`

export const academyProfileKey = (tenantId: string | undefined, userId: string | null | undefined) =>
  ['academy-profile', tenantId, userId] as const

export function useAcademyProfile(tenantId: string | undefined, userId: string | null | undefined) {
  return useQuery({
    queryKey: academyProfileKey(tenantId, userId),
    enabled: !!tenantId && !!userId,
    staleTime: 60_000,
    queryFn: async (): Promise<AcademyProfileRow | null> => {
      const { data, error } = await supabase
        .from('academy_profiles')
        .select('answer, answered_at, sent_at')
        .eq('tenant_id', tenantId!)
        .eq('user_id', userId!)
        .maybeSingle()
      if (error) throw error
      return data
    },
  })
}

/**
 * Whether the signed-in person's profile lives in Gio Academy. `false` while loading or
 * after a failed read, so the ATS's own pages stay reachable whatever happens.
 */
export function useMyAcademyProfile(tenantId: string | undefined, userId: string | null | undefined) {
  const q = useAcademyProfile(tenantId, userId)
  return { inAcademy: inAcademy(q.data), loading: q.isLoading, query: q }
}

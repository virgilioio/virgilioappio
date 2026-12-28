// Which interview a candidate's booking link stands for (2026-12-28).
//
// A link is minted for one person's booking page (its short code) at one stage. A
// stage can hold several interviews with different people (Add interview on the
// Current stage card), so a link counts only the interviews with its own person:
// the hiring manager's interview doesn't make a second opinion's link read
// "already booked" or "expired". A link with no known person (a group link, or a
// short code that no longer resolves) counts every interview at the stage, as
// before.

export interface StageBookingLite {
  id: string
  scheduled_start: string
  scheduled_end: string
  interviewer_id: string | null
  booking_config_id: string | null
}

export interface LinkHost {
  userId: string | null
  configId: string | null
}

export function isHostsBooking(b: StageBookingLite, host: LinkHost | null): boolean {
  if (!host || (!host.userId && !host.configId)) return true
  if (host.userId && b.interviewer_id === host.userId) return true
  if (host.configId && b.booking_config_id === host.configId) return true
  return false
}

/**
 * The link's state from the stage's confirmed interviews (any order):
 * - an interview with its person still ahead → that interview (the page shows it
 *   with Reschedule and Cancel);
 * - its person's latest interview is over and the link was made before it ended →
 *   expired (the original invite was used);
 * - otherwise the link books a new interview.
 */
export function linkBookingState<B extends StageBookingLite>(
  bookings: B[],
  host: LinkHost | null,
  tokenCreatedAt: string | null,
  now: number = Date.now(),
): { existing: B | null; expired: boolean } {
  const mine = bookings
    .filter((b) => isHostsBooking(b, host))
    .sort((a, b) => Date.parse(b.scheduled_start) - Date.parse(a.scheduled_start))
  const latest = mine[0]
  if (!latest) return { existing: null, expired: false }
  const end = Date.parse(latest.scheduled_end)
  if (Number.isFinite(end) && end < now) {
    const created = tokenCreatedAt ? Date.parse(tokenCreatedAt) : NaN
    // A link made after that interview ended is a deliberate new invite.
    return { existing: null, expired: !Number.isFinite(created) || created <= end }
  }
  return { existing: latest, expired: false }
}

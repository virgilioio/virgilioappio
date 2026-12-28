import { describe, expect, it } from 'vitest'
import { linkBookingState, isHostsBooking, type StageBookingLite } from '../../../supabase/functions/_shared/bookingTokenMatch'

const NOW = Date.parse('2026-12-28T12:00:00Z')
const hm = { userId: 'hm', configId: 'cfg-hm' }
const second = { userId: 'second', configId: 'cfg-second' }

function booking(id: string, who: string, start: string, end: string, config: string | null = null): StageBookingLite {
  return { id, interviewer_id: who, booking_config_id: config, scheduled_start: start, scheduled_end: end }
}

const pastHm = booking('b1', 'hm', '2026-12-22T16:00:00Z', '2026-12-22T16:30:00Z', 'cfg-hm')
const futureHm = booking('b2', 'hm', '2027-01-04T16:00:00Z', '2027-01-04T16:30:00Z', 'cfg-hm')
const futureSecond = booking('b3', 'second', '2027-01-05T10:00:00Z', '2027-01-05T10:45:00Z', 'cfg-second')

describe('linkBookingState', () => {
  it("doesn't count another person's interview at the stage", () => {
    expect(linkBookingState([futureHm], second, '2026-12-27T10:00:00Z', NOW)).toEqual({ existing: null, expired: false })
  })

  it("isn't expired by another person's past interview", () => {
    expect(linkBookingState([pastHm], second, '2026-12-20T10:00:00Z', NOW)).toEqual({ existing: null, expired: false })
  })

  it("shows the link's own upcoming interview", () => {
    expect(linkBookingState([futureHm, futureSecond], second, '2026-12-27T10:00:00Z', NOW).existing?.id).toBe('b3')
    expect(linkBookingState([futureHm, futureSecond], hm, '2026-12-27T10:00:00Z', NOW).existing?.id).toBe('b2')
  })

  it("expires the original invite once its own interview is over", () => {
    expect(linkBookingState([pastHm], hm, '2026-12-20T10:00:00Z', NOW)).toEqual({ existing: null, expired: true })
    // A link made after that interview ended is a new invite.
    expect(linkBookingState([pastHm], hm, '2026-12-23T10:00:00Z', NOW)).toEqual({ existing: null, expired: false })
  })

  it('counts every interview when the link has no known person (group links)', () => {
    expect(linkBookingState([futureHm], null, null, NOW).existing?.id).toBe('b2')
    expect(linkBookingState([pastHm], { userId: null, configId: null }, null, NOW).expired).toBe(true)
  })

  it('matches by booking page when the interviewer differs', () => {
    const viaConfig = booking('b4', 'someone-else', '2027-01-06T10:00:00Z', '2027-01-06T10:30:00Z', 'cfg-second')
    expect(isHostsBooking(viaConfig, second)).toBe(true)
    expect(isHostsBooking(viaConfig, hm)).toBe(false)
  })
})

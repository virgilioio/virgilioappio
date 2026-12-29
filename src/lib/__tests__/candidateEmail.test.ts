import { describe, expect, it, vi } from 'vitest'

const update = vi.fn()
vi.mock('@/lib/supabaseClient', () => ({
  supabase: { from: () => ({ update: (row: unknown) => ({ eq: (_: string, id: string) => ({ select: () => update(row, id) }) }) }) },
}))

import { emailProblem, noEmailFoundText, saveCandidateEmail, usableEmail } from '@/lib/candidateEmail'
import { generateICS } from '@/utils/icsGenerator'
import { interviewerEventText } from '../../../supabase/functions/_shared/customerInvite'

describe('an address that can be written to', () => {
  it('trims a good one and gives nothing for a bad or missing one', () => {
    expect(usableEmail(' sam@example.com ')).toBe('sam@example.com')
    for (const bad of ['', null, undefined, 'sam', 'sam@', 'n/a']) expect(usableEmail(bad)).toBe('')
  })
  it('says what is wrong', () => {
    expect(emailProblem('  ')).toBe('Type their email address.')
    expect(emailProblem('sam@')).toMatch(/isn.t a valid email address/)
    expect(emailProblem('sam@example.com')).toBeNull()
  })
})

describe('saving it to the profile', () => {
  it('saves the trimmed address', async () => {
    update.mockResolvedValueOnce({ data: [{ id: 'c' }], error: null })
    expect(await saveCandidateEmail('c', ' sam@example.com ')).toBeNull()
    expect(update).toHaveBeenLastCalledWith({ email: 'sam@example.com' }, 'c')
  })
  it('never reads a refusal as saved, and never shows the server text', async () => {
    update.mockResolvedValueOnce({ data: [], error: null })
    expect(await saveCandidateEmail('c', 'sam@example.com')).toMatch(/can.t edit this candidate/)
    update.mockResolvedValueOnce({ data: null, error: { code: '23505', message: 'duplicate key' } })
    expect(await saveCandidateEmail('c', 'sam@example.com')).toMatch(/already has that email/)
    update.mockResolvedValueOnce({ data: null, error: { code: 'XX000', message: 'boom' } })
    expect(await saveCandidateEmail('c', 'sam@example.com')).toMatch(/Couldn.t save the email/)
  })
})

describe('a LinkedIn lookup without an email', () => {
  it('says whether a credit went', () => {
    expect(noEmailFoundText({ results: [{ candidate_id: 'c', success: false, error: 'no_match' }], credits_used: 0 })).toMatch(/no credit used/)
    expect(noEmailFoundText({ results: [{ candidate_id: 'c', success: true, found: { title: true } }], credits_used: 1 })).toBe('No email found. Type it if you have it.')
  })
  it('tells a failure from an answer', () => {
    expect(noEmailFoundText({ results: [{ candidate_id: 'c', success: false, error: 'lookup_failed' }] })).toMatch(/Try again/)
    expect(noEmailFoundText({ error_code: 'CREDITS_EXHAUSTED', cycle_end: '2027-01-19T00:00:00Z' })).toBe('No credits left until Jan 19.')
  })
})

describe('an interview booked without their email', () => {
  it('leaves the email line out of the calendar event', () => {
    const e = { isMeeting: false, candidateName: 'Sam Rivera', candidatePhone: '+1 555 0100', shared: false }
    expect(interviewerEventText({ ...e, candidateEmail: '' })).toContain('Name: Sam Rivera\nPhone: +1 555 0100')
    expect(interviewerEventText({ ...e, candidateEmail: 'sam@example.com' })).toContain('\nEmail: sam@example.com\nPhone:')
  })
  it('lists no empty attendee in the calendar file', () => {
    const at = new Date('2027-01-05T15:00:00Z')
    const ics = (attendeeEmail: string) =>
      atob(generateICS({
        uid: 'u', summary: 's', description: 'd', location: 'l', startTime: at, endTime: at, organizerEmail: 'maya@example.com',
        organizerName: 'Maya', attendeeEmail, attendeeName: 'Sam', status: 'CONFIRMED', method: 'REQUEST',
      }))
    expect(ics('')).not.toContain('ATTENDEE')
    expect(ics('sam@example.com')).toContain('mailto:sam@example.com')
  })
})

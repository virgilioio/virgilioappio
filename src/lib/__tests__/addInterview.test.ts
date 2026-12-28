import { describe, expect, it } from 'vitest'
import { matchesName, orderPeople, personLine, withInterviews, type InterviewPerson } from '../addInterview'

const NOW = Date.parse('2026-12-28T12:00:00Z')

function person(userId: string, name: string, over: Partial<InterviewPerson> = {}): InterviewPerson {
  return { userId, name, email: null, avatarUrl: null, seat: 'interviewer', onStage: false, hasBookingPage: true, ...over }
}

const hm = person('hm', 'Maya Okafor', { seat: 'hiring_manager', onStage: true })
const rec = person('rec', 'Lena Ruiz', { seat: 'recruiter' })
const intv = person('intv', 'Tomás Herrera', { seat: 'interviewer' })
const noPage = person('nop', 'Ana Silva', { seat: 'interviewer', hasBookingPage: false })
const outside = person('out', 'Jon Bell', { seat: null })

const interviews = [
  { scheduled_start: '2026-12-22T16:00:00Z', interviewers: [{ user_id: 'hm' }] },
  { scheduled_start: '2027-01-05T10:00:00Z', interviewers: [{ user_id: 'intv' }] },
]

describe('withInterviews', () => {
  it('notes who already met the candidate at the stage, and who is booked', () => {
    const rows = withInterviews([hm, intv, rec], interviews, NOW)
    expect(rows.find((r) => r.userId === 'hm')).toMatchObject({ interviewedAt: '2026-12-22T16:00:00Z', upcomingAt: null })
    expect(rows.find((r) => r.userId === 'intv')).toMatchObject({ interviewedAt: null, upcomingAt: '2027-01-05T10:00:00Z' })
    expect(rows.find((r) => r.userId === 'rec')).toMatchObject({ interviewedAt: null, upcomingAt: null })
  })
})

describe('orderPeople', () => {
  it("puts the team's people who haven't met the candidate first, then those who have, then no booking page, then outsiders", () => {
    const rows = orderPeople(withInterviews([outside, noPage, hm, intv, rec], interviews, NOW))
    expect(rows.map((r) => r.userId)).toEqual(['rec', 'hm', 'intv', 'nop', 'out'])
  })
})

describe('personLine', () => {
  it('says the seat, the stage, the interview and a missing booking page', () => {
    const [h, i, n, o] = withInterviews([hm, intv, noPage, outside], interviews, NOW)
    expect(personLine(h)).toMatch(/^Hiring manager · Interviews at this stage · Interviewed /)
    expect(personLine(i)).toMatch(/^Interviewer · Interview /)
    expect(personLine(n)).toBe('Interviewer · No booking page yet')
    expect(personLine(o)).toBe('Not on this job')
  })
})

describe('matchesName', () => {
  it('matches any word, without accents', () => {
    expect(matchesName('Tomás Herrera', 'tomas')).toBe(true)
    expect(matchesName('Tomás Herrera', 'her')).toBe(true)
    expect(matchesName('Tomás Herrera', 'xyz')).toBe(false)
    expect(matchesName('Tomás Herrera', '  ')).toBe(true)
  })
})

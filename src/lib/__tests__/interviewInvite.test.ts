import { describe, expect, it } from 'vitest'
import {
  candidateEventText, candidateInviteHtml, cleanFiles, inviteSubject, reminderApplies, type CandidateInvite,
} from '../../../supabase/functions/_shared/interviewInvite.ts'
import { reminderMessage, type ReminderRow } from '../../../supabase/functions/interview-reminders/message.ts'
import { addFiles, withoutClash } from '../interviewInvite'

const base: CandidateInvite = {
  candidateName: 'Sam Rivera', headline: 'Screening - Designer', hosts: ['Maya Okafor'],
  start: '2026-12-29T19:00:00Z', timeZone: 'America/Mexico_City', minutes: 30,
  place: { kind: 'meet', url: 'https://meet.google.com/abc' }, googleInvite: true,
}

describe('the invitation email', () => {
  it('has the candidate, the time in their zone, who and where', () => {
    const html = candidateInviteHtml(base)
    expect(html).toContain('Sam Rivera')
    expect(html).toContain('Tuesday, December 29, 2026 at 1:00 PM CST')
    expect(html).toContain('Maya Okafor')
    expect(html).toContain('href="https://meet.google.com/abc"')
    expect(html).not.toContain('note from')
    expect(html).not.toContain('Your notes')
  })
  it('names who wrote the note, escapes it and keeps its lines', () => {
    const html = candidateInviteHtml({ ...base, note: 'Hi <b>\nBring a deck', noteFrom: 'Lena Ruiz' })
    expect(html).toContain('A note from Lena Ruiz:')
    expect(html).toContain('Hi &lt;b&gt;<br/>Bring a deck')
    expect(candidateInviteHtml({ ...base, note: 'Mine' })).toContain('Your notes:')
  })
  it('says how the calendar invite comes', () => {
    expect(candidateInviteHtml(base)).toContain('separate calendar invitation')
    expect(candidateInviteHtml({ ...base, googleInvite: false })).toContain('attached to this email')
  })
  it('takes your subject on one line, or its own', () => {
    expect(inviteSubject(base)).toBe('Your Interview is Confirmed: Screening - Designer')
    expect(inviteSubject(base, ' Hello\r\nBcc: x@y.z ')).toBe('Hello Bcc: x@y.z')
    expect(inviteSubject(base, '  ')).toBe('Your Interview is Confirmed: Screening - Designer')
  })
  it('writes the calendar text without a link before there is one', () => {
    expect(candidateEventText({ hosts: ['A', 'B'], place: { kind: 'meet' }, note: 'Hi' }))
      .toBe('You have an interview scheduled with A & B.\n\nJoin via Google Meet\n\nAdditional information:\nHi')
  })
})

describe('files', () => {
  it('keeps real ones with safe names', () => {
    expect(cleanFiles([
      { filename: 'a"\r\nX: b.pdf', content: 'QUJD', content_type: 'application/pdf' },
      { filename: 'bad', content: 'no base64!', content_type: 'text/plain' },
      { filename: '', content: 'QUJD', content_type: 'x\r\ny' },
    ])).toEqual([
      { filename: 'a X: b.pdf', content: 'QUJD', content_type: 'application/pdf' },
      { filename: 'file', content: 'QUJD', content_type: 'application/octet-stream' },
    ])
    expect(cleanFiles('x')).toEqual([])
  })
  it('stops at 10 MB and says which one', () => {
    const f = (name: string, mb: number) => ({ name, size: mb * 1024 * 1024 }) as File
    const r = addFiles([f('a', 6)], [f('big', 5), f('c', 1)])
    expect(r.files.map((x) => x.name)).toEqual(['a', 'c'])
    expect(r.problem).toContain('big')
  })
})

describe('the clash line', () => {
  it('comes off an older note, and nothing else does', () => {
    expect(withoutClash("See you.\n\nOverlaps Maya's Client review")).toBe('See you.')
    expect(withoutClash("Overlaps Maya's Lunch and Theo's Standup")).toBe('')
    expect(withoutClash('This role overlaps with sales.')).toBe('This role overlaps with sales.')
    expect(withoutClash(null)).toBe('')
  })
})

describe('the reminder', () => {
  it('needs more than a day', () => {
    const now = Date.parse('2026-12-28T00:00:00Z')
    expect(reminderApplies('2026-12-29T01:00:00Z', now)).toBe(false)
    expect(reminderApplies('2026-12-29T02:00:00Z', now)).toBe(true)
    expect(reminderApplies('', now)).toBe(false)
  })
  const row: ReminderRow = {
    booking_id: 'b', recipient: 'candidate', to_email: 's@example.com', to_name: 'Sam Rivera', time_zone: 'Nope/Zone',
    candidate_name: 'Sam Rivera', headline: 'Screening - Designer', starts_at: base.start, minutes: 30, meet_link: null,
    location: '228 Park Ave', lead_email: 'm@example.com', hosts: ['Maya Okafor', 'Theo Brandt'], others: ['Theo Brandt'],
    job_id: 'j', candidate_id: 'c',
  }
  it('reads for the candidate, and for an interviewer with a link', () => {
    const c = reminderMessage(row, 'https://app.gogio.io')
    expect(c.subject).toBe('Reminder: Screening - Designer, Tuesday, December 29, 2026 at 7:00 PM UTC')
    expect(c.html).toContain('228 Park Ave')
    expect(c.html).not.toContain('/jobs/')
    const i = reminderMessage({ ...row, recipient: 'u1', to_name: 'Maya', time_zone: 'Europe/London' }, 'https://app.gogio.io')
    expect(i.html).toContain('https://app.gogio.io/jobs/j/candidates/c')
    expect(i.html).toContain('Theo Brandt')
  })
})

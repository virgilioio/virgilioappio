import { describe, expect, it } from 'vitest'
import { clientPeopleList, contactClock, matchesPerson, startFrom, type ClientContact } from '@/lib/clientContacts'
import { mergeSales } from '../../../supabase/functions/client-contacts/merge'
import { customerInvite, customerZone, interviewerEventText } from '../../../supabase/functions/_shared/customerInvite'
import { customersFrom, outsiders } from '../../../supabase/functions/_shared/bookingPeople'
import { reminderMessage, type ReminderRow } from '../../../supabase/functions/interview-reminders/message'

const saved = (o: Partial<ClientContact & { archived_at: string | null }> = {}) => ({
  id: 'c1', name: 'Dana Whitfield', title: 'VP Sales', email: 'dana@example.com', country: 'United States', region: 'New York',
  city: 'New York', time_zone: 'America/New_York', sales_contact_id: null as string | null, archived_at: null as string | null, ...o,
})
const sales = (id: string, email: string, name = 'Someone') => ({ id, email, name, title: null })

describe('one list from Gio ATS and Gio Sales', () => {
  it('treats the same email as one person and remembers the link', () => {
    const r = mergeSales([saved()], [sales('s1', 'Dana@Example.com'), sales('s2', 'omar@example.com', 'Omar')])
    expect(r.contacts).toHaveLength(1)
    expect(r.contacts[0].sales_contact_id).toBe('s1')
    expect(r.links).toEqual([{ id: 'c1', sales_contact_id: 's1' }])
    expect(r.sales.map((p) => p.id)).toEqual(['s2'])
  })
  it('keeps one person after the email was corrected here', () => {
    const r = mergeSales([saved({ sales_contact_id: 's1', email: 'new@example.com' })], [sales('s1', 'old@example.com')])
    expect(r.sales).toEqual([])
    expect(r.contacts[0].email).toBe('new@example.com')
  })
  it('leaves out someone removed here, and people without a usable email', () => {
    const r = mergeSales([saved({ archived_at: '2026-01-01' })], [sales('s1', 'dana@example.com'), sales('s3', 'none')])
    expect(r).toMatchObject({ contacts: [], sales: [], links: [] })
  })
})

describe('the picker', () => {
  const people = { contacts: [saved()], sales: [sales('s2', 'alma@example.com', 'Álma Núñez')], sales_reached: true }
  it('lists by name without anyone already on the interview', () => {
    expect(clientPeopleList(people, []).map((p) => p.kind)).toEqual(['sales', 'saved'])
    expect(clientPeopleList(people, ['DANA@example.com'])).toHaveLength(1)
  })
  it('matches names without accents, titles and emails', () => {
    const [alma, dana] = clientPeopleList(people, [])
    expect(matchesPerson(alma, 'nunez al')).toBe(true)
    expect(matchesPerson(dana, 'whit vp')).toBe(true)
    expect(matchesPerson(dana, 'dana@ex')).toBe(true)
    expect(matchesPerson(dana, 'omar')).toBe(false)
  })
  it('says where they are and their time', () => {
    expect(contactClock(saved(), new Date('2026-12-28T18:20:00Z'))).toBe('New York \u00b7 1:20 PM')
  })
  it('puts what was typed in the right field', () => {
    expect(startFrom(' Dana W ')).toEqual({ name: 'Dana W', email: '' })
    expect(startFrom('Dana@Example.com')).toEqual({ name: '', email: 'dana@example.com' })
  })
})

describe('what a customer reads', () => {
  const base = {
    recipientName: 'Dana', candidateName: 'Sam <b>Rivera</b>', headline: 'Interview - Designer', others: ['Maya Okafor'],
    start: '2026-12-28T18:20:00Z', timeZone: 'America/New_York', minutes: 30, place: { kind: 'meet' as const, url: 'https://meet.google.com/x' },
  }
  it('is in their own time zone, by name, with the candidate escaped', () => {
    const m = customerInvite({ ...base, role: 'interviewer' })
    expect(m.subject).toContain('You\'re interviewing')
    expect(m.html).toContain('1:20')
    expect(m.html).toContain('Maya Okafor')
    expect(m.html).not.toContain('<b>Rivera')
  })
  it('falls back when a zone is missing or wrong', () => {
    expect(customerZone('Mars/Base', 'America/Chicago')).toBe('America/Chicago')
    expect(customerZone(null, 'nope')).toBe('UTC')
  })
  it('the shared calendar event hides contact details, the scorecard and the note-taker', () => {
    const e = { isMeeting: false, candidateName: 'Sam', candidateEmail: 'sam@example.com', candidatePhone: '555', scorecardUrl: 'https://x/score', transcriptEmail: 'int_1@ingest' }
    const shared = interviewerEventText({ ...e, shared: true })
    for (const secret of ['sam@example.com', '555', 'x/score', 'int_1']) expect(shared).not.toContain(secret)
    const own = interviewerEventText({ ...e, shared: false })
    for (const part of ['sam@example.com', '555', 'x/score', 'int_1']) expect(own).toContain(part)
  })
  it('the reminder has no link into Gio for a customer', () => {
    const row: ReminderRow = {
      booking_id: 'b', recipient: 'contact:dana@example.com', to_email: 'dana@example.com', to_name: 'Dana', time_zone: 'America/New_York',
      candidate_name: 'Sam', headline: 'Interview', starts_at: base.start, minutes: 30, meet_link: null, location: null, lead_email: null,
      hosts: ['Maya', 'Dana'], others: ['Maya'], job_id: 'j', candidate_id: 'c',
    }
    expect(reminderMessage(row, 'https://app').html).not.toContain('/jobs/j')
    expect(reminderMessage({ ...row, recipient: 'user' }, 'https://app').html).toContain('/jobs/j')
  })
})

describe('who counts', () => {
  const ID = '11111111-1111-4111-8111-111111111111'
  // The query builder's calls, answered from rows filtered by eq and in.
  const fake = (tables: Record<string, Record<string, unknown>[]>) => ({
    from(t: string) {
      let rows = tables[t] ?? []
      const q = {
        select: () => q,
        eq: (k: string, v: unknown) => { rows = rows.filter((r) => r[k] === v); return q },
        in: (k: string, v: unknown[]) => { rows = rows.filter((r) => v.includes(r[k])); return q },
        maybeSingle: async () => ({ data: rows[0] ?? null }),
        then: (ok: (r: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(ok),
      }
      return q
    },
  })
  const jobs = [{ id: 'j', organization_id: 'cl', organizations: { name: 'Northwind' } }]
  it('only people of the job\u2019s own client', async () => {
    const mine = fake({ jobs, client_contacts: [{ id: ID, organization_id: 'cl', name: 'Dana', email: 'Dana@example.com', time_zone: 'UTC' }] })
    expect(await customersFrom(mine, [{ contact_id: ID, role: 'interviewer' }], 'j')).toEqual([
      { contact_id: ID, email: 'dana@example.com', name: 'Dana', company: 'Northwind', time_zone: 'UTC', role: 'interviewer' },
    ])
    const other = fake({ jobs, client_contacts: [{ id: ID, organization_id: 'else', name: 'Dana', email: 'd@example.com' }] })
    await expect(customersFrom(other, [{ contact_id: ID, role: 'guest' }], 'j')).rejects.toThrow(/no longer saved/)
    expect(await customersFrom(mine, 'nonsense', 'j')).toEqual([])
  })
  it('a guest is outside unless they are the workspace\u2019s own', async () => {
    const db = fake({
      profiles: [{ user_id: 'lena', email: 'lena@v.example' }, { user_id: 'ext', email: 'ext@c.example' }],
      members: [
        { user_id: 'host', tenant_id: 't', user_type: 'member', user_status: 'active' },
        { user_id: 'lena', tenant_id: 't', user_type: 'member', user_status: 'active' },
        { user_id: 'ext', tenant_id: 't', user_type: 'external', user_status: 'active' },
      ],
    })
    expect([...(await outsiders(db, ['lena@v.example', 'ext@c.example', 'dana@example.com'], 'host'))]).toEqual(['ext@c.example', 'dana@example.com'])
  })
})

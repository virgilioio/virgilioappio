import { describe, expect, it } from 'vitest'
import { academyHireInFlight, academyHireLine, academyJoiningUrl, academySendHint, academySendMessage, academySetup, academySetupStatus, academySetupUpdated, readAcademyHireView } from '../academyHire'

const sent = { internal: true, can_send: true, sent_at: '2026-12-14T10:00:00Z', sent_by: 'u1', sent_count: 1 }

describe('Send to Gio Academy', () => {
  it('reads the view, with nothing for what the database left out', () => {
    expect(readAcademyHireView(null)).toBeNull()
    const v = readAcademyHireView({ internal: false, can_send: false })!
    expect(v).toMatchObject({ internal: false, canSend: false, sentAt: null, sentCount: 0, joinedAt: null, employeeCode: null })
  })

  it('says nothing before a send and on a client job', () => {
    expect(academyHireLine(readAcademyHireView({ internal: true, can_send: true }))).toBeNull()
    expect(academyHireLine(readAcademyHireView({ internal: false, can_send: false }))).toBeNull()
    expect(academyHireLine(null)).toBeNull()
  })

  it('follows the hire from sent to joined', () => {
    const v = readAcademyHireView(sent)
    expect(academyHireLine(v)).toBe('Sent to Gio Academy · Joining')
    expect(academyHireInFlight(v)).toBe(true)
    const delivered = readAcademyHireView({ ...sent, delivered_at: '2026-12-14T10:00:05Z' })
    expect(academyHireLine(delivered)).toBe('Sent to Gio Academy · Joining')
    expect(academyHireInFlight(delivered)).toBe(false)
    const joined = readAcademyHireView({ ...sent, delivered_at: '2026-12-14T10:00:05Z', joined_at: '2026-12-15T09:00:00Z', employee_code: 'VA-7K3P' })
    expect(academyHireLine(joined)).toBe('In Gio Academy · VA-7K3P')
    expect(academyHireInFlight(joined)).toBe(false)
    expect(academyHireLine(readAcademyHireView({ ...sent, joined_at: '2026-12-15T09:00:00Z' }))).toBe('In Gio Academy')
  })

  it('says when Gio Academy could not be reached, until it is', () => {
    const failing = readAcademyHireView({ ...sent, last_error: 'HTTP 500', attempts: 2 })
    expect(academyHireLine(failing)).toBe('Couldn’t reach Gio Academy yet · retrying')
    expect(academyHireInFlight(failing)).toBe(true)
    const recovered = readAcademyHireView({ ...sent, delivered_at: '2026-12-14T11:00:00Z', attempts: 3 })
    expect(academyHireLine(recovered)).toBe('Sent to Gio Academy · Joining')
  })

  it('hints the menu with when it was sent', () => {
    expect(academySendHint(readAcademyHireView({ internal: true, can_send: true }))).toBeUndefined()
    expect(academySendHint(readAcademyHireView(sent))).toMatch(/^Sent Dec 14$/)
    expect(academySendHint(readAcademyHireView({ ...sent, joined_at: '2026-12-15T09:00:00Z' }))).toBe('In Gio Academy')
  })

  it("shows the database's reason for a refusal and never the server's text", () => {
    expect(academySendMessage({ code: 'GAC03', message: 'x' })).toBe('Only hires on Virgilio’s own jobs go to Gio Academy.')
    expect(academySendMessage({ code: '42501', message: 'permission denied' })).toBe('Only admins and the job’s Recruiter send a hire to Gio Academy.')
    expect(academySendMessage({ code: 'GAC02' })).toBe('Mark them hired first.')
    expect(academySendMessage({ code: '23505', message: 'duplicate key' })).toBe('Couldn’t send to Gio Academy.')
    expect(academySendMessage(new Error('boom'))).toBe('Couldn’t send to Gio Academy.')
  })

  it('reads the setup plan once Academy has said where it stands', () => {
    expect(academySetup(readAcademyHireView(sent))).toBeNull()
    const v = readAcademyHireView({ ...sent, delivered_at: '2026-12-14T10:00:05Z', setup_done: 4, setup_total: 7, setup_next: 'Create Virgilio email', setup_at: '2026-12-14T12:00:00Z' })!
    expect(v).toMatchObject({ setupDone: 4, setupTotal: 7, setupNext: 'Create Virgilio email', setupAt: '2026-12-14T12:00:00Z' })
    expect(academySetup(v)).toEqual({ done: 4, total: 7, next: 'Create Virgilio email', allDone: false })
    expect(academyHireLine(v)).toBe('Setup in Gio Academy · 4 of 7')
    // Joined while items are still open: the count wins, the code waits for the tab.
    expect(academyHireLine(readAcademyHireView({ ...sent, setup_done: 4, setup_total: 7, joined_at: '2026-12-15T09:00:00Z', employee_code: 'VA-7K3P' }))).toBe('Setup in Gio Academy · 4 of 7')
    // All done, not signed in yet.
    const done = readAcademyHireView({ ...sent, delivered_at: '2026-12-14T10:00:05Z', setup_done: 7, setup_total: 7 })
    expect(academySetup(done)).toEqual({ done: 7, total: 7, next: null, allDone: true })
    expect(academyHireLine(done)).toBe('Set up in Gio Academy · Joining')
    expect(academyHireLine(readAcademyHireView({ ...sent, setup_done: 7, setup_total: 7, joined_at: '2026-12-15T09:00:00Z', employee_code: 'VA-7K3P' }))).toBe('In Gio Academy · VA-7K3P')
    // A plan with no items yet says nothing; a count over the total is capped; never below 0.
    expect(academySetup(readAcademyHireView({ ...sent, setup_done: 0, setup_total: 0 }))).toBeNull()
    expect(academySetup(readAcademyHireView({ ...sent, setup_done: 9, setup_total: 7 }))?.done).toBe(7)
    expect(academySetup(readAcademyHireView({ ...sent, setup_done: -1, setup_total: 7 }))?.done).toBe(0)
    // A send still failing says so before anything else.
    expect(academyHireLine(readAcademyHireView({ ...sent, last_error: 'HTTP 500', setup_done: 4, setup_total: 7 }))).toBe('Couldn’t reach Gio Academy yet · retrying')
  })

  it('says when Academy last spoke', () => {
    expect(academySetupUpdated(readAcademyHireView(sent))).toBeNull()
    const now = new Date('2026-12-14T12:30:00Z')
    expect(academySetupUpdated(readAcademyHireView({ ...sent, setup_at: '2026-12-14T12:29:40Z' }), now)).toBe('Updated just now')
    expect(academySetupUpdated(readAcademyHireView({ ...sent, setup_at: '2026-12-14T12:00:00Z' }), now)).toBe('Updated 30 minutes ago')
    expect(academySetupUpdated(readAcademyHireView({ ...sent, setup_at: 'nope' }), now)).toBeNull()
  })

  it("fills the hired section's Onboarding column from the academy_hires row", () => {
    const row = { sent_at: '2026-12-14T10:00:00Z', joined_at: null, employee_code: null, setup_done: null, setup_total: null, setup_next: null }
    expect(academySetupStatus(false, row)).toBeNull()
    expect(academySetupStatus(true, null)).toEqual({ label: 'Not sent to Gio Academy', tone: 'amber', done: false, note: 'Send them from the profile' })
    expect(academySetupStatus(true, row)).toEqual({ label: 'Sent to Gio Academy', tone: 'amber', done: false, note: 'Setting up their record' })
    expect(academySetupStatus(true, { ...row, setup_done: 4, setup_total: 7, setup_next: 'Hardware' })).toEqual({ label: 'Setup · 4 of 7', tone: 'amber', done: false, note: 'Next: Hardware' })
    expect(academySetupStatus(true, { ...row, setup_done: 4, setup_total: 7, joined_at: '2026-12-15T09:00:00Z', employee_code: 'VA-7K3P' })).toEqual({ label: 'Setup · 4 of 7', tone: 'amber', done: false, note: 'In Gio Academy · VA-7K3P' })
    expect(academySetupStatus(true, { ...row, setup_done: 7, setup_total: 7 })).toEqual({ label: 'Ready to start', tone: 'green', done: true, note: 'All 7 setup items done' })
    expect(academySetupStatus(true, { ...row, setup_done: 7, setup_total: 7, joined_at: '2026-12-15T09:00:00Z', employee_code: 'VA-7K3P' })).toEqual({ label: 'Ready to start', tone: 'green', done: true, note: 'In Gio Academy · VA-7K3P' })
    expect(academySetupStatus(true, { ...row, joined_at: '2026-12-15T09:00:00Z' })).toEqual({ label: 'In Gio Academy', tone: 'green', done: true, note: 'No setup plan yet' })
  })

  it('opens Gio Academy on People', () => {
    expect(academyJoiningUrl()).toBe('https://academy.gogio.io/people')
  })
})

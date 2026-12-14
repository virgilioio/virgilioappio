import { describe, expect, it } from 'vitest'
import { academyHireInFlight, academyHireLine, academySendHint, academySendMessage, readAcademyHireView } from '../academyHire'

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
})

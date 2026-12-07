import { describe, expect, it } from 'vitest'
import { rejectionScheduleIds, rejectionSendBody } from '../rejectionEmail'
import { FILLED_WHEN_SENT, previewPerson, previewReviewEmail, reviewEmailValues, type ReviewEmailContext } from '../reviewEmail'

const ctx: ReviewEmailContext = {
  job: { title: 'Head of Marketing', department: 'Marketing', location: 'Remote', salaryRange: '', clientName: 'Acme', workspaceName: 'Virgilio' },
  sender: { firstName: 'Rita', lastName: 'Recruiter', email: 'rita@example.com', title: '', phone: '', linkedin: '' },
  fromEmail: 'rita@example.com',
}

describe('the Reject dialog sends one way (2026-12-07)', () => {
  const template = { subject: 'Your application for {{job.title}}', bodyHtml: '<p>Hi {{candidate.first_name}}, thanks for {{stage.name}}.</p>' }

  it('sends the template as written, for send-user-email to fill', () => {
    const body = rejectionSendBody({ fromEmail: 'rita@example.com', to: ['priya@example.com'], ...template, candidateId: 'c1', jobId: 'j1', stageId: 's1', associationId: 'a1' })
    expect(body.subject).toBe(template.subject)
    expect(body.body_html).toBe(template.bodyHtml)
    expect(body.body_text).toBe('Hi {{candidate.first_name}}, thanks for {{stage.name}}.')
    expect(body).toMatchObject({ candidate_id: 'c1', job_id: 'j1', jhs_id: 's1', association_id: 'a1' })
  })

  it('leaves out an empty stage instead of sending null', () => {
    const body = rejectionSendBody({ fromEmail: 'rita@example.com', to: ['priya@example.com'], ...template, candidateId: 'c1', jobId: 'j1', stageId: null, associationId: 'a1' })
    expect('jhs_id' in body).toBe(false)
    expect(rejectionScheduleIds({ candidateId: 'c1', jobId: 'j1', stageId: '', associationId: 'a1' })).toEqual({ candidate_id: 'c1', job_id: 'j1', jhs_id: null, association_id: 'a1' })
  })
})

describe('the Reject dialog preview', () => {
  const person = previewPerson({
    id: 'a1',
    candidate_id: 'c1',
    candidates: { candidate_name: ' Priya Raman ', email: 'priya@example.com', phone: null, location_city: null, location_state: null, location_country: null },
    job_hiring_stages: { custom_stage_name: null, job_stages: { stage_name: 'Phone screen' } },
  })

  it('reads the person and names their stage as the sender does', () => {
    expect(person.candidateName).toBe('Priya Raman')
    expect(person.stageName).toBe('Phone screen')
    expect(previewPerson({ id: 'a2', candidate_id: 'c2', candidates: { candidate_name: '', email: ' ', phone: null, location_city: null, location_state: null, location_country: null }, job_hiring_stages: { custom_stage_name: 'Panel', job_stages: { stage_name: 'Interview' } } }))
      .toMatchObject({ candidateName: 'Unnamed candidate', email: null, stageName: 'Panel' })
  })

  it('fills the stage, marks booking links as filled when sent, and the rest empty', () => {
    const values = reviewEmailValues(ctx, person, person.stageName)
    const p = previewReviewEmail('Hi {{candidate.first_name}} ({{stage.name}}). Book: {{stage.booking_link}} {{job.salary_range}}', values, true, FILLED_WHEN_SENT)
    expect(p.out).toContain('Hi Priya (Phone screen).')
    expect(p.out).toContain('<span class="gio-var-later">Booking link for this stage</span>')
    expect(p.out).toContain('<span class="gio-var-empty">Job salary range</span>')
    expect(p.empty).toEqual(['Job salary range'])
    expect(p.pending).toEqual(['Booking link for this stage'])
  })

  it('keeps Application review as it was: without `later` a booking link is empty', () => {
    const values = reviewEmailValues(ctx, person, person.stageName)
    const p = previewReviewEmail('{{stage.booking_link}}', values, false)
    expect(p.empty).toEqual(['Booking link for this stage'])
    expect(p.pending).toEqual([])
  })
})

import { describe, expect, it } from 'vitest'
import {
  BRIEF_ACTIVE_LIMIT,
  briefLine,
  daysSince,
  descriptionText,
  renderJobBrief,
  roleWord,
  type JobBrief,
} from '../../../supabase/functions/_shared/jobContext'

const brief: JobBrief = {
  id: 'job-1',
  title: 'Head of Design',
  job_code: 'VG-7K3P',
  client: 'Clera',
  status: 'open',
  department: 'Product',
  description: 'Lead the design team.\n- Ship the design system',
  location: 'Mexico City',
  additional_locations: ['Remote'],
  work_mode: 'hybrid',
  employment_type: 'full_time',
  min_years: 6,
  max_years: null,
  salary_min: 80000,
  salary_max: 110000,
  currency: 'MXN',
  salary_period: 'monthly',
  skills: ['Figma', 'Design systems', 'Research'],
  skill_priorities: { Figma: 'must' },
  target_fill_date: '2027-01-31',
  created_at: null,
  openings_open: 2,
  openings_filled: 1,
  stages: [
    { id: 'st-1', name: 'Application Review', position: 1, entry: true, count: 1 },
    { id: 'st-2', name: 'Screening', position: 2, entry: false, count: 1 },
  ],
  candidates: [
    { id: 'c-1', name: 'Priya Raman', title: 'Head of Design', company: 'Clera', location: 'Guadalajara, Mexico', stage_id: 'st-1', stage_name: 'Application Review', status: 'active', fit: 78, days_in_stage: 3, has_email: true, has_linkedin: true },
    { id: 'c-2', name: 'Diego Vidrio', title: null, company: null, location: null, stage_id: 'st-2', stage_name: 'Screening', status: 'offer', fit: null, days_in_stage: null, has_email: false, has_linkedin: false },
  ],
  rejected: 4,
  hired: 1,
  offered: 1,
  team: [{ role: 'Recruiter', name: 'Allan Bravo' }],
}

describe('renderJobBrief', () => {
  const text = renderJobBrief(brief)

  it('names the job with its id, client and facts', () => {
    expect(text).toContain('JOB: Head of Design (VG-7K3P) for Clera | id job-1')
    expect(text).toContain('where Mexico City / Remote (hybrid)')
    expect(text).toContain('pay MXN 80000-110000 per month')
    expect(text).toContain('6-? years')
    expect(text).toContain('openings 2 open, 1 filled')
    expect(text).toContain('target hire 2027-01-31')
  })

  it('splits must-have skills from the rest and lists the team', () => {
    expect(text).toContain('must-have skills: Figma')
    expect(text).toContain('other skills: Design systems, Research')
    expect(text).toContain('team: Allan Bravo (Recruiter)')
  })

  it('lists the plan with the entry stage and stage ids', () => {
    expect(text).toContain('1. Application Review (entry) | 1 in stage | stage id st-1')
    expect(text).toContain('2. Screening | 1 in stage | stage id st-2')
  })

  it('groups the pipeline by stage with Gio Fit, days and candidate ids', () => {
    expect(text).toContain('PIPELINE: 2 active (1 at offer) | 1 hired | 4 rejected')
    expect(text).toContain('  Application Review:\n    - Priya Raman | Head of Design @ Clera | Guadalajara, Mexico | Gio Fit 78 | 3d in stage | has email/linkedin | candidate id c-1')
    expect(text).toContain('  Screening:\n    - Diego Vidrio | no Gio Fit yet | offer | candidate id c-2')
  })

  it('indents the description under the job', () => {
    expect(text).toContain('  description:\n    Lead the design team.\n    - Ship the design system')
  })

  it('counts the active candidates past the limit instead of listing them', () => {
    const many = Array.from({ length: BRIEF_ACTIVE_LIMIT + 5 }, (_, i) => ({ ...brief.candidates[0], id: `c-${i}`, name: `Person ${i}` }))
    const t = renderJobBrief({ ...brief, candidates: many }, 100_000)
    expect(t).toContain(`... and 5 more active candidates`)
    expect(t).not.toContain(`Person ${BRIEF_ACTIVE_LIMIT + 1} |`)
  })

  it('cuts at the cap', () => {
    const t = renderJobBrief(brief, 200)
    expect(t.length).toBeLessThan(220)
    expect(t.endsWith('... [cut]')).toBe(true)
  })

  it('says when there are no stages or candidates', () => {
    const t = renderJobBrief({ ...brief, stages: [], candidates: [], offered: 0, hired: 0, rejected: 0 })
    expect(t).not.toContain('PLAN')
    expect(t).toContain('PIPELINE: 0 active | 0 hired | 0 rejected')
  })
})

describe('helpers', () => {
  it('descriptionText strips the HTML and keeps the lines', () => {
    expect(descriptionText('<p>Lead the team.</p><ul><li>Ship &amp; learn</li><li>Hire</li></ul>')).toBe('Lead the team.\n- Ship & learn\n- Hire')
    expect(descriptionText('   ')).toBeNull()
    expect(descriptionText('x'.repeat(20), 10)).toBe('xxxxxxxxxx...')
  })

  it('daysSince rounds whole days and never goes negative', () => {
    const now = new Date('2026-12-18T12:00:00Z')
    expect(daysSince('2026-12-15T11:00:00Z', now)).toBe(3)
    expect(daysSince('2026-12-19T11:00:00Z', now)).toBe(0)
    expect(daysSince('nonsense', now)).toBeNull()
    expect(daysSince(null, now)).toBeNull()
  })

  it('roleWord names the seats', () => {
    expect(roleWord('hiring_manager')).toBe('Hiring manager')
    expect(roleWord(null)).toBe('Interviewer')
    expect(roleWord('talent_lead')).toBe('talent lead')
  })

  it('briefLine is one line for the chip', () => {
    expect(briefLine(brief)).toBe('Head of Design (VG-7K3P): 2 active, 2 stages')
  })
})

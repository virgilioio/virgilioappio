import { describe, expect, it } from 'vitest'
import {
  candidateFieldsFrom, isoMonth, linkedinSlug, normalizeLinkedinUrl, personLine, shapePerson, trimPageText, workRowsFrom,
} from '../../../supabase/functions/_shared/linkedinProfile'

describe('normalizeLinkedinUrl', () => {
  it('reads every form of a profile address', () => {
    expect(normalizeLinkedinUrl('https://www.linkedin.com/in/priya-raman-123/')).toBe('https://www.linkedin.com/in/priya-raman-123/')
    expect(normalizeLinkedinUrl('http://linkedin.com/in/priya-raman-123')).toBe('https://www.linkedin.com/in/priya-raman-123/')
    expect(normalizeLinkedinUrl('https://mx.linkedin.com/in/priya-raman-123?trk=x#top')).toBe('https://www.linkedin.com/in/priya-raman-123/')
    expect(normalizeLinkedinUrl('https://www.linkedin.com/in/priya-raman-123/details/experience/')).toBe('https://www.linkedin.com/in/priya-raman-123/')
    expect(linkedinSlug('https://www.linkedin.com/in/priya-raman-123/')).toBe('priya-raman-123')
  })
  it('refuses what is not a profile', () => {
    expect(normalizeLinkedinUrl('https://www.linkedin.com/feed/')).toBeNull()
    expect(normalizeLinkedinUrl('https://www.linkedin.com/company/clera/')).toBeNull()
    expect(normalizeLinkedinUrl('https://example.com/in/x')).toBeNull()
    expect(normalizeLinkedinUrl('not a url')).toBeNull()
    expect(normalizeLinkedinUrl(null)).toBeNull()
  })
})

describe('trimPageText', () => {
  it('collapses spaces and caps the length', () => {
    expect(trimPageText('  a \t b\n\n\n\n c  ')).toBe('a b\n\nc')
    expect(trimPageText('x'.repeat(30), 10)).toHaveLength(10)
  })
})

describe('isoMonth', () => {
  it('turns the model dates into the first of the month', () => {
    expect(isoMonth('2020-01')).toBe('2020-01-01')
    expect(isoMonth('2020-1')).toBe('2020-01-01')
    expect(isoMonth('2020')).toBe('2020-01-01')
    expect(isoMonth(2019)).toBe('2019-01-01')
    expect(isoMonth('2020-13')).toBe('2020-12-01')
    expect(isoMonth('Jan 2020')).toBeNull()
    expect(isoMonth(null)).toBeNull()
  })
})

const raw = {
  name: ' Priya Raman ',
  headline: 'Head of Design at Clera',
  current_title: null,
  current_company: null,
  location_city: 'Guadalajara',
  location_state: 'Jalisco',
  location_country: 'Mexico',
  about: 'Designer.',
  email: 'PRIYA@EXAMPLE.COM',
  phone: null,
  websites: ['https://priya.design'],
  experience: [
    { title: 'Head of Design', company: 'Clera', start_date: '2022-03', end_date: null, is_current: true, location: 'Remote', description: 'Leads design.' },
    { title: 'Head of Design', company: 'Clera', start_date: '2022-03', end_date: null, is_current: true },
    { title: 'Product Designer', company: 'Kavak', start_date: '2019', end_date: '2022-02', is_current: false },
    { title: '', company: 'Nope', is_current: false },
  ],
  education: [{ institution: 'ITESO', degree: 'BA', field: 'Design', start_year: 2012, end_year: 2016 }],
  skills: ['Figma', 'figma', 'Design systems'],
  languages: ['Spanish', 'English'],
  open_to_work: false,
}

describe('shapePerson', () => {
  it('cleans the answer and fills the current role from the experience', () => {
    const p = shapePerson(raw, 'https://www.linkedin.com/in/priya-raman-123')
    expect(p.name).toBe('Priya Raman')
    expect(p.linkedin_url).toBe('https://www.linkedin.com/in/priya-raman-123/')
    expect(p.current_title).toBe('Head of Design')
    expect(p.current_company).toBe('Clera')
    expect(p.email).toBe('priya@example.com')
    expect(p.skills).toEqual(['Figma', 'Design systems'])
    expect(p.experience).toHaveLength(3)
    expect(p.experience[2]).toMatchObject({ title: 'Product Designer', start_date: '2019-01-01', end_date: '2022-02-01', is_current: false })
    expect(p.education[0]).toMatchObject({ institution: 'ITESO', end_year: 2016 })
  })
  it('never invents a name or an email', () => {
    const p = shapePerson({ name: null, email: 'not-an-email', experience: [], skills: [] }, 'https://www.linkedin.com/in/x/')
    expect(p.name).toBeNull()
    expect(p.email).toBeNull()
    expect(p.experience).toEqual([])
  })
})

describe('what the ATS stores', () => {
  const p = shapePerson(raw, 'https://www.linkedin.com/in/priya-raman-123/')
  it('maps to apply_candidate_update fields, never pay', () => {
    const f = candidateFieldsFrom(p)
    expect(f).toMatchObject({
      candidate_name: 'Priya Raman', email: 'priya@example.com', linkedin_url: 'https://www.linkedin.com/in/priya-raman-123/',
      role_current: 'Head of Design', company_current: 'Clera', location_city: 'Guadalajara', location_country: 'Mexico', bio: 'Designer.',
    })
    expect(Object.keys(f)).not.toContain('phone')
    expect(Object.keys(f)).not.toContain('salary_amount')
  })
  it('writes each position once', () => {
    const rows = workRowsFrom('cand-1', p)
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({ candidate_id: 'cand-1', company_name: 'Clera', job_title: 'Head of Design', is_current: true, end_date: null })
  })
  it('describes the person in one line', () => {
    expect(personLine(p)).toBe('Priya Raman, Head of Design at Clera')
    expect(personLine(shapePerson({ name: null }, null))).toBe('This person')
  })
})

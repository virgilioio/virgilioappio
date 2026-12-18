import { describe, expect, it } from 'vitest'
import {
  askContext,
  askSystemPrompt,
  criteriaFromSpec,
  dossierBlock,
  levelFromTitle,
  openJobsBlock,
  personBlock,
  similarSeed,
  inPlaces,
  placesOf,
  summarizeFind,
  type AskPerson,
} from '../../../supabase/functions/_shared/helperGio'

const person: AskPerson = {
  name: 'Priya Raman',
  headline: 'Head of Design at Clera',
  current_title: 'Head of Design',
  current_company: 'Clera',
  location_city: 'Mexico City',
  location_state: null,
  location_country: 'Mexico',
  about: 'Design leader.',
  experience: [
    { title: 'Head of Design', company: 'Clera', start_date: '2022-03-01', end_date: null, is_current: true, description: 'Leads a team of 6.' },
    { title: 'Senior Designer', company: 'Kavak', start_date: '2019-01-01', end_date: '2022-02-01', is_current: false, description: null },
  ],
  education: [{ institution: 'UNAM', degree: 'BA', field: 'Design', start_year: 2012, end_year: 2016 }],
  skills: ['Figma', 'Design systems', 'Research'],
  languages: ['Spanish', 'English'],
  open_to_work: false,
}

describe('Ask Gio context', () => {
  it('writes the profile as lines the model can read', () => {
    const lines = personBlock(person)
    expect(lines[0]).toMatch(/^PROFILE/)
    expect(lines).toContain('  Current: Head of Design at Clera')
    expect(lines).toContain('  Location: Mexico City, Mexico')
    expect(lines.join('\n')).toContain('- Head of Design @ Clera (2022-now): Leads a team of 6.')
    expect(lines.join('\n')).toContain('- Senior Designer @ Kavak (2019-2022)')
    expect(lines.join('\n')).toContain('Skills: Figma, Design systems, Research')
  })

  it('says when the panel sent no profile', () => {
    expect(personBlock(null)[0]).toMatch(/not read/)
  })

  it('reads a dossier the way the Gio Fit tab does', () => {
    const lines = dossierBlock([
      {
        job_title: 'Senior Product Designer',
        job_code: 'VG-7K3P',
        job_status: 'open',
        stage_name: 'Application Review',
        status: 'active',
        score: 72,
        generated_at: '2026-12-17T10:00:00Z',
        analysis: {
          confidence: 'medium',
          confidence_reason: 'No resume',
          executive_summary: 'Strong design lead, thin on B2B.',
          dimensions: [{ name: 'Skills', score: 80, insight: 'Figma and systems', gaps: ['No motion'] }],
          must_haves: [{ requirement: 'Figma', status: 'met', evidence: 'Listed' }, { requirement: 'B2B SaaS', status: 'unknown' }],
          validation_points: [{ question: 'Has she shipped B2B?', reason: 'Only consumer work shown' }],
          data_sources_missing: ['resume'],
        },
      },
    ])
    const text = lines.join('\n')
    expect(text).toContain('JOB Senior Product Designer (VG-7K3P) stage=Application Review status=active')
    expect(text).toContain('Score: 72 / 100 (2026-12-17)')
    expect(text).toContain('Confidence: medium (No resume)')
    expect(text).toContain('- Skills: 80 - Figma and systems | gaps: No motion')
    expect(text).toContain('- B2B SaaS: unknown')
    expect(text).toContain('- Has she shipped B2B? (Only consumer work shown)')
    expect(text).toContain('Missing data: resume')
  })

  it('marks must-have skills and writes pay with its period', () => {
    const lines = openJobsBlock([
      {
        title: 'Senior Product Designer',
        job_code: 'VG-7K3P',
        client: 'Clera',
        skills: ['Figma', 'Research'],
        skill_priorities: { Figma: 'must' },
        location: 'Mexico City',
        additional_locations: ['Remote'],
        work_mode: 'hybrid',
        min_years: 5,
        max_years: null,
        salary_min: 60000,
        salary_max: 80000,
        currency: 'MXN',
        salary_period: 'monthly',
      },
    ])
    expect(lines[1]).toBe('  - Senior Product Designer (VG-7K3P) | client=Clera | where=Mexico City / Remote (hybrid) | years 5-? | pay MXN 60k-80k per month | skills=Figma*, Research')
  })

  it('builds one context and a prompt that forbids guessing', () => {
    const ctx = askContext({ person, inGio: null, dossiers: [], jobs: [] })
    expect(ctx).toContain('IN GIO: not yet')
    expect(ctx).toContain('OPEN JOBS: none the caller can see')
    const sys = askSystemPrompt(ctx)
    expect(sys).toContain('never estimate what someone earns')
    expect(sys).toContain('Answer in the language of the question')
    expect(sys.endsWith(ctx)).toBe(true)
  })
})

describe('People like this one', () => {
  it('seeds from a title with and without its level, the country and three skills', () => {
    const seed = similarSeed({ name: 'Priya Raman', title: 'Senior Product Designer', country: 'Mexico', skills: ['Figma', 'Systems', 'Research', 'Motion'] })
    expect(seed).toEqual({
      name: 'Like Priya Raman',
      description: 'People like Priya Raman',
      criteria: { title_keywords: ['Senior Product Designer', 'Product Designer'], locations: ['Mexico'], seniorities: ['senior'], keywords: ['Figma', 'Systems', 'Research'] },
    })
  })

  it('uses the stored level when they are in Gio and needs a title', () => {
    expect(similarSeed({ name: null, title: 'Engineer', country: null, seniority_level: 'lead', skills: [] })?.criteria.seniorities).toEqual(['manager'])
    expect(similarSeed({ name: 'X', title: '  ', country: 'Mexico', skills: [] })).toBeNull()
  })

  it('reads a level off a title', () => {
    expect(levelFromTitle('Head of Design')).toBe('director')
    expect(levelFromTitle('VP Engineering')).toBe('vp')
    expect(levelFromTitle('Jr. Analyst')).toBe('entry')
    expect(levelFromTitle('Product Designer')).toBeNull()
  })
})

describe('A prompt\'s criteria', () => {
  it('takes explicit country codes first', () => {
    const s = criteriaFromSpec({ job_title: 'Account Executive', alt_titles: ['AE'], skills: ['SaaS sales'], level: 'L2', location: 'India or Philippines', location_details: { country_codes: ['IN', 'PH'] } }, 'AEs in India or Philippines')
    expect(s?.criteria).toEqual({ skills: ['SaaS sales'], title_keywords: ['Account Executive', 'AE'], locations: ['IN', 'PH'], seniorities: ['senior'] })
    expect(s?.name).toBe('Account Executive - IN')
  })

  it('writes city, state and country as one place', () => {
    const s = criteriaFromSpec({ job_title: 'Designer', location: 'Guadalajara', location_details: { country_code: 'mx', city: 'Guadalajara', state: 'Jalisco' } }, '')
    expect(s?.criteria.locations).toEqual(['Guadalajara,Jalisco,MX'])
  })

  it('expands a remote region and leaves plain remote open', () => {
    expect(criteriaFromSpec({ job_title: 'SDR', location: 'Remote - LATAM', location_details: { region: 'LATAM', is_remote: true } }, '')?.criteria.locations).toEqual(['MX', 'CO', 'AR', 'BR', 'CL', 'PE'])
    expect(criteriaFromSpec({ job_title: 'SDR', location: 'Remote' }, '')?.criteria.locations).toEqual([])
    expect(criteriaFromSpec({ job_title: '' }, '')).toBeNull()
  })
})

describe('Find results for the panel', () => {
  it('keeps the lanes, counts everyone and lists the first rows once', () => {
    const out = summarizeFind(
      [
        { id: 'c1', candidate_id: 'c1', candidate_name: 'Ana', current_role: 'Designer', current_company: 'Kavak', location_city: 'CDMX', location_country: 'Mexico', match_score: 81.4, match_tier: 'good', display_source: 'internal' },
        { id: 'c1', candidate_id: 'c1', candidate_name: 'Ana again' },
        { pdl_id: 'p1', full_name: 'Luis', current_title: 'Product Designer', display_source: 'pdl', match_score: 66, match_tier: 'fair' },
        { apollo_id: 'a1', name: 'Maria', headline: 'Design Lead', current_company: 'Bitso', display_source: 'apollo', match_score: null, checks: { title: 'yes', place: 'apollo', seniority: null, skills: 'later', company: null, rank: 90 } },
      ],
      2,
    )
    expect(out.counts).toEqual({ gio: 1, pdl: 1, apollo: 1, total: 3, outside: 0 })
    expect(out.rows[0]).toMatchObject({ country: 'Mexico', in_place: null })
    expect(out.rows).toHaveLength(2)
    expect(out.rows[0]).toMatchObject({ key: 'c1', lane: 'gio', name: 'Ana', title: 'Designer', company: 'Kavak', location: 'CDMX, Mexico', match_score: 81, candidate_id: 'c1' })
    expect(out.rows[1]).toMatchObject({ lane: 'pdl', name: 'Luis', title: 'Product Designer', match_score: 66 })
  })

  it('with a job\'s places, people outside them go last and are counted', () => {
    expect(placesOf({ locations: ['United States', 'Toronto, CA', 'Remote'] })).toEqual(['United States', 'Canada'])
    expect(placesOf(null)).toEqual([])
    expect(inPlaces('Mexico', ['United States', 'Canada'])).toBe(false)
    expect(inPlaces('US', ['United States', 'Canada'])).toBe(true)
    expect(inPlaces('Canada', ['United States', 'Canada'])).toBe(true)
    expect(inPlaces(null, ['United States'])).toBeNull()
    expect(inPlaces('Mexico', [])).toBeNull()
    const out = summarizeFind(
      [
        { id: 'c1', candidate_id: 'c1', candidate_name: 'Ana', location_country: 'Mexico', match_score: 90, display_source: 'internal' },
        { id: 'c2', candidate_id: 'c2', candidate_name: 'Bob', location_country: 'United States', match_score: 70, display_source: 'internal' },
        { apollo_id: 'a1', name: 'Maria', display_source: 'apollo' },
        { id: 'c3', candidate_id: 'c3', candidate_name: 'Carla', location_country: 'MX', match_score: 60, display_source: 'internal' },
      ],
      2,
      ['United States', 'Canada'],
    )
    expect(out.counts).toEqual({ gio: 3, pdl: 0, apollo: 1, total: 4, outside: 2 })
    expect(out.rows.map((r) => r.name)).toEqual(['Bob', 'Maria'])
    expect(out.rows[0].in_place).toBe(true)
    expect(out.rows[1].in_place).toBeNull()
  })

  it('keeps an Apollo preview\'s checks and never a score', () => {
    const out = summarizeFind([{ apollo_id: 'a1', name: 'Maria', headline: 'Design Lead', display_source: 'apollo', match_score: null, checks: { title: 'yes', place: 'apollo', skills: 'later', rank: 90 } }])
    expect(out.rows[0]).toMatchObject({ lane: 'apollo', match_score: null, checks: { title: 'yes', place: 'apollo', seniority: null, skills: 'later', company: null } })
  })
})

/**
 * Gio Helper, phase 2 (2026-12-18): the pure rules behind the panel's Ask Gio
 * and Find from the panel. Kept apart from the Edge Function so they can be
 * tested from src/lib/__tests__/helperGio.test.ts. ASCII only.
 *
 * - The Ask Gio prompt: what Gio may read (the profile on screen, the Gio Fit
 *   dossiers the caller can see, the open jobs) and how it answers.
 * - People like this one: the Find page's own seed rule (src/lib/findSimilar.ts),
 *   also for someone who is not in Gio yet, from the profile the panel read.
 * - A prompt's criteria: what the Find page builds from generate-job-spec.
 */

import { countryName, normKey, parseLocations } from './findCriteria.ts'

export interface AskPerson {
  name: string | null
  headline: string | null
  current_title: string | null
  current_company: string | null
  location_city: string | null
  location_state: string | null
  location_country: string | null
  about: string | null
  experience: Array<{ title: string; company: string; start_date: string | null; end_date: string | null; is_current: boolean; description: string | null }>
  education: Array<{ institution: string; degree: string | null; field: string | null; start_year: number | null; end_year: number | null }>
  skills: string[]
  languages: string[]
  open_to_work: boolean
}

export interface AskDossier {
  job_title: string
  job_code: string | null
  job_status: string | null
  stage_name: string | null
  status: string | null
  score: number | null
  generated_at: string | null
  analysis: Record<string, unknown> | null
}

export interface AskJob {
  title: string
  job_code: string | null
  client: string | null
  skills: string[]
  skill_priorities: Record<string, string> | null
  location: string | null
  additional_locations: string[] | null
  work_mode: string | null
  min_years: number | null
  max_years: number | null
  salary_min: number | null
  salary_max: number | null
  currency: string | null
  salary_period: string | null
}

export const ASK_MAX_CONTEXT = 14000
export const ASK_MAX_JOBS = 25
export const ASK_HISTORY_TURNS = 8

const clean = (v: unknown, max = 400): string | null => {
  if (typeof v !== 'string') return null
  const t = v.replace(/\s+/g, ' ').trim()
  if (!t) return null
  return t.length > max ? t.slice(0, max).trim() + '...' : t
}

function yearOf(d: string | null): string {
  return d ? d.slice(0, 4) : '?'
}

/** PROFILE: what the page shows, as lines. */
export function personBlock(p: AskPerson | null): string[] {
  if (!p) return ['PROFILE: not read (the panel sent none)']
  const out: string[] = ['PROFILE (public LinkedIn page, as read by Gio)']
  if (p.name) out.push(`  Name: ${p.name}`)
  if (p.headline) out.push(`  Headline: ${clean(p.headline, 220)}`)
  const role = [p.current_title, p.current_company].filter(Boolean).join(' at ')
  if (role) out.push(`  Current: ${role}`)
  const place = [p.location_city, p.location_state, p.location_country].filter(Boolean).join(', ')
  if (place) out.push(`  Location: ${place}`)
  if (p.open_to_work) out.push('  Open to work: yes')
  if (p.about) out.push(`  About: ${clean(p.about, 900)}`)
  if (p.experience.length) {
    out.push('  Experience:')
    for (const e of p.experience.slice(0, 12)) {
      const when = e.is_current ? `${yearOf(e.start_date)}-now` : `${yearOf(e.start_date)}-${yearOf(e.end_date)}`
      const desc = clean(e.description, 240)
      out.push(`    - ${e.title} @ ${e.company} (${when})${desc ? `: ${desc}` : ''}`)
    }
  }
  if (p.education.length) {
    out.push('  Education:')
    for (const e of p.education.slice(0, 5)) {
      const what = [e.degree, e.field].filter(Boolean).join(', ')
      const when = e.start_year || e.end_year ? ` (${e.start_year ?? '?'}-${e.end_year ?? '?'})` : ''
      out.push(`    - ${e.institution}${what ? `: ${what}` : ''}${when}`)
    }
  }
  if (p.skills.length) out.push(`  Skills: ${p.skills.slice(0, 40).join(', ')}`)
  if (p.languages.length) out.push(`  Languages: ${p.languages.join(', ')}`)
  return out
}

const str = (o: Record<string, unknown> | null, k: string): string | null => (o && typeof o[k] === 'string' ? clean(o[k], 600) : null)

/** GIO FIT: one dossier per job the caller can see, as the ATS's own tab reads it. */
export function dossierBlock(list: AskDossier[]): string[] {
  if (!list.length) return []
  const out: string[] = ['GIO FIT (Gio\'s own assessment per job; the panel\'s Gio Fit score is this)']
  for (const d of list) {
    const head = [d.job_title, d.job_code ? `(${d.job_code})` : null, d.stage_name ? `stage=${d.stage_name}` : null, d.status ? `status=${d.status}` : null]
      .filter(Boolean)
      .join(' ')
    out.push(`  JOB ${head}`)
    if (d.score == null) {
      out.push('    Score: none yet')
      continue
    }
    out.push(`    Score: ${Math.round(d.score)} / 100${d.generated_at ? ` (${d.generated_at.slice(0, 10)})` : ''}`)
    const a = d.analysis
    if (!a) continue
    const conf = str(a, 'confidence') ?? (typeof a.confidence === 'number' ? String(a.confidence) : null)
    if (conf) out.push(`    Confidence: ${conf}${str(a, 'confidence_reason') ? ` (${str(a, 'confidence_reason')})` : ''}`)
    const summary = str(a, 'executive_summary') ?? str(a, 'profile_summary')
    if (summary) out.push(`    Summary: ${summary}`)
    const dims = Array.isArray(a.dimensions) ? (a.dimensions as Array<Record<string, unknown>>) : []
    if (dims.length) {
      out.push('    Dimensions:')
      for (const dim of dims.slice(0, 8)) {
        const name = clean(dim.name, 60) ?? 'Dimension'
        const score = typeof dim.score === 'number' ? `${Math.round(dim.score)}` : 'n/a'
        const insight = clean(dim.insight, 220)
        const gaps = Array.isArray(dim.gaps) ? (dim.gaps as unknown[]).filter((g) => typeof g === 'string').slice(0, 3).join('; ') : ''
        out.push(`      - ${name}: ${score}${insight ? ` - ${insight}` : ''}${gaps ? ` | gaps: ${gaps}` : ''}`)
      }
    }
    const musts = Array.isArray(a.must_haves) ? (a.must_haves as Array<Record<string, unknown>>) : []
    if (musts.length) {
      out.push('    Must-haves:')
      for (const m of musts.slice(0, 10)) {
        out.push(`      - ${clean(m.requirement, 120) ?? 'Requirement'}: ${clean(m.status, 20) ?? 'unknown'}${m.evidence ? ` - ${clean(m.evidence, 160)}` : ''}`)
      }
    }
    const points = Array.isArray(a.validation_points) ? (a.validation_points as Array<Record<string, unknown>>) : []
    if (points.length) {
      out.push('    Still to verify:')
      for (const v of points.slice(0, 6)) {
        out.push(`      - ${clean(v.question, 200) ?? '?'}${v.reason ? ` (${clean(v.reason, 160)})` : ''}`)
      }
    }
    const missing = Array.isArray(a.data_sources_missing) ? (a.data_sources_missing as unknown[]).filter((s) => typeof s === 'string') : []
    if (missing.length) out.push(`    Missing data: ${missing.join(', ')}`)
  }
  return out
}

function money(n: number): string {
  return n >= 1000 ? `${Math.round(n / 1000)}k` : String(n)
}

/** OPEN JOBS: the shortlist Gio may match the person against. */
export function openJobsBlock(jobs: AskJob[]): string[] {
  if (!jobs.length) return ['OPEN JOBS: none the caller can see']
  const out: string[] = [`OPEN JOBS (${jobs.length}; must-have skills are marked *)`]
  for (const j of jobs.slice(0, ASK_MAX_JOBS)) {
    const pr = j.skill_priorities ?? {}
    const skills = j.skills.slice(0, 12).map((s) => (pr[s] === 'must' ? `${s}*` : s))
    const places = [j.location, ...(j.additional_locations ?? [])].filter((p): p is string => !!p && !!p.trim())
    const years = j.min_years != null || j.max_years != null ? `years ${j.min_years ?? '?'}-${j.max_years ?? '?'}` : null
    const pay = j.salary_min != null || j.salary_max != null
      ? `pay ${(j.currency || 'USD').toUpperCase()} ${j.salary_min != null ? money(j.salary_min) : '?'}-${j.salary_max != null ? money(j.salary_max) : '?'} ${j.salary_period === 'monthly' ? 'per month' : 'per year'}`
      : null
    const bits = [
      j.client ? `client=${j.client}` : null,
      places.length ? `where=${places.join(' / ')}${j.work_mode ? ` (${j.work_mode.replace(/_/g, ' ')})` : ''}` : null,
      years,
      pay,
      skills.length ? `skills=${skills.join(', ')}` : null,
    ].filter(Boolean)
    out.push(`  - ${j.title}${j.job_code ? ` (${j.job_code})` : ''}${bits.length ? ` | ${bits.join(' | ')}` : ''}`)
  }
  return out
}

export interface AskContextInput {
  person: AskPerson | null
  inGio: { name: string; email: string | null; url: string } | null
  dossiers: AskDossier[]
  jobs: AskJob[]
}

/** The whole context block, cut at ASK_MAX_CONTEXT. */
export function askContext(input: AskContextInput): string {
  const lines: string[] = []
  lines.push(...personBlock(input.person), '')
  lines.push(input.inGio ? `IN GIO: yes, as "${input.inGio.name}"${input.inGio.email ? ` (${input.inGio.email})` : ''}` : 'IN GIO: not yet (nothing beyond the public profile)')
  lines.push('')
  const dossier = dossierBlock(input.dossiers)
  if (dossier.length) lines.push(...dossier, '')
  lines.push(...openJobsBlock(input.jobs))
  let block = lines.join('\n')
  if (block.length > ASK_MAX_CONTEXT) block = block.slice(0, ASK_MAX_CONTEXT) + '\n... [truncated]'
  return block
}

export function askSystemPrompt(context: string): string {
  return [
    'You are Gio, a concise hiring copilot, answering a recruiter who is looking at this person\'s LinkedIn profile in the Gio Helper side panel.',
    'Answer ONLY from the context below: PROFILE (what the public page shows), IN GIO, GIO FIT (Gio\'s own assessment per job, when there is one) and OPEN JOBS.',
    'A Gio Fit score is explained from its GIO FIT block: the dimensions, the must-haves and what is still to verify. Never make up a reason the block does not give.',
    'When asked which jobs fit, compare the profile with OPEN JOBS on title, must-have skills (marked *), years, place and pay, name at most four jobs, best first, and say in a few words why each fits and what is unverified. Never invent a job.',
    'When asked what to verify, prefer the GIO FIT "Still to verify" points when there are any, then gaps the profile leaves open.',
    'Pay: only what the context states; never estimate what someone earns or wants. Contact details: never guess an email or phone.',
    'Never name the data provider behind contact lookups; say "credits".',
    'If the context is not enough, say so in one line and say what would help (a resume, adding them to a job for a Gio Fit score).',
    'Be terse: short paragraphs and light markdown (bold, bullet lists, at most one small heading). No tables. Answer in the language of the question.',
    '',
    'CONTEXT:',
    context,
  ].join('\n')
}

// ---------------------------------------------------------------------------
// Find from the panel
// ---------------------------------------------------------------------------

const LEVEL_WORDS = /^(senior|sr\.?|junior|jr\.?|lead|principal|staff|head of|associate)\s+/i

/** candidates.seniority_level -> Apollo's words (the Find page's own map). */
const APOLLO_SENIORITY: Record<string, string> = {
  entry: 'entry', junior: 'entry', mid: 'senior', senior: 'senior', lead: 'manager',
  director: 'director', vp: 'vp', c_level: 'c_suite',
}

/** A level read off a title, when the profile carries no seniority_level. */
export function levelFromTitle(title: string | null | undefined): string | null {
  const t = (title ?? '').toLowerCase()
  if (!t) return null
  if (/\b(chief|cto|ceo|cfo|coo|cpo|cmo)\b/.test(t)) return 'c_suite'
  if (/\b(vp|vice president)\b/.test(t)) return 'vp'
  if (/\b(director|head of)\b/.test(t)) return 'director'
  if (/\b(manager|lead|principal|staff)\b/.test(t)) return 'manager'
  if (/\b(junior|jr\.?|intern|trainee|associate)\b/.test(t)) return 'entry'
  if (/\b(senior|sr\.?)\b/.test(t)) return 'senior'
  return null
}

export interface SimilarInput {
  name: string | null
  title: string | null
  country: string | null
  /** candidates.seniority_level, when they are in Gio. */
  seniority_level?: string | null
  skills: string[]
}

export interface SimilarSeed {
  name: string
  description: string
  criteria: { title_keywords: string[]; locations: string[]; seniorities: string[]; keywords: string[] }
}

/**
 * "People like this one": the title with and without its level, their
 * country, their level and their top three skills. Same rule as the Find
 * page's "Find people like this one" on a candidate.
 */
export function similarSeed(p: SimilarInput): SimilarSeed | null {
  const title = (p.title ?? '').replace(/\s+/g, ' ').trim()
  if (!title) return null
  const base = title.replace(LEVEL_WORDS, '').trim()
  const titles = [...new Set([title, base].filter((t) => t.length > 1))]
  const level = p.seniority_level ? APOLLO_SENIORITY[p.seniority_level] ?? null : levelFromTitle(title)
  const who = p.name?.trim() || title
  return {
    name: `Like ${who}`,
    description: `People like ${who}`,
    criteria: {
      title_keywords: titles,
      locations: p.country?.trim() ? [p.country.trim()] : [],
      seniorities: level ? [level] : [],
      keywords: p.skills.filter((s) => typeof s === 'string' && !!s.trim()).slice(0, 3),
    },
  }
}

const REGION_CODES: Record<string, string[]> = {
  LATAM: ['MX', 'CO', 'AR', 'BR', 'CL', 'PE'],
  EMEA: ['GB', 'DE', 'FR', 'ES', 'IT', 'NL'],
  APAC: ['IN', 'SG', 'AU', 'JP'],
  NORTH_AMERICA: ['US', 'CA'],
}

const LEVEL_TO_SENIORITY: Record<string, string> = { L1: 'entry', L2: 'senior', L3: 'manager' }

export interface SpecLike {
  job_title?: string | null
  alt_titles?: string[] | null
  skills?: string[] | null
  level?: string | null
  location?: string | null
  location_details?: { country_code?: string | null; country_codes?: string[] | null; city?: string | null; state?: string | null; region?: string | null; is_remote?: boolean | null } | null
  salary_range?: { min?: number | null; max?: number | null; currency?: string | null } | null
}

export interface PromptSearch {
  name: string
  criteria: Record<string, unknown>
}

/**
 * The Find page's rule for a prompt (AIJobAssistant): titles from the spec and
 * its alternatives, skills, the places as country codes (explicit codes first,
 * else one code with its city and state, else a region when remote), pay.
 */
export function criteriaFromSpec(spec: SpecLike, prompt: string): PromptSearch | null {
  const title = (spec.job_title ?? '').trim()
  if (!title) return null
  const alts = (spec.alt_titles ?? []).filter((t): t is string => typeof t === 'string' && !!t.trim())
  const skills = (spec.skills ?? []).filter((s): s is string => typeof s === 'string' && !!s.trim())
  const d = spec.location_details ?? null
  let locations: string[] = []
  const raw = (spec.location ?? '').trim()
  if (d?.country_codes?.length) locations = d.country_codes.filter((c): c is string => typeof c === 'string' && /^[A-Za-z]{2}$/.test(c)).map((c) => c.toUpperCase())
  else if (d?.country_code && /^[A-Za-z]{2}$/.test(d.country_code)) {
    const cc = d.country_code.toUpperCase()
    locations = d.city && d.state ? [`${d.city},${d.state},${cc}`] : d.state ? [`${d.state},${cc}`] : [cc]
  } else if (d?.region && d.is_remote && REGION_CODES[d.region.toUpperCase()]) locations = REGION_CODES[d.region.toUpperCase()]
  else if (/^[A-Za-z]{2}$/.test(raw)) locations = [raw.toUpperCase()]
  else if (raw && !/^remote/i.test(raw)) locations = [raw]
  const seniority = spec.level ? LEVEL_TO_SENIORITY[spec.level.toUpperCase()] : null
  const criteria: Record<string, unknown> = {
    skills,
    title_keywords: [title, ...alts],
    locations,
  }
  if (seniority) criteria.seniorities = [seniority]
  if (spec.salary_range?.min) criteria.salary_min = spec.salary_range.min
  if (spec.salary_range?.max) criteria.salary_max = spec.salary_range.max
  if (spec.salary_range?.currency) criteria.currency = spec.salary_range.currency
  const where = locations.length ? locations[0] : raw || 'Anywhere'
  return { name: `${title} - ${where}`.slice(0, 120), criteria }
}

// ---------------------------------------------------------------------------
// Find results, as the panel lists them
// ---------------------------------------------------------------------------

export type FindLane = 'gio' | 'pdl' | 'apollo'

export interface FindRow {
  key: string
  lane: FindLane
  name: string
  title: string | null
  company: string | null
  location: string | null
  match_score: number | null
  match_tier: string | null
  candidate_id: string | null
  linkedin_url: string | null
  /** What was checked on an Apollo preview: yes / close / no per part. */
  checks: Record<string, string | null> | null
  country: string | null
  /** In the search's places: true / false, null when the search names none or the row has no country. */
  in_place: boolean | null
}

export interface FindSummary {
  rows: FindRow[]
  /** outside: people whose country is known and is not one of the search's places. */
  counts: { gio: number; pdl: number; apollo: number; total: number; outside: number }
}

/** The countries a search is for, as Find names them ("United States", "Canada"); empty when it has none. */
export function placesOf(criteria: unknown): string[] {
  const c = criteria && typeof criteria === 'object' ? (criteria as Record<string, unknown>) : {}
  return parseLocations(c.locations).countries
}

/** Whether a person's country is one of the places; null when either side is unknown. */
export function inPlaces(country: string | null | undefined, places: string[]): boolean | null {
  if (!places.length || !country) return null
  const key = normKey(countryName(country) ?? country)
  return places.some((p) => normKey(countryName(p) ?? p) === key)
}

const nameOf = (c: Record<string, unknown>): string =>
  clean(c.candidate_name, 120) ?? clean(c.full_name, 120) ?? clean(c.name, 120) ?? 'Unnamed'

/**
 * The first rows of a sourcing-search answer, in its lanes, for the panel.
 * With the search's places (a job's countries), people known to be outside
 * them go after everyone else and are counted, so a search for a job in the
 * US and Canada never opens with the pool's people from elsewhere.
 */
export function summarizeFind(candidates: unknown, limit = 10, places: string[] = []): FindSummary {
  const list = Array.isArray(candidates) ? (candidates as Array<Record<string, unknown>>) : []
  const seen = new Set<string>()
  const all: FindRow[] = []
  const counts = { gio: 0, pdl: 0, apollo: 0, total: 0, outside: 0 }
  for (const c of list) {
    const src = typeof c.display_source === 'string' ? c.display_source : typeof c.source === 'string' ? c.source : 'apollo'
    const lane: FindLane = src === 'pdl' ? 'pdl' : src === 'apollo' ? 'apollo' : 'gio'
    const key = String(c.candidate_id || c.id || c.apollo_id || c.pdl_id || `${nameOf(c)}|${c.current_company ?? ''}`)
    if (seen.has(key)) continue
    seen.add(key)
    counts[lane]++
    counts.total++
    const country = clean(c.location_country, 80)
    const in_place = inPlaces(country, places)
    if (in_place === false) counts.outside++
    const place = [c.location_city, c.location_state, c.location_country].filter((x): x is string => typeof x === 'string' && !!x.trim()).join(', ')
    const checks = c.checks && typeof c.checks === 'object' ? (c.checks as Record<string, unknown>) : null
    all.push({
      key,
      lane,
      name: nameOf(c),
      title: clean(c.current_role, 140) ?? clean(c.current_title, 140) ?? clean(c.headline, 140),
      company: clean(c.current_company, 120),
      location: place || null,
      match_score: typeof c.match_score === 'number' ? Math.round(c.match_score) : null,
      match_tier: typeof c.match_tier === 'string' ? c.match_tier : null,
      candidate_id: typeof c.candidate_id === 'string' ? c.candidate_id : lane === 'gio' && typeof c.id === 'string' ? c.id : null,
      linkedin_url: typeof c.linkedin_url === 'string' ? c.linkedin_url : null,
      checks: checks
        ? Object.fromEntries(['title', 'place', 'seniority', 'skills', 'company'].map((k) => [k, typeof checks[k] === 'string' ? (checks[k] as string) : null]))
        : null,
      country,
      in_place,
    })
  }
  const rows = [...all.filter((r) => r.in_place !== false), ...all.filter((r) => r.in_place === false)].slice(0, limit)
  return { rows, counts }
}

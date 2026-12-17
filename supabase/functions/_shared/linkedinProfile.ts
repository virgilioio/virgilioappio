/**
 * A person as Gio for Chrome reads them off a LinkedIn profile (phase 1,
 * 2026-12-17). The extension sends the page's visible text; the extraction
 * model answers `read_linkedin_profile`; these pure helpers clean that answer
 * and turn it into what the ATS stores (apply_candidate_update fields and
 * candidate_work_experience rows). No DOM selectors anywhere: LinkedIn's
 * markup changes, its words don't.
 *
 * Tested from src/lib/__tests__/linkedinProfile.test.ts.
 */

export interface LinkedinExperience {
  title: string
  company: string
  start_date: string | null
  end_date: string | null
  is_current: boolean
  location: string | null
  description: string | null
}

export interface LinkedinEducation {
  institution: string
  degree: string | null
  field: string | null
  start_year: number | null
  end_year: number | null
}

export interface LinkedinPerson {
  linkedin_url: string | null
  name: string | null
  headline: string | null
  current_title: string | null
  current_company: string | null
  location_city: string | null
  location_state: string | null
  location_country: string | null
  about: string | null
  email: string | null
  phone: string | null
  websites: string[]
  experience: LinkedinExperience[]
  education: LinkedinEducation[]
  skills: string[]
  languages: string[]
  open_to_work: boolean
}

/** The most text the model reads; a profile's own sections fit well inside it. */
export const PAGE_TEXT_LIMIT = 16_000

/** `https://www.linkedin.com/in/<slug>/` for any form of a profile address, else null. */
export function normalizeLinkedinUrl(url: string | null | undefined): string | null {
  if (!url) return null
  let u: URL
  try {
    u = new URL(url.trim())
  } catch {
    return null
  }
  const host = u.hostname.toLowerCase().replace(/^www\./, '')
  if (host !== 'linkedin.com' && !host.endsWith('.linkedin.com')) return null
  const m = u.pathname.match(/^\/in\/([^/?#]+)/)
  if (!m) return null
  let slug = m[1]
  try {
    slug = decodeURIComponent(slug)
  } catch {
    /* keep as typed */
  }
  slug = slug.replace(/\/+$/, '')
  if (!slug) return null
  return `https://www.linkedin.com/in/${slug}/`
}

export function linkedinSlug(url: string | null | undefined): string | null {
  const n = normalizeLinkedinUrl(url)
  if (!n) return null
  return n.replace('https://www.linkedin.com/in/', '').replace(/\/$/, '')
}

/** Collapses whitespace and caps the text the model reads. */
export function trimPageText(text: string | null | undefined, limit = PAGE_TEXT_LIMIT): string {
  const t = (text ?? '')
    .replace(/\r/g, '')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return t.length > limit ? t.slice(0, limit) : t
}

/** The model's tool: everything it can read off the profile, nothing it can't. */
export const PERSON_TOOL = {
  type: 'function' as const,
  function: {
    name: 'read_linkedin_profile',
    description: 'Structured facts about the one person whose LinkedIn profile this text shows.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: ['string', 'null'], description: 'Full name as the profile shows it, without pronouns, degrees or badges.' },
        headline: { type: ['string', 'null'], description: 'The headline under the name, as written.' },
        current_title: { type: ['string', 'null'], description: 'Job title of the current position, from Experience when there is one, else from the headline.' },
        current_company: { type: ['string', 'null'], description: 'Company of the current position.' },
        location_city: { type: ['string', 'null'] },
        location_state: { type: ['string', 'null'], description: 'State, province or region.' },
        location_country: { type: ['string', 'null'], description: 'Country in English, e.g. Mexico, United States.' },
        about: { type: ['string', 'null'], description: 'The About section, verbatim, up to 1500 characters.' },
        email: { type: ['string', 'null'], description: 'Only when an email address appears in the text.' },
        phone: { type: ['string', 'null'], description: 'Only when a phone number appears in the text.' },
        websites: { type: 'array', items: { type: 'string' }, description: 'Websites listed in the contact info, if any.' },
        experience: {
          type: 'array',
          description: 'Every position in Experience, newest first. One entry per position; a company with several roles gives several entries.',
          items: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              company: { type: 'string' },
              start_date: { type: ['string', 'null'], description: 'YYYY-MM when the month is shown, else YYYY.' },
              end_date: { type: ['string', 'null'], description: 'YYYY-MM or YYYY; null when current.' },
              is_current: { type: 'boolean' },
              location: { type: ['string', 'null'] },
              description: { type: ['string', 'null'], description: 'The position text, up to 600 characters.' },
            },
            required: ['title', 'company', 'is_current'],
          },
        },
        education: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              institution: { type: 'string' },
              degree: { type: ['string', 'null'] },
              field: { type: ['string', 'null'] },
              start_year: { type: ['integer', 'null'] },
              end_year: { type: ['integer', 'null'] },
            },
            required: ['institution'],
          },
        },
        skills: { type: 'array', items: { type: 'string' }, description: 'Skills the profile lists, as written.' },
        languages: { type: 'array', items: { type: 'string' } },
        open_to_work: { type: 'boolean', description: 'True only when the profile says Open to work.' },
      },
      required: ['name', 'experience', 'skills', 'open_to_work'],
    },
  },
}

export const PERSON_SYSTEM_PROMPT = `You read the visible text of one LinkedIn profile page and answer with read_linkedin_profile.

Rules:
- Only what the text states. Never guess, infer or complete a field the text does not show; use null or an empty list instead.
- The page may mix languages (Spanish, Portuguese, English): keep names, titles and companies exactly as written; put the country in English.
- Ignore everything that is not about this person: "People also viewed", "People you may know", ads, promoted content, navigation, your own account's name, and other people's names in activity or recommendations.
- Experience: one entry per position, newest first. Under a company that groups several roles, each role is its own entry with that company. "Present", "Actualidad", "Atualmente" mean is_current true and end_date null.
- Dates: "Jan 2020" is 2020-01; "2020" alone stays 2020.
- The current title and company come from the position marked current (the newest one when none is marked), else from the headline.
- Contact details only when they appear in the text (for example in an open Contact info box).`

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {})

const str = (v: unknown, max = 500): string | null => {
  if (typeof v !== 'string') return null
  const t = v.replace(/\s+/g, ' ').trim()
  if (!t) return null
  return t.length > max ? t.slice(0, max).trim() : t
}

const list = (v: unknown, max: number, each = 120): string[] => {
  if (!Array.isArray(v)) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of v) {
    const s = str(item, each)
    if (!s) continue
    const key = s.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(s)
    if (out.length >= max) break
  }
  return out
}

/** "2020-01", "2020-1", "2020" or a full date, as YYYY-MM-DD (the first of the month or year); else null. */
export function isoMonth(v: unknown): string | null {
  if (typeof v === 'number' && v >= 1900 && v <= 2100) return `${v}-01-01`
  if (typeof v !== 'string') return null
  const t = v.trim()
  let m = t.match(/^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?$/)
  if (m) {
    const year = Number(m[1])
    const month = Math.min(12, Math.max(1, Number(m[2])))
    const day = m[3] ? Math.min(28, Math.max(1, Number(m[3]))) : 1
    if (year < 1900 || year > 2100) return null
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  }
  m = t.match(/^(\d{4})$/)
  if (m) return `${m[1]}-01-01`
  return null
}

const year = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.slice(0, 4)) : NaN
  return Number.isInteger(n) && n >= 1900 && n <= 2100 ? n : null
}

/** Cleans the model's answer into a LinkedinPerson; `url` is the page's own address. */
export function shapePerson(raw: unknown, url: string | null | undefined): LinkedinPerson {
  const r = obj(raw)
  const experience: LinkedinExperience[] = []
  if (Array.isArray(r.experience)) {
    for (const item of r.experience) {
      const e = obj(item)
      const title = str(e.title, 160)
      const company = str(e.company, 160)
      if (!title || !company) continue
      const current = e.is_current === true || (e.end_date == null && experience.length === 0 && e.is_current !== false)
      experience.push({
        title,
        company,
        start_date: isoMonth(e.start_date),
        end_date: current ? null : isoMonth(e.end_date),
        is_current: current,
        location: str(e.location, 120),
        description: str(e.description, 600),
      })
      if (experience.length >= 25) break
    }
  }
  const education: LinkedinEducation[] = []
  if (Array.isArray(r.education)) {
    for (const item of r.education) {
      const e = obj(item)
      const institution = str(e.institution, 160)
      if (!institution) continue
      education.push({
        institution,
        degree: str(e.degree, 120),
        field: str(e.field, 120),
        start_year: year(e.start_year),
        end_year: year(e.end_year),
      })
      if (education.length >= 10) break
    }
  }
  const current = experience.find((e) => e.is_current) ?? null
  return {
    linkedin_url: normalizeLinkedinUrl(url),
    name: str(r.name, 120),
    headline: str(r.headline, 220),
    current_title: str(r.current_title, 160) ?? current?.title ?? null,
    current_company: str(r.current_company, 160) ?? current?.company ?? null,
    location_city: str(r.location_city, 80),
    location_state: str(r.location_state, 80),
    location_country: str(r.location_country, 80),
    about: str(r.about, 1500),
    email: emailOf(r.email),
    phone: str(r.phone, 40),
    websites: list(r.websites, 5, 200),
    experience,
    education,
    skills: list(r.skills, 60, 80),
    languages: list(r.languages, 12, 60),
    open_to_work: r.open_to_work === true,
  }
}

function emailOf(v: unknown): string | null {
  const s = str(v, 120)?.toLowerCase() ?? null
  return s && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : null
}

/** What apply_candidate_update takes from a profile (never pay, never a guess). */
export function candidateFieldsFrom(p: LinkedinPerson): Record<string, unknown> {
  const f: Record<string, unknown> = {}
  if (p.name) f.candidate_name = p.name
  if (p.email) f.email = p.email
  if (p.phone) f.phone = p.phone
  if (p.linkedin_url) f.linkedin_url = p.linkedin_url
  if (p.current_title) f.role_current = p.current_title
  if (p.current_company) f.company_current = p.current_company
  if (p.location_city) f.location_city = p.location_city
  if (p.location_state) f.location_state = p.location_state
  if (p.location_country) f.location_country = p.location_country
  if (p.about) f.bio = p.about
  return f
}

/** candidate_work_experience rows for a profile's positions, each once. */
export function workRowsFrom(candidateId: string, p: LinkedinPerson) {
  const seen = new Set<string>()
  const rows: Array<{
    candidate_id: string
    company_name: string
    job_title: string
    start_date: string | null
    end_date: string | null
    is_current: boolean
    location: string | null
    description: string | null
  }> = []
  for (const e of p.experience) {
    const key = `${e.company.toLowerCase()}|${e.title.toLowerCase()}|${e.start_date ?? ''}`
    if (seen.has(key)) continue
    seen.add(key)
    rows.push({
      candidate_id: candidateId,
      company_name: e.company,
      job_title: e.title,
      start_date: e.start_date,
      end_date: e.end_date,
      is_current: e.is_current,
      location: e.location,
      description: e.description,
    })
  }
  return rows
}

/** A one-line description of the person for logs and toasts: "Priya Raman, Head of Design at Clera". */
export function personLine(p: LinkedinPerson): string {
  const who = p.name ?? 'This person'
  const role = [p.current_title, p.current_company].filter(Boolean).join(' at ')
  return role ? `${who}, ${role}` : who
}

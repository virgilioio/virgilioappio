/**
 * Sourcing criteria checks (phase 2, 2026-12-22, Allan: "parameters the agent should take a
 * really close look at and reason about, rather than hard coding a rule in stone").
 *
 * The criteria are plain words (sourcing_criteria: the playbook and each job's own). Gio reads
 * them and judges each person per criterion (met, not met, can't tell) with a line of evidence.
 * What this module does without the model:
 *   * tenureFacts: current title and company, months at the company (a promotion inside the same
 *     company counts) and months in the role, worked out from the profile's dates, so time is
 *     arithmetic and never the model's guess.
 *   * the prompts and the answer's shape (one line per criterion, matched back by its short id).
 *   * overallOf: passed when every must is met, failed when one isn't, unsure when one can't be told.
 *   * which criteria a search uses: the ones the recruiter approved in this conversation, else
 *     what applies to the job in the database (the playbook applies to every search).
 * Pure functions only (tests in src/lib/__tests__/sourcingChecks.test.ts), ASCII only.
 */

export type CriterionLevel = 'must' | 'prefer'
export type CriterionScope = 'playbook' | 'job' | 'search'

/** A criterion as a search uses it. `id` is the database row's, or `s_...` for one that lives only in a conversation. */
export interface SearchCriterion {
  id: string
  body: string
  level: CriterionLevel
  scope: CriterionScope
}

export type CheckVerdict = 'met' | 'not_met' | 'unknown'

export interface CriterionCheck {
  id: string
  body: string
  level: CriterionLevel
  verdict: CheckVerdict
  evidence: string
}

export type Overall = 'passed' | 'failed' | 'unsure'

export interface Position {
  title: string
  company: string
  start_date: string | null
  end_date: string | null
  is_current: boolean
}

/** What the server works out from a profile's dates, and the model is told to trust. */
export interface TenureFacts {
  current_title: string | null
  current_company: string | null
  /** Since when they are at the current company, counting every role there (YYYY-MM). */
  company_since: string | null
  months_at_company: number | null
  /** Since when they hold the current title there (YYYY-MM). */
  role_since: string | null
  months_in_role: number | null
  /** Other roles marked current (two jobs at once). */
  other_current: Array<{ title: string; company: string }>
  /** The current role has a start date. */
  dated: boolean
}

/** Criteria at most per search: more than this reads as a job description, not a checklist. */
export const CRITERIA_MAX = 12
/** People a list check judges in one model call. */
export const ROWS_PER_JUDGE = 25
/** Checks a person may run a day across conversations (each opens a short model call). */
export const CHECKS_PER_DAY = 400
const EVIDENCE_MAX = 160

// ---------- dates ----------

function ym(date: string | null | undefined): { y: number; m: number } | null {
  if (typeof date !== 'string') return null
  const m = date.match(/^(\d{4})-(\d{2})/)
  if (!m) return null
  const y = Number(m[1])
  const mo = Number(m[2])
  if (y < 1900 || y > 2100 || mo < 1 || mo > 12) return null
  return { y, m: mo }
}

/**
 * Months from a start month to today, counting both ends, as LinkedIn does: Jan 2025 to
 * Dec 2025 is 12 ("1 yr"), a role that started this month is 1.
 */
export function monthsSince(start: string | null | undefined, today: Date): number | null {
  const s = ym(start)
  if (!s) return null
  const n = (today.getUTCFullYear() - s.y) * 12 + (today.getUTCMonth() + 1 - s.m) + 1
  return n >= 1 ? n : null
}

/** Whole months between two month dates (b after a): 0 for the same month. */
function monthGap(a: string, b: string): number | null {
  const x = ym(a)
  const y = ym(b)
  if (!x || !y) return null
  return (y.y - x.y) * 12 + (y.m - x.m)
}

/** A company name as compared: lower case, no accents, punctuation or legal suffix. */
export function companyKey(name: string | null | undefined): string {
  if (!name) return ''
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(inc|llc|ltd|limited|pvt|private|plc|corp|corporation|co|company|gmbh|sa|de|cv|sas|srl|bv|ag|technologies|technology|tech|group)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** YYYY-MM of a date, for the facts line. */
function monthOf(date: string | null): string | null {
  const s = ym(date)
  return s ? `${s.y}-${String(s.m).padStart(2, '0')}` : null
}

/** Positions that end within this many months of the next one at the same company still count as one stretch there. */
const SAME_COMPANY_GAP = 3

/**
 * The facts a tenure criterion needs, from the profile's positions. The current role is the one
 * at the company the profile names as current (else the first marked current); the time at the
 * company walks back through every earlier role at the same company that runs into it, so a
 * promotion keeps the count going.
 */
export function tenureFacts(positions: Position[], today: Date, hint: { title?: string | null; company?: string | null } = {}): TenureFacts {
  const current = positions.filter((p) => p.is_current)
  const hintKey = companyKey(hint.company)
  const primary = (hintKey ? current.find((p) => companyKey(p.company) === hintKey) : null) ?? current[0] ?? null
  if (!primary) {
    return {
      current_title: hint.title ?? null,
      current_company: hint.company ?? null,
      company_since: null,
      months_at_company: null,
      role_since: null,
      months_in_role: null,
      other_current: [],
      dated: false,
    }
  }
  const key = companyKey(primary.company)
  let since = primary.start_date && ym(primary.start_date) ? primary.start_date : null
  if (since) {
    const same = positions.filter((p) => p !== primary && companyKey(p.company) === key && ym(p.start_date))
    let moved = true
    while (moved) {
      moved = false
      for (const p of same) {
        const start = p.start_date as string
        if ((monthGap(start, since) ?? 0) <= 0) continue
        const end = p.is_current || !p.end_date ? since : p.end_date
        const gap = monthGap(end, since)
        if (gap !== null && gap <= SAME_COMPANY_GAP) {
          since = start
          moved = true
        }
      }
    }
  }
  return {
    current_title: primary.title,
    current_company: primary.company,
    company_since: monthOf(since),
    months_at_company: monthsSince(since, today),
    role_since: monthOf(primary.start_date),
    months_in_role: monthsSince(primary.start_date, today),
    other_current: current.filter((p) => p !== primary).map((p) => ({ title: p.title, company: p.company })).slice(0, 3),
    dated: !!ym(primary.start_date),
  }
}

/** "1 yr 2 mos", "10 mos", "1 mo": LinkedIn's way, so the recruiter reads what the profile shows. */
export function durationText(months: number | null): string | null {
  if (months == null) return null
  const y = Math.floor(months / 12)
  const m = months % 12
  const parts: string[] = []
  if (y) parts.push(`${y} yr${y === 1 ? '' : 's'}`)
  if (m || !y) parts.push(`${m} mo${m === 1 ? '' : 's'}`)
  return parts.join(' ')
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
function monthLabel(v: string | null): string | null {
  const s = ym(v)
  return s ? `${MONTHS[s.m - 1]} ${s.y}` : null
}

/** The facts as the model reads them. */
export function factsText(f: TenureFacts): string {
  const lines: string[] = []
  if (!f.current_title && !f.current_company) return 'FACTS: the profile shows no current role.'
  const role = [f.current_title, f.current_company].filter(Boolean).join(' at ')
  lines.push(`Current role: ${role}`)
  if (!f.dated) lines.push('The profile shows no start date for the current role: time in the role and at the company are unknown.')
  else {
    lines.push(`In this role since ${monthLabel(f.role_since)}: ${durationText(f.months_in_role)} (${f.months_in_role} months).`)
    lines.push(`At ${f.current_company} since ${monthLabel(f.company_since)}, counting every role there: ${durationText(f.months_at_company)} (${f.months_at_company} months).`)
  }
  if (f.other_current.length) lines.push(`Also marked current: ${f.other_current.map((o) => `${o.title} at ${o.company}`).join('; ')}.`)
  return ['FACTS (worked out from the profile\'s dates; use these, never your own date arithmetic)', ...lines].join('\n')
}

// ---------- which criteria a search uses ----------

/** Where a search's criteria are kept on the conversation: one set per job, `pool` for the talent pool. */
export function criteriaKey(jobId: string | null | undefined): string {
  return jobId ? `job:${jobId}` : 'pool'
}

function clean(v: unknown, max: number): string {
  return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : ''
}

/** A criteria list as kept on the run or sent back by the card; anything malformed is dropped. */
export function criteriaFrom(raw: unknown): SearchCriterion[] {
  if (!Array.isArray(raw)) return []
  const out: SearchCriterion[] = []
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue
    const x = r as Record<string, unknown>
    const body = clean(x.body, 400)
    const id = clean(x.id, 80)
    if (body.length < 3 || !id) continue
    out.push({ id, body, level: x.level === 'prefer' ? 'prefer' : 'must', scope: x.scope === 'playbook' || x.scope === 'job' ? x.scope : 'search' })
    if (out.length >= CRITERIA_MAX) break
  }
  return out
}

/** What the recruiter approved for this search in this conversation, or null when nothing was. */
export function approvedCriteria(context: Record<string, unknown> | null | undefined, key: string): SearchCriterion[] | null {
  const all = context && typeof context.criteria === 'object' && context.criteria ? (context.criteria as Record<string, unknown>) : null
  const set = all && all[key] && typeof all[key] === 'object' ? (all[key] as { items?: unknown }) : null
  return set ? criteriaFrom(set.items) : null
}

/** A row of sourcing_criteria_for, as the database answers. */
export interface CriteriaRow {
  id: string
  scope: 'playbook' | 'job'
  body: string
  level: CriterionLevel
  active: boolean
  applies: boolean
  position: number
  origin: string
  can_edit: boolean
}

export function criteriaRowsFrom(raw: unknown): CriteriaRow[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((r): r is Record<string, unknown> => !!r && typeof r === 'object' && typeof (r as { id?: unknown }).id === 'string' && typeof (r as { body?: unknown }).body === 'string')
    .map((r) => ({
      id: r.id as string,
      scope: r.scope === 'job' ? 'job' : 'playbook',
      body: clean(r.body, 400),
      level: r.level === 'prefer' ? 'prefer' : 'must',
      active: r.active !== false,
      applies: r.applies === true,
      position: typeof r.position === 'number' ? r.position : 0,
      origin: typeof r.origin === 'string' ? r.origin : 'person',
      can_edit: r.can_edit === true,
    }))
}

/** What applies to a search from the database alone: standing criteria and the job's own, switched on and not set aside. */
export function appliedFromRows(rows: CriteriaRow[]): SearchCriterion[] {
  return rows.filter((r) => r.applies).slice(0, CRITERIA_MAX).map((r) => ({ id: r.id, body: r.body, level: r.level, scope: r.scope }))
}

/** A job approved before needs no card: it has criteria of its own that someone wrote or accepted. */
export function jobApprovedBefore(rows: CriteriaRow[]): boolean {
  return rows.some((r) => r.scope === 'job' && (r.origin === 'person' || r.origin === 'gio'))
}

// ---------- the criteria card ----------

/** One line on the "What I'll check" card. `key` is stable for the card; `id` is the database row's when there is one. */
export interface CardCriterion {
  key: string
  id: string | null
  scope: 'playbook' | 'job' | 'new'
  body: string
  level: CriterionLevel
  /** Used for this search (a standing criterion can be set aside for the job). */
  on: boolean
  /** The recruiter may change its words and level here (job criteria they may edit, and new ones). */
  editable: boolean
}

function sameBody(a: string, b: string): boolean {
  const k = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  return k(a) === k(b)
}

/** The card's lines: standing criteria, the job's own, then Gio's suggestions that aren't already there. */
export function cardCriteria(rows: CriteriaRow[], suggestions: unknown, canEditJob: boolean, hasJob: boolean): CardCriterion[] {
  const out: CardCriterion[] = []
  for (const r of rows) {
    if (r.scope === 'job' && !r.active) continue
    out.push({ key: `db_${r.id}`, id: r.id, scope: r.scope, body: r.body, level: r.level, on: r.applies, editable: r.scope === 'job' ? r.can_edit : false })
  }
  const list = Array.isArray(suggestions) ? suggestions : []
  let n = 0
  for (const s of list) {
    if (!s || typeof s !== 'object') continue
    const body = clean((s as { body?: unknown }).body, 400)
    if (body.length < 3 || out.some((o) => sameBody(o.body, body))) continue
    out.push({ key: `new_${++n}`, id: null, scope: 'new', body, level: (s as { level?: unknown }).level === 'prefer' ? 'prefer' : 'must', on: true, editable: hasJob ? canEditJob : true })
    if (out.length >= CRITERIA_MAX) break
  }
  return out
}

/** What the recruiter left on the card, checked against what it offered. */
export interface CardAnswerLine {
  key: string
  body: string
  level: CriterionLevel
  on: boolean
  removed: boolean
}

export function cardAnswerFrom(raw: unknown, offered: CardCriterion[]): { ok: true; lines: CardAnswerLine[] } | { ok: false; why: string } {
  const items = raw && typeof raw === 'object' && Array.isArray((raw as { items?: unknown }).items) ? ((raw as { items: unknown[] }).items) : null
  if (!items) return { ok: false, why: 'The card sent nothing back.' }
  const lines: CardAnswerLine[] = []
  let added = 0
  for (const it of items) {
    if (!it || typeof it !== 'object') continue
    const x = it as Record<string, unknown>
    const key = clean(x.key, 40)
    const was = offered.find((o) => o.key === key)
    const removed = x.removed === true
    let body = clean(x.body, 400)
    const fresh = !was && key.startsWith('own_')
    if (!was && !fresh) continue
    if (fresh) {
      if (removed) continue
      if (++added > CRITERIA_MAX) break
    }
    // Words and level change only where the card let them.
    const editable = fresh || (was?.editable ?? false)
    if (!editable) body = was!.body
    if (!removed && (x.on !== false) && body.length < 3) return { ok: false, why: 'Write each criterion in a few words, or remove it.' }
    lines.push({
      key,
      body,
      level: editable ? (x.level === 'prefer' ? 'prefer' : 'must') : was!.level,
      on: removed ? false : x.on !== false,
      removed: removed && (fresh || was?.scope !== 'playbook'),
    })
  }
  const live = lines.filter((l) => l.on && !l.removed)
  if (live.length > CRITERIA_MAX) return { ok: false, why: `Keep it to ${CRITERIA_MAX} criteria or fewer.` }
  return { ok: true, lines }
}

// ---------- judging ----------

/** The short ids the model sees (c1, c2...): never the database ids. */
export function shortIds(criteria: SearchCriterion[]): string[] {
  return criteria.map((_, i) => `c${i + 1}`)
}

export function criteriaBlock(criteria: SearchCriterion[]): string {
  const ids = shortIds(criteria)
  return criteria.map((c, i) => `[${ids[i]}] (${c.level === 'must' ? 'MUST' : 'PREFER'}) ${c.body}`).join('\n')
}

const VERDICT_SCHEMA = {
  type: 'object',
  properties: {
    id: { type: 'string', description: 'The criterion\'s id in brackets, e.g. c1.' },
    verdict: { type: 'string', enum: ['met', 'not_met', 'unknown'] },
    evidence: { type: 'string', description: 'One short line from what you read, under 140 characters.' },
  },
  required: ['id', 'verdict', 'evidence'],
  additionalProperties: false,
}

export const PERSON_JUDGE_SCHEMA = {
  type: 'object',
  properties: { checks: { type: 'array', items: VERDICT_SCHEMA } },
  required: ['checks'],
  additionalProperties: false,
}

export const ROWS_JUDGE_SCHEMA = {
  type: 'object',
  properties: {
    people: {
      type: 'array',
      items: {
        type: 'object',
        properties: { key: { type: 'string' }, checks: { type: 'array', items: VERDICT_SCHEMA } },
        required: ['key', 'checks'],
        additionalProperties: false,
      },
    },
  },
  required: ['people'],
  additionalProperties: false,
}

const JUDGE_RULES = [
  'For each criterion answer met, not_met or unknown, with one short line of evidence in plain English (under 140 characters): what you read that decides it, e.g. "Account Executive at Rippling since Mar 2025" or "8 months at Keka; needs 12".',
  'unknown when what you have doesn\'t show it. Never guess, and never count something as met because it is likely.',
  'Judge what the person does now: their current role, not past roles, a headline that says what they want next, or a course.',
  'A title means the job they hold: an Account Executive, a manager or a founder is not an SDR or BDR, whatever their headline says they did before. Read the title and the role\'s description together; a title alone that names the work ("Sales Development Representative", "BDR") is enough.',
  'Time at the company counts every role there (a promotion keeps the count going). Use the FACTS for any time or tenure: they were worked out from the profile\'s dates.',
  'A criterion that is about something else entirely (a country, a language, a tool) is judged only on what is written.',
]

export const PERSON_JUDGE_SYSTEM = [
  'You check one person, from their LinkedIn profile or their record in Gio, against a recruiter\'s sourcing criteria.',
  ...JUDGE_RULES,
  'Answer every criterion, once, by its id.',
].join('\n')

export const ROWS_JUDGE_SYSTEM = [
  'You check people from a search results page against a recruiter\'s sourcing criteria. For each person you see only what the row shows: name, headline or current title, company and place.',
  ...JUDGE_RULES,
  'Anything a row can\'t show, such as time at the company or in the role, is unknown: it is checked when their profile is opened. Mark not_met only when the row itself shows it (a current title that is clearly another job).',
  'Answer every person by their key, and every criterion for each, by its id.',
].join('\n')

/** A profile as the judge reads it: who, what they do now, their positions with dates, and a little more. */
export function profileText(p: {
  name?: string | null
  headline?: string | null
  current_title?: string | null
  current_company?: string | null
  location?: string | null
  about?: string | null
  skills?: string[] | null
  experience?: Array<Position & { description?: string | null }>
}): string {
  const lines: string[] = []
  if (p.name) lines.push(`Name: ${p.name}`)
  if (p.headline) lines.push(`Headline: ${p.headline}`)
  const now = [p.current_title, p.current_company].filter(Boolean).join(' at ')
  if (now) lines.push(`Current: ${now}`)
  if (p.location) lines.push(`Place: ${p.location}`)
  const exp = (p.experience ?? []).slice(0, 12)
  if (exp.length) {
    lines.push('Positions:')
    for (const e of exp) {
      const when = [monthLabel(e.start_date) ?? '?', e.is_current ? 'Present' : (monthLabel(e.end_date) ?? '?')].join(' - ')
      lines.push(`- ${e.title} at ${e.company} (${when})${e.description ? `: ${e.description.replace(/\s+/g, ' ').slice(0, 280)}` : ''}`)
    }
  }
  if (p.about) lines.push(`About: ${p.about.replace(/\s+/g, ' ').slice(0, 700)}`)
  if (p.skills?.length) lines.push(`Skills: ${p.skills.slice(0, 25).join(', ')}`)
  return lines.join('\n')
}

/** A search row as the list check reads it. */
export function rowText(r: { key: string; name: string; title: string | null; company: string | null; location: string | null; headline?: string | null }): string {
  return [`key ${r.key}`, r.name, r.headline ?? null, [r.title, r.company].filter(Boolean).join(' at ') || null, r.location].filter(Boolean).join(' | ')
}

function verdictOf(v: unknown): CheckVerdict {
  return v === 'met' || v === 'not_met' ? v : 'unknown'
}

/** The model's answer for one person, matched back to the criteria; any criterion it skipped is unknown. */
export function checksFrom(raw: unknown, criteria: SearchCriterion[]): CriterionCheck[] {
  const list = raw && typeof raw === 'object' && Array.isArray((raw as { checks?: unknown }).checks) ? (raw as { checks: unknown[] }).checks : Array.isArray(raw) ? raw : []
  const ids = shortIds(criteria)
  return criteria.map((c, i) => {
    const hit = list.find((x) => x && typeof x === 'object' && clean((x as { id?: unknown }).id, 10).replace(/[[\]]/g, '').toLowerCase() === ids[i]) as Record<string, unknown> | undefined
    return {
      id: c.id,
      body: c.body,
      level: c.level,
      verdict: hit ? verdictOf(hit.verdict) : 'unknown',
      evidence: hit ? clean(hit.evidence, EVIDENCE_MAX) || (hit.verdict === 'unknown' ? 'Not shown' : '') : 'Not checked',
    }
  })
}

/** The list check's answer: checks per row key. */
export function rowChecksFrom(raw: unknown, criteria: SearchCriterion[]): Map<string, CriterionCheck[]> {
  const people = raw && typeof raw === 'object' && Array.isArray((raw as { people?: unknown }).people) ? (raw as { people: unknown[] }).people : []
  const out = new Map<string, CriterionCheck[]>()
  for (const p of people) {
    if (!p || typeof p !== 'object') continue
    const key = clean((p as { key?: unknown }).key, 80).replace(/^key\s+/, '')
    if (key) out.set(key, checksFrom(p, criteria))
  }
  return out
}

/** passed: every must met; failed: a must not met; unsure: no must failed but one can't be told. Preferences never decide. */
export function overallOf(checks: CriterionCheck[]): Overall {
  const musts = checks.filter((c) => c.level === 'must')
  if (musts.some((c) => c.verdict === 'not_met')) return 'failed'
  if (musts.some((c) => c.verdict === 'unknown')) return 'unsure'
  return 'passed'
}

/** The words under someone who didn't make it: the first must they failed, or the first one Gio couldn't confirm. */
export function reasonOf(checks: CriterionCheck[]): string | null {
  const failed = checks.find((c) => c.level === 'must' && c.verdict === 'not_met')
  if (failed) return clean(failed.evidence || failed.body, EVIDENCE_MAX)
  const unsure = checks.find((c) => c.level === 'must' && c.verdict === 'unknown')
  if (unsure) return clean(`Couldn't confirm: ${unsure.body}`, EVIDENCE_MAX)
  return null
}

/** On a search row: left out only when the row itself shows a must isn't met (tenure is checked on save). */
export function rowOut(checks: CriterionCheck[]): string | null {
  const failed = checks.find((c) => c.level === 'must' && c.verdict === 'not_met')
  return failed ? clean(failed.evidence || failed.body, EVIDENCE_MAX) : null
}

/** A person's key on a check: their LinkedIn address, else their Gio record. */
export function personKey(linkedinUrl: string | null | undefined, candidateId: string | null | undefined): string | null {
  if (linkedinUrl) return `li:${linkedinUrl.toLowerCase().replace(/\/+$/, '')}`
  if (candidateId) return `cand:${candidateId}`
  return null
}

/** The first JSON object in a model's text (structured output, with a fence or words around it at worst). */
export function jsonFromText(text: string): unknown {
  const t = text.trim()
  try {
    return JSON.parse(t)
  } catch {
    const a = t.indexOf('{')
    const b = t.lastIndexOf('}')
    if (a >= 0 && b > a) {
      try {
        return JSON.parse(t.slice(a, b + 1))
      } catch {
        return null
      }
    }
    return null
  }
}

/**
 * A job as Gio reads it in one piece (Gio Helper chat shell, 2026-12-18): the
 * details, the hiring plan, who is in each stage with their Gio Fit, the team
 * and the openings. The side panel's "@job" puts this in front of the agent;
 * the `job_brief` tool reads it on request.
 *
 * Reads run under the caller's own client (RLS): a job they cannot open stays
 * closed. The rendering is pure and tested from
 * src/lib/__tests__/jobContext.test.ts. ASCII only.
 */

export interface BriefStage {
  id: string
  name: string
  position: number
  entry: boolean
  count: number
}

export interface BriefCandidate {
  id: string
  name: string
  title: string | null
  company: string | null
  location: string | null
  stage_id: string | null
  stage_name: string | null
  status: string | null
  fit: number | null
  days_in_stage: number | null
  has_email: boolean
  has_linkedin: boolean
}

export interface BriefTeam {
  role: string
  name: string
}

export interface JobBrief {
  id: string
  title: string
  job_code: string | null
  client: string | null
  status: string | null
  department: string | null
  description: string | null
  location: string | null
  additional_locations: string[]
  work_mode: string | null
  employment_type: string | null
  min_years: number | null
  max_years: number | null
  salary_min: number | null
  salary_max: number | null
  currency: string | null
  salary_period: string | null
  skills: string[]
  skill_priorities: Record<string, string> | null
  target_fill_date: string | null
  created_at: string | null
  openings_open: number
  openings_filled: number
  stages: BriefStage[]
  candidates: BriefCandidate[]
  rejected: number
  hired: number
  offered: number
  team: BriefTeam[]
}

/** Active candidates listed per brief; the rest are counted. */
export const BRIEF_ACTIVE_LIMIT = 60
export const BRIEF_DESCRIPTION_MAX = 1500
export const BRIEF_MAX_CHARS = 9000
/** Jobs one message may tag. */
export const BRIEF_TAGS_PER_MESSAGE = 2

const ROLE_WORDS: Record<string, string> = {
  recruiter: 'Recruiter',
  sourcer: 'Sourcer',
  hiring_manager: 'Hiring manager',
  interviewer: 'Interviewer',
  coordinator: 'Coordinator',
}

export function roleWord(role: string | null | undefined): string {
  if (!role) return 'Interviewer'
  return ROLE_WORDS[role] ?? role.replace(/_/g, ' ')
}

export function daysSince(iso: string | null | undefined, now = new Date()): number | null {
  if (!iso) return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  return Math.max(0, Math.round((now.getTime() - d.getTime()) / 86400000))
}

/** The description as plain text, cut for the brief. */
export function descriptionText(html: string | null | undefined, max = BRIEF_DESCRIPTION_MAX): string | null {
  if (!html) return null
  const text = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '- ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  if (!text) return null
  return text.length > max ? text.slice(0, max).trim() + '...' : text
}

function pay(b: JobBrief): string | null {
  if (b.salary_min == null && b.salary_max == null) return null
  const cur = (b.currency || 'USD').toUpperCase()
  const per = b.salary_period === 'monthly' ? 'per month' : 'per year'
  return `${cur} ${b.salary_min ?? '?'}-${b.salary_max ?? '?'} ${per}`
}

/** The brief as the model reads it. */
export function renderJobBrief(b: JobBrief, max = BRIEF_MAX_CHARS): string {
  const lines: string[] = []
  lines.push(`JOB: ${b.title}${b.job_code ? ` (${b.job_code})` : ''}${b.client ? ` for ${b.client}` : ''} | id ${b.id}`)
  const facts: string[] = []
  if (b.status) facts.push(`status ${b.status}`)
  if (b.department) facts.push(b.department)
  const places = [b.location, ...b.additional_locations].filter((p): p is string => !!p && !!p.trim())
  if (places.length) facts.push(`where ${places.join(' / ')}${b.work_mode ? ` (${b.work_mode.replace(/_/g, ' ')})` : ''}`)
  else if (b.work_mode) facts.push(b.work_mode.replace(/_/g, ' '))
  if (b.employment_type) facts.push(b.employment_type.replace(/_/g, ' '))
  if (b.min_years != null || b.max_years != null) facts.push(`${b.min_years ?? '?'}-${b.max_years ?? '?'} years`)
  const p = pay(b)
  if (p) facts.push(`pay ${p}`)
  if (b.target_fill_date) facts.push(`target hire ${b.target_fill_date.slice(0, 10)}`)
  const open = daysSince(b.created_at)
  if (open != null) facts.push(`open ${open}d`)
  facts.push(`openings ${b.openings_open} open${b.openings_filled ? `, ${b.openings_filled} filled` : ''}`)
  lines.push(`  ${facts.join(' | ')}`)
  if (b.skills.length) {
    const pr = b.skill_priorities ?? {}
    const must = b.skills.filter((s) => pr[s] === 'must')
    const rest = b.skills.filter((s) => pr[s] !== 'must')
    if (must.length) lines.push(`  must-have skills: ${must.join(', ')}`)
    if (rest.length) lines.push(`  other skills: ${rest.slice(0, 15).join(', ')}`)
  }
  if (b.team.length) lines.push(`  team: ${b.team.map((t) => `${t.name} (${t.role})`).join(', ')}`)
  if (b.description) {
    lines.push('  description:')
    for (const l of b.description.split('\n')) lines.push(`    ${l}`)
  }
  lines.push('')
  if (b.stages.length) {
    lines.push('PLAN (in order; new people enter the stage marked entry; use the stage id to add someone to it)')
    for (const s of b.stages) lines.push(`  ${s.position}. ${s.name}${s.entry ? ' (entry)' : ''} | ${s.count} in stage | stage id ${s.id}`)
    lines.push('')
  }
  const active = b.candidates
  lines.push(`PIPELINE: ${active.length} active${b.offered ? ` (${b.offered} at offer)` : ''} | ${b.hired} hired | ${b.rejected} rejected`)
  const shown = active.slice(0, BRIEF_ACTIVE_LIMIT)
  let current: string | null = null
  for (const c of shown) {
    const stage = c.stage_name ?? 'No stage'
    if (stage !== current) {
      lines.push(`  ${stage}:`)
      current = stage
    }
    const bits: string[] = []
    const role = [c.title, c.company].filter(Boolean).join(' @ ')
    if (role) bits.push(role)
    if (c.location) bits.push(c.location)
    bits.push(c.fit != null ? `Gio Fit ${c.fit}` : 'no Gio Fit yet')
    if (c.days_in_stage != null) bits.push(`${c.days_in_stage}d in stage`)
    if (c.status && c.status !== 'active') bits.push(c.status)
    const has = [c.has_email ? 'email' : null, c.has_linkedin ? 'linkedin' : null].filter(Boolean)
    if (has.length) bits.push(`has ${has.join('/')}`)
    lines.push(`    - ${c.name} | ${bits.join(' | ')} | candidate id ${c.id}`)
  }
  if (active.length > shown.length) lines.push(`  ... and ${active.length - shown.length} more active candidates (ask for a stage to see them)`)
  let text = lines.join('\n')
  if (text.length > max) text = text.slice(0, max) + '\n... [cut]'
  return text
}

/** One line for a job tag, as the panel's chip reads it. */
export function briefLine(b: JobBrief): string {
  return `${b.title}${b.job_code ? ` (${b.job_code})` : ''}: ${b.candidates.length} active, ${b.stages.length} stages`
}

// ---------- reads ----------

type Row = Record<string, unknown>

// deno-lint-ignore no-explicit-any
type Client = any

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null)
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && !Number.isNaN(Number(v)) ? Number(v) : null)

/**
 * Reads a job the caller can open into a JobBrief; null when they can't.
 * `client` is the caller's own supabase client (RLS). `now` is for tests.
 */
export async function readJobBrief(client: Client, jobId: string, now = new Date()): Promise<JobBrief | null> {
  const { data: job } = await client
    .from('jobs')
    .select(
      'id, title, job_code, status, department, description, location, additional_locations, work_mode, employment_type, min_years_experience, max_years_experience, salary_min, salary_max, currency, salary_period, skills, skill_priorities, target_fill_date, created_at, organizations ( name )',
    )
    .eq('id', jobId)
    .is('deleted_at', null)
    .maybeSingle()
  if (!job) return null
  const j = job as Row

  const [stagesRes, entryRes, appsRes, teamRes, openingsRes] = await Promise.all([
    client
      .from('job_hiring_stages')
      .select('id, position, custom_stage_name, job_stages!job_hiring_stages_stage_id_fkey ( stage_name )')
      .eq('job_id', jobId)
      .is('removed_at', null)
      .order('position'),
    client.rpc('job_entry_stage', { p_job: jobId }),
    client
      .from('job_candidate_associations')
      .select('id, candidate_id, current_stage_id, status, created_at, entered_stage_at, rejected_at, hired_at, offered_at, ai_fit_score')
      .eq('job_id', jobId)
      .limit(600),
    client.from('job_assignments').select('role, user_id').eq('job_id', jobId).is('deleted_at', null),
    client.from('job_openings').select('id, filled_at, cancelled_at').eq('job_id', jobId),
  ])

  const stageRows = (stagesRes.data ?? []) as Row[]
  const entryId = (entryRes.data as string | null) ?? (stageRows[0]?.id as string | undefined) ?? null
  const apps = (appsRes.data ?? []) as Row[]
  const stageName = new Map<string, string>()
  for (const s of stageRows) {
    const inner = s.job_stages as Row | Row[] | null
    const base = Array.isArray(inner) ? inner[0] : inner
    stageName.set(String(s.id), str(s.custom_stage_name) ?? str(base?.stage_name) ?? 'Stage')
  }

  const activeApps = apps.filter((a) => !a.rejected_at && !a.hired_at && String(a.status ?? 'active') !== 'rejected' && String(a.status ?? '') !== 'withdrawn')
  const ids = [...new Set(activeApps.map((a) => String(a.candidate_id)))]
  const candidates = new Map<string, Row>()
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await client
      .from('candidates')
      .select('id, candidate_name, current_job_title, role_current, company_current, location_city, location_country, email, linkedin_url')
      .in('id', ids.slice(i, i + 200))
    for (const c of (data ?? []) as Row[]) candidates.set(String(c.id), c)
  }

  const team = (teamRes.data ?? []) as Row[]
  const userIds = [...new Set(team.map((t) => String(t.user_id)))]
  const names = new Map<string, string>()
  if (userIds.length) {
    const { data } = await client.from('profiles').select('id, full_name').in('id', userIds)
    for (const p of (data ?? []) as Row[]) if (str(p.full_name)) names.set(String(p.id), p.full_name as string)
  }

  const counts = new Map<string, number>()
  for (const a of activeApps) {
    const k = a.current_stage_id ? String(a.current_stage_id) : 'none'
    counts.set(k, (counts.get(k) ?? 0) + 1)
  }
  const stages: BriefStage[] = stageRows.map((s, i) => ({
    id: String(s.id),
    name: stageName.get(String(s.id)) ?? 'Stage',
    position: i + 1,
    entry: String(s.id) === entryId,
    count: counts.get(String(s.id)) ?? 0,
  }))
  const order = new Map(stages.map((s, i) => [s.id, i]))

  const list: BriefCandidate[] = activeApps
    .map((a) => {
      const c = candidates.get(String(a.candidate_id)) ?? {}
      const sid = a.current_stage_id ? String(a.current_stage_id) : null
      const loc = [str(c.location_city), str(c.location_country)].filter(Boolean).join(', ')
      return {
        id: String(a.candidate_id),
        name: str(c.candidate_name) ?? 'Unnamed candidate',
        title: str(c.current_job_title) ?? str(c.role_current),
        company: str(c.company_current),
        location: loc || null,
        stage_id: sid,
        stage_name: sid ? stageName.get(sid) ?? null : null,
        status: str(a.status),
        fit: num(a.ai_fit_score) != null ? Math.round(num(a.ai_fit_score) as number) : null,
        days_in_stage: daysSince(str(a.entered_stage_at) ?? str(a.created_at), now),
        has_email: !!str(c.email),
        has_linkedin: !!str(c.linkedin_url),
      }
    })
    .sort((x, y) => {
      const ox = x.stage_id ? order.get(x.stage_id) ?? 999 : 999
      const oy = y.stage_id ? order.get(y.stage_id) ?? 999 : 999
      if (ox !== oy) return ox - oy
      return (y.fit ?? -1) - (x.fit ?? -1)
    })

  const openings = (openingsRes.data ?? []) as Row[]
  const org = j.organizations as Row | Row[] | null
  const client_ = Array.isArray(org) ? org[0] : org
  const skills = Array.isArray(j.skills) ? (j.skills as unknown[]).filter((s): s is string => typeof s === 'string') : []
  const roleRank: Record<string, number> = { recruiter: 0, sourcer: 1, hiring_manager: 2, coordinator: 3, interviewer: 4 }

  return {
    id: String(j.id),
    title: str(j.title) ?? 'Untitled job',
    job_code: str(j.job_code),
    client: str(client_?.name),
    status: str(j.status),
    department: str(j.department),
    description: descriptionText(str(j.description)),
    location: str(j.location),
    additional_locations: Array.isArray(j.additional_locations) ? (j.additional_locations as unknown[]).filter((s): s is string => typeof s === 'string') : [],
    work_mode: str(j.work_mode),
    employment_type: str(j.employment_type),
    min_years: num(j.min_years_experience),
    max_years: num(j.max_years_experience),
    salary_min: num(j.salary_min),
    salary_max: num(j.salary_max),
    currency: str(j.currency),
    salary_period: str(j.salary_period),
    skills,
    skill_priorities: j.skill_priorities && typeof j.skill_priorities === 'object' ? (j.skill_priorities as Record<string, string>) : null,
    target_fill_date: str(j.target_fill_date),
    created_at: str(j.created_at),
    openings_open: openings.filter((o) => !o.filled_at && !o.cancelled_at).length,
    openings_filled: openings.filter((o) => !!o.filled_at).length,
    stages,
    candidates: list,
    rejected: apps.filter((a) => !!a.rejected_at || String(a.status ?? '') === 'rejected').length,
    hired: apps.filter((a) => !!a.hired_at).length,
    offered: activeApps.filter((a) => !!a.offered_at || String(a.status ?? '') === 'offer').length,
    team: team
      .map((t) => ({ role: str(t.role) ?? 'interviewer', name: names.get(String(t.user_id)) ?? 'A teammate' }))
      .sort((a, b) => (roleRank[a.role] ?? 9) - (roleRank[b.role] ?? 9))
      .map((t) => ({ role: roleWord(t.role), name: t.name })),
  }
}

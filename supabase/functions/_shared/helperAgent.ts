/**
 * Gio Helper, the agent behind the chat (phase 3a 2026-12-18, chat shell the
 * same day): the pure rules behind the panel's conversation with Gio. Kept
 * apart from the helper-agent Edge Function so they can be tested from
 * src/lib/__tests__/helperAgent.test.ts. ASCII only.
 *
 * - A thread is one helper_runs row: the recruiter's messages (turns), the
 *   model transcript, the steps the panel shows, a question waiting, the
 *   permissions a yes gave, usage.
 * - What Gio may do on its own and what needs a yes (the gates): adding more
 *   than a handful of people in one thread, spending credits. The server
 *   checks these, never the model.
 * - The tools the model sees, the system prompt, the context block, the page
 *   note on each message and the job briefs a tag brings in.
 * - The words the panel shows for each step (server-written, never the model's).
 * - Caps: tokens and model calls per thread, messages per thread, threads per
 *   person per day, a stretch's budget.
 */
import { type AskDossier, type AskJob, type AskPerson, dossierBlock, personBlock } from './helperGio.ts'

export const AGENT_MODEL = 'claude-opus-5-5'
export const AGENT_EFFORT = 'medium'
export const AGENT_MAX_OUTPUT = 4096
/** Tokens a thread may use in all (input, output and cache traffic). */
export const RUN_TOKEN_CAP = 800_000
/** Threads a person may start per day. */
export const RUNS_PER_DAY = 20
/** Model calls a thread may make before Gio stops. */
export const TURNS_PER_RUN = 120
/** Messages the recruiter may send in one thread. */
export const MESSAGES_PER_THREAD = 60
/** Threads the panel lists: the last N days. */
export const THREAD_LIST_DAYS = 7
/** How long one server call keeps working before it hands back to the panel. */
export const STEP_BUDGET_MS = 75_000
/** Model calls in one server call, whatever the clock says. */
export const ROUNDS_PER_STEP = 8
/** People Gio may add in one thread before it asks. */
export const FREE_ADDS = 5
/** The most a tool result hands the model. */
export const TOOL_RESULT_MAX = 6000
export const GOAL_MAX = 2000
/** A lease on a run while a server call works on it. */
export const LEASE_MS = 240_000
/** Rows a list card carries. */
export const LIST_ROWS_MAX = 10
export const PICKS_MAX = 10

export type RunStatus = 'running' | 'waiting' | 'done' | 'stopped' | 'failed'
export type StepKind = 'tool' | 'note' | 'ask' | 'report' | 'list'
export type StepState = 'running' | 'done' | 'failed' | 'waiting' | 'answered'

export interface ListRow {
  key: string
  name: string
  title: string | null
  company: string | null
  location: string | null
  lane: string | null
  candidate_id: string | null
  linkedin_url: string | null
  match_score: number | null
  country: string | null
  /** In the search's places: false when known to be outside them, null when nothing says. */
  in_place: boolean | null
}

export interface ListPick {
  key: string
  why: string | null
}

/** What a list card shows: the Find search, its first rows and Gio's picks. */
export interface ListData {
  project_id: string
  name: string
  url: string
  counts: { gio: number; pdl: number; apollo: number; total: number; outside: number }
  rows: ListRow[]
  title: string | null
  picks: ListPick[] | null
  /** The job the search is for, when it is one job's own search. */
  job: { id: string; title: string; job_code: string | null } | null
  /** The countries the search is for, as Find names them. */
  places: string[]
}

export interface Step {
  id: string
  kind: StepKind
  label: string
  detail: string | null
  state: StepState
  at: string
  /** The recruiter's message this step answers (1-based). */
  turn: number
  data?: ListData
}

export interface TurnJob {
  id: string
  title: string
  job_code: string | null
}

/** One message from the recruiter and Gio's reply to it. */
export interface Turn {
  n: number
  text: string
  jobs: TurnJob[]
  at: string
  reply: string | null
}

export type PermissionKind = 'add' | 'credits'

export interface Permission {
  id: string
  kind: PermissionKind
  count: number
  left: number
  at: string
}

/** A tool result held while the panel answers a question, sent with the answer. */
export interface HeldResult {
  type: 'tool_result'
  tool_use_id: string
  content: string
  is_error?: boolean
}

export interface PendingAsk {
  kind: 'ask'
  /** The ask_user tool call's id: the answer goes back as its result. */
  id: string
  question: string
  detail: string | null
  permission: PermissionKind | 'none'
  count: number | null
  held: HeldResult[]
}

/** Browser steps (later): steps the extension runs in the tab. */
export interface PendingBrowser {
  kind: 'browser'
  calls: Array<{ id: string; name: string; input: Record<string, unknown> }>
  held: HeldResult[]
}

export type Pending = PendingAsk | PendingBrowser

export interface Usage {
  turns: number
  input: number
  output: number
  cache_read: number
  cache_write: number
  model: string | null
  /** People added in this thread (a person already in the job counts too). */
  adds: number
  /** Contact detail lookups in this thread. */
  lookups: number
}

export const EMPTY_USAGE: Usage = { turns: 0, input: 0, output: 0, cache_read: 0, cache_write: 0, model: null, adds: 0, lookups: 0 }

export interface ModelUsage {
  input_tokens?: number | null
  output_tokens?: number | null
  cache_read_input_tokens?: number | null
  cache_creation_input_tokens?: number | null
}

export function addUsage(usage: Usage, u: ModelUsage | null | undefined, model: string | null): Usage {
  const n = (v: number | null | undefined) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
  return {
    ...usage,
    turns: usage.turns + 1,
    input: usage.input + n(u?.input_tokens),
    output: usage.output + n(u?.output_tokens),
    cache_read: usage.cache_read + n(u?.cache_read_input_tokens),
    cache_write: usage.cache_write + n(u?.cache_creation_input_tokens),
    model: model ?? usage.model,
  }
}

export function tokensUsed(usage: Usage): number {
  return usage.input + usage.output + usage.cache_read + usage.cache_write
}

export function overCap(usage: Usage): boolean {
  return tokensUsed(usage) >= RUN_TOKEN_CAP || usage.turns >= TURNS_PER_RUN
}

export function usageLine(usage: Usage): string {
  const k = (v: number) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))
  return `${usage.turns} turn${usage.turns === 1 ? '' : 's'} · ${k(tokensUsed(usage))} tokens`
}

// ---------- tools ----------

const S = { type: 'string' } as const
const SN = { type: ['string', 'null'] } as const

function tool(name: string, description: string, properties: Record<string, unknown>, required: string[]) {
  return {
    name,
    description,
    strict: true,
    input_schema: { type: 'object', properties, required, additionalProperties: false },
  }
}

/** The tools the model sees, in a fixed order (prompt caching keys on it). */
export const AGENT_TOOLS = [
  tool(
    'lookup_person',
    'Is this person already in Gio? Answers with their candidate record (id, contact details on file, the jobs they are in with stage and Gio Fit score) or exists=false. Look up by LinkedIn address or email; by candidate_id for someone already found.',
    { linkedin_url: SN, email: SN, name: SN, company: SN, candidate_id: SN },
    ['linkedin_url', 'email', 'name', 'company', 'candidate_id'],
  ),
  tool(
    'list_open_jobs',
    'The open jobs the person you work for can see: id, title, Job ID, client, skills (must-haves marked *), places, work mode, years and pay. The context already lists them; call this only when you need them again or they may have changed.',
    {},
    [],
  ),
  tool(
    'job_brief',
    'Everything about one job: details, must-haves, pay, the hiring plan with stage ids, who is in each stage with Gio Fit and days in stage, the team, the openings. A job the recruiter tagged with @ already comes with its brief in the message; call this for a job they only named.',
    { job_id: S },
    ['job_id'],
  ),
  tool(
    'job_stages',
    'The hiring plan of one job: its stages in order and the stage new people enter. job_brief includes this; call this alone when the plan is all you need.',
    { job_id: S },
    ['job_id'],
  ),
  tool(
    'read_gio_fit',
    'Gio Fit, Gio\'s own assessment of a candidate per job: score, strengths, risks, must-haves. For someone already in Gio.',
    { candidate_id: S },
    ['candidate_id'],
  ),
  tool(
    'add_to_gio',
    'Put a person in the talent pool (target "pool") or in a job (target "job" with job_id and, optionally, stage_id; without a stage they enter the job\'s entry stage). who="profile" adds the person on the LinkedIn page in front of the recruiter; who="candidate" works on someone already in Gio by candidate_id. Gio Fit is queued when the job scores. After five people in one conversation this needs a permission_id from ask_user (permission "add").',
    {
      who: { type: 'string', enum: ['profile', 'candidate'] },
      candidate_id: SN,
      target: { type: 'string', enum: ['pool', 'job'] },
      job_id: SN,
      stage_id: SN,
      permission_id: SN,
    },
    ['who', 'candidate_id', 'target', 'job_id', 'stage_id', 'permission_id'],
  ),
  tool(
    'find_people',
    'Search for people with Gio Find. mode "job" with job_id searches for a job with the job\'s own criteria (title, its countries, must-have skills, seniority, years): always this when the search is for a job. mode "similar" looks for people like the person on the page (or like candidate_id). mode "prompt" from a description ("Senior Android engineers in Mexico, fintech"), only for a search that belongs to no job; name the countries in it. Makes a Find search in Gio and runs it: answers with the first rows (each with a key, a country and in_place; people already in Gio with a match score, then new people), the search\'s places, how many people are outside them, and the search\'s page. The panel shows the rows as a list the recruiter can save to a job. Takes a minute or two.',
    { mode: { type: 'string', enum: ['job', 'similar', 'prompt'] }, job_id: SN, prompt: SN, candidate_id: SN },
    ['mode', 'job_id', 'prompt', 'candidate_id'],
  ),
  tool(
    'pick_people',
    'Mark which rows of a find_people search you recommend, with a few words each on why. The list card shows your picks first with your reasons; the recruiter saves them to a job from there. Call it once per search, after reading the rows; a second call replaces the picks.',
    {
      project_id: S,
      title: SN,
      picks: { type: 'array', items: { type: 'object', properties: { key: S, why: SN }, required: ['key', 'why'], additionalProperties: false } },
    },
    ['project_id', 'title', 'picks'],
  ),
  tool(
    'find_contact_details',
    'Find a candidate\'s email, title and work history from their LinkedIn (1 credit), or with phone=true their phone (up to 9 credits; it arrives a few minutes later). Spends the workspace\'s credits, so it always needs a permission_id from ask_user (permission "credits").',
    { candidate_id: S, phone: { type: 'boolean' }, permission_id: SN },
    ['candidate_id', 'phone', 'permission_id'],
  ),
  tool(
    'ask_user',
    'Ask the recruiter a yes/no question and wait. Use it before anything that needs their say: spending credits (permission "credits", count = lookups), adding more than five people in a conversation (permission "add", count = how many more), or a choice only they can make (permission "none"). One short question; the detail says what will happen. A yes gives you a permission_id to pass to the tool.',
    {
      question: S,
      detail: SN,
      permission: { type: 'string', enum: ['add', 'credits', 'none'] },
      count: { type: ['integer', 'null'] },
    },
    ['question', 'detail', 'permission', 'count'],
  ),
]

export const TOOL_NAMES = AGENT_TOOLS.map((t) => t.name)

// ---------- prompt ----------

export interface AgentJob extends AskJob {
  id: string
}

export interface AgentContext {
  goal: string
  person: AskPerson | null
  linkedin_url: string | null
  inGio: { id: string; name: string | null; email: string | null; url: string; jobs: Array<{ job_id: string; job_title: string; stage_name: string | null; status: string | null; fit_score: number | null }> } | null
  dossiers: AskDossier[]
  jobs: AgentJob[]
  today: string
  userName: string | null
}

export function jobsBlock(jobs: AgentJob[]): string[] {
  if (!jobs.length) return ['OPEN JOBS: none you can see']
  const out: string[] = [`OPEN JOBS (${jobs.length}; must-have skills marked *; use the id to add someone or to read a brief)`]
  for (const j of jobs) {
    const pr = j.skill_priorities ?? {}
    const skills = j.skills.slice(0, 12).map((s) => (pr[s] === 'must' ? `${s}*` : s))
    const places = [j.location, ...(j.additional_locations ?? [])].filter((p): p is string => !!p && !!p.trim())
    const years = j.min_years != null || j.max_years != null ? `${j.min_years ?? '?'}-${j.max_years ?? '?'} yrs` : null
    const pay = j.salary_min != null || j.salary_max != null
      ? `${j.currency ?? ''} ${j.salary_min ?? '?'}-${j.salary_max ?? '?'}${j.salary_period ? ' ' + j.salary_period : ''}`.trim()
      : null
    out.push(`  - ${j.title}${j.job_code ? ` (${j.job_code})` : ''}${j.client ? ` for ${j.client}` : ''} | id ${j.id}`)
    const facts = [places.length ? places.join(' / ') : null, j.work_mode, years, pay].filter(Boolean)
    if (facts.length) out.push(`      ${facts.join(' · ')}`)
    if (skills.length) out.push(`      skills: ${skills.join(', ')}`)
  }
  return out
}

export function inGioBlock(c: AgentContext['inGio']): string[] {
  if (!c) return ['IN GIO: not found yet (lookup_person checks by LinkedIn address or email)']
  const out = [`IN GIO: yes, candidate id ${c.id}${c.name ? ` (${c.name})` : ''}${c.email ? `, ${c.email}` : ''}`]
  if (!c.jobs.length) out.push('  In no job (talent pool only)')
  for (const j of c.jobs) {
    out.push(`  - ${j.job_title} | job id ${j.job_id}${j.stage_name ? ` · ${j.stage_name}` : ''}${j.status ? ` · ${j.status}` : ''}${j.fit_score != null ? ` · Gio Fit ${j.fit_score}` : ''}`)
  }
  return out
}

export function agentContextBlock(ctx: AgentContext): string {
  const lines: string[] = []
  lines.push(`TODAY: ${ctx.today}`)
  if (ctx.userName) lines.push(`WORKING FOR: ${ctx.userName}`)
  lines.push('')
  if (ctx.person || ctx.linkedin_url) {
    lines.push(...personBlock(ctx.person))
    if (ctx.linkedin_url) lines.push(`  LinkedIn: ${ctx.linkedin_url}`)
  } else {
    lines.push('PROFILE: none (the panel is not on a LinkedIn profile)')
  }
  lines.push('')
  lines.push(...inGioBlock(ctx.inGio))
  if (ctx.dossiers.length) {
    lines.push('')
    lines.push(...dossierBlock(ctx.dossiers))
  }
  lines.push('')
  lines.push(...jobsBlock(ctx.jobs))
  return lines.join('\n')
}

export function agentSystemPrompt(ctx: AgentContext): string {
  return [
    'You are Gio, the recruiting assistant inside Gio ATS, in a conversation with one recruiter from the Chrome side panel beside LinkedIn. They write what they want; you carry it out with the tools, step by step, and answer in a few plain sentences. The conversation goes on: later messages build on what you did and found before.',
    '',
    'How you work:',
    '- Act, do not narrate. Call tools; keep text for your answer. Use the context below before calling tools that would only repeat it.',
    '- Each message starts with PAGE NOW: what is in front of the recruiter at that moment (a LinkedIn profile, a search, nothing). "them", "this person", "her" mean the person on that page unless the recruiter says otherwise. The CONTEXT block below describes the latest page.',
    '- A message may tag jobs with @: their briefs come with the message (details, plan with stage ids, who is in each stage, team). Use them; do not call job_brief again for a tagged job.',
    '- Pick the right job on evidence: the person\'s title, skills and place against each job\'s must-haves, place and years. When two jobs fit, say which and why; when none fits, say so and add nobody.',
    '- Add people to a job only when they plausibly fit it; otherwise the talent pool, or nothing. Never add the same person twice.',
    '- A search for a job is find_people mode "job" with the job\'s id, never a prompt you write: the job\'s countries, must-haves and seniority go into the search only that way. Write a prompt only for a search that belongs to no job, and name the countries in it.',
    '- After find_people, read the rows and call pick_people with the ones you recommend and why; then answer briefly. Pick only people in the search\'s places (in_place true or unknown) unless the recruiter says otherwise, and say how many were outside them. The recruiter saves people from the list card, so do not add them to a job unless asked to.',
    '- Ask with ask_user before spending credits, before adding a sixth person in one conversation, and whenever only the recruiter can decide. Never ask to confirm what you were told to do.',
    '- You cannot open LinkedIn pages, send messages, connection requests or InMails, or write to anyone. If asked, do what you can in Gio and say what is left. You may draft a message as text when asked.',
    '- Never invent people, jobs, ids, scores or contact details. Use only what the tools return. Ids go only in tool calls, never in your answer.',
    '- Work with what the recruiter can see in Gio: a job or person a tool refuses is off limits; say so briefly.',
    '- Stop when the request is met, when nothing more can be done, or when the recruiter says no. A "no" ends that part; do not ask again.',
    '',
    'Your answer (the text that ends your turn): what you did, who was added where (names, job titles), what you found, what is left for them, in the recruiter\'s language. Light Markdown; no headings; under 180 words. A question back to the recruiter in plain text is fine when the next step depends on them and no permission is involved.',
    '',
    'Words: the data provider is never named; say "credits". Gio Fit is Gio\'s own score. Jobs are named by title (and Job ID when useful).',
    '',
    'CONTEXT',
    agentContextBlock(ctx),
  ].join('\n')
}

// ---------- gates ----------

export type Gate =
  | { ok: true; permission: Permission | null }
  | { ok: false; permission: PermissionKind; count: number; why: string }

export interface GateState {
  usage: Usage
  permissions: Permission[]
}

function livePermission(permissions: Permission[], id: unknown, kind: PermissionKind): Permission | null {
  if (typeof id !== 'string' || !id) return null
  const p = permissions.find((x) => x.id === id && x.kind === kind)
  return p && p.left > 0 ? p : null
}

/** Whether a tool call may run now; the server decides, before anything happens. */
export function gateFor(name: string, input: Record<string, unknown>, state: GateState): Gate {
  if (name === 'add_to_gio') {
    if (state.usage.adds < FREE_ADDS) return { ok: true, permission: null }
    const p = livePermission(state.permissions, input.permission_id, 'add')
    if (p) return { ok: true, permission: p }
    return {
      ok: false,
      permission: 'add',
      count: 1,
      why: `You have added ${state.usage.adds} people in this conversation. Adding more needs a yes: call ask_user with permission "add" and how many more you want to add, then pass the permission_id it gives.`,
    }
  }
  if (name === 'find_contact_details') {
    const p = livePermission(state.permissions, input.permission_id, 'credits')
    if (p) return { ok: true, permission: p }
    return {
      ok: false,
      permission: 'credits',
      count: 1,
      why: 'Finding contact details spends credits, so it needs a yes: call ask_user with permission "credits" and the number of lookups, then pass the permission_id it gives.',
    }
  }
  return { ok: true, permission: null }
}

/** One use of a permission; a used-up one stays listed with left 0. */
export function spendPermission(permissions: Permission[], id: string, n = 1): Permission[] {
  return permissions.map((p) => (p.id === id ? { ...p, left: Math.max(0, p.left - n) } : p))
}

export interface AskInput {
  question: string
  detail: string | null
  permission: PermissionKind | 'none'
  count: number | null
}

export function askFromInput(input: Record<string, unknown>): AskInput {
  const question = typeof input.question === 'string' ? input.question.trim().slice(0, 300) : ''
  const detail = typeof input.detail === 'string' && input.detail.trim() ? input.detail.trim().slice(0, 600) : null
  const permission = input.permission === 'add' || input.permission === 'credits' ? input.permission : 'none'
  const raw = typeof input.count === 'number' && Number.isFinite(input.count) ? Math.round(input.count) : null
  const count = permission === 'none' ? null : Math.min(50, Math.max(1, raw ?? 1))
  return { question: question || 'Go ahead?', detail, permission, count }
}

export interface Answer {
  yes: boolean
  text: string | null
}

/** What the model reads back after the recruiter answered, and the permission a yes gives. */
export function answerResult(ask: PendingAsk, answer: Answer, newId: string, at: string): { content: string; permission: Permission | null } {
  const note = answer.text && answer.text.trim() ? answer.text.trim().slice(0, 500) : null
  if (!answer.yes) {
    return { content: JSON.stringify({ answer: 'no', note, rule: 'A no is final for this: do not ask again.' }), permission: null }
  }
  if (ask.permission === 'none') return { content: JSON.stringify({ answer: 'yes', note }), permission: null }
  const permission: Permission = { id: newId, kind: ask.permission, count: ask.count ?? 1, left: ask.count ?? 1, at }
  return { content: JSON.stringify({ answer: 'yes', note, permission_id: newId, uses_left: permission.left }), permission }
}

/** The recruiter typed a message instead of answering the question: no permission, the words go through. */
export function repliedResult(text: string): string {
  return JSON.stringify({
    answer: 'replied',
    note: text.trim().slice(0, 1000),
    rule: 'The recruiter wrote this instead of answering yes or no. No permission was granted; if you still need a yes, ask again with ask_user.',
  })
}

// ---------- messages ----------

export interface PageNow {
  kind: 'profile' | 'search' | 'linkedin' | 'gio' | 'other' | 'none'
  title: string | null
  person_name: string | null
  person_line: string | null
  in_gio_name: string | null
}

/** The first line of every message: what is in front of the recruiter now. */
export function pageNote(p: PageNow | null): string {
  if (!p || p.kind === 'none') return 'PAGE NOW: nothing open (no LinkedIn tab beside the panel).'
  if (p.kind === 'profile') {
    const who = p.person_name ?? 'a person Gio has not read yet'
    const line = p.person_line ? ` (${p.person_line})` : ''
    const gio = p.in_gio_name ? `; in Gio as ${p.in_gio_name}` : '; not found in Gio yet'
    return `PAGE NOW: LinkedIn profile of ${who}${line}${gio}.`
  }
  if (p.kind === 'search') return `PAGE NOW: a LinkedIn search${p.title ? `: ${p.title}` : ''}.`
  if (p.kind === 'linkedin') return `PAGE NOW: LinkedIn${p.title ? `, ${p.title}` : ''} (not a profile).`
  if (p.kind === 'gio') return 'PAGE NOW: Gio ATS itself.'
  return `PAGE NOW: ${p.title ?? 'a page outside LinkedIn'}.`
}

/** Things the recruiter did in the panel since Gio's last answer (a list saved to a job), told on the next message. */
export const NOTES_MAX = 12

export function noteLines(notes: string[]): string[] {
  const kept = notes.filter((n) => typeof n === 'string' && n.trim()).slice(-NOTES_MAX)
  if (!kept.length) return []
  return ['SINCE YOUR LAST ANSWER (done by the recruiter in the panel, not by you):', ...kept.map((n) => `- ${n.trim().slice(0, 300)}`)]
}

/** The recruiter's message as the model reads it: the page, what they did meanwhile, the tagged briefs, the words. */
export function userMessage(text: string, page: PageNow | null, briefs: string[], notes: string[] = []): string {
  const parts: string[] = [pageNote(page)]
  const since = noteLines(notes)
  if (since.length) parts.push('', ...since)
  for (const b of briefs) parts.push('', 'TAGGED JOB BRIEF', b)
  parts.push('', `MESSAGE: ${text.trim()}`)
  return parts.join('\n')
}

/** The first user message of a thread (kept for the older panel's start). */
export function goalMessage(goal: string): string {
  return `GOAL: ${goal.trim()}\n\nWork on it now with the tools, then report.`
}

/** A thread's title in the recent list: its first message, cut. */
export function threadTitle(text: string, max = 60): string {
  const t = text.replace(/\s+/g, ' ').trim()
  if (t.length <= max) return t
  const cut = t.slice(0, max)
  const space = cut.lastIndexOf(' ')
  return (space > 30 ? cut.slice(0, space) : cut) + '...'
}

// ---------- words ----------

export interface Names {
  person: string | null
  jobs: Record<string, string>
}

const who = (names: Names, input: Record<string, unknown>): string => {
  if (input.who === 'profile' || (!input.candidate_id && names.person)) return names.person ?? 'this person'
  return 'the candidate'
}

const jobName = (names: Names, id: unknown): string => (typeof id === 'string' && names.jobs[id]) || 'the job'

/** The step the panel shows while a tool runs: Gio's words, not the model's. */
export function stepLabel(name: string, input: Record<string, unknown>, names: Names): string {
  switch (name) {
    case 'lookup_person': {
      const n = typeof input.name === 'string' && input.name ? input.name : names.person
      return `Checking whether ${n ?? 'this person'} is in Gio`
    }
    case 'list_open_jobs':
      return 'Reading your open jobs'
    case 'job_brief':
      return `Reading ${jobName(names, input.job_id)}`
    case 'job_stages':
      return `Reading the plan of ${jobName(names, input.job_id)}`
    case 'read_gio_fit':
      return 'Reading Gio Fit'
    case 'add_to_gio':
      return input.target === 'job' ? `Adding ${who(names, input)} to ${jobName(names, input.job_id)}` : `Adding ${who(names, input)} to the talent pool`
    case 'find_people':
      if (input.mode === 'job') return `Searching for ${jobName(names, input.job_id)}`
      return input.mode === 'prompt' && typeof input.prompt === 'string' ? `Searching: ${input.prompt.slice(0, 80)}` : `Searching for people like ${names.person ?? 'this one'}`
    case 'pick_people':
      return 'Picking people'
    case 'find_contact_details':
      return input.phone === true ? 'Finding a phone' : 'Finding contact details'
    case 'ask_user':
      return 'Asking you'
    default:
      return 'Working'
  }
}

/** One line under a finished step, from what the tool returned. */
export function stepDetail(name: string, input: Record<string, unknown>, data: Record<string, unknown>, names: Names): string | null {
  switch (name) {
    case 'lookup_person': {
      if (data.exists !== true) return 'Not in Gio yet'
      const c = (data.candidate ?? {}) as { jobs?: unknown[] }
      const n = Array.isArray(c.jobs) ? c.jobs.length : 0
      return n ? `In Gio, in ${n} job${n === 1 ? '' : 's'}` : 'In Gio, talent pool'
    }
    case 'list_open_jobs': {
      const n = Array.isArray(data.jobs) ? data.jobs.length : 0
      return `${n} open job${n === 1 ? '' : 's'}`
    }
    case 'job_brief': {
      const n = typeof data.active === 'number' ? data.active : 0
      const s = typeof data.stages === 'number' ? data.stages : 0
      return `${n} active candidate${n === 1 ? '' : 's'}, ${s} stage${s === 1 ? '' : 's'}`
    }
    case 'job_stages': {
      const n = Array.isArray(data.stages) ? data.stages.length : 0
      return `${n} stage${n === 1 ? '' : 's'}`
    }
    case 'read_gio_fit': {
      const n = typeof data.scored === 'number' ? data.scored : 0
      return n ? `${n} job${n === 1 ? '' : 's'} scored` : 'No Gio Fit score yet'
    }
    case 'add_to_gio': {
      const a = data.association as { action?: string; fit?: string } | null | undefined
      if (input.target !== 'job') return data.candidate_action === 'created' ? 'Added to the talent pool' : 'Already in the talent pool, profile refreshed'
      if (a?.action === 'already_in_job') return `Already in ${jobName(names, input.job_id)}`
      return a?.fit === 'queued' ? 'Added; Gio Fit is scoring' : 'Added'
    }
    case 'find_people': {
      const counts = (data.counts ?? {}) as { total?: number; gio?: number; outside?: number }
      const total = typeof counts.total === 'number' ? counts.total : 0
      if (!total) return 'Nobody found'
      const bits = [`${total} people found`]
      if (typeof counts.gio === 'number' && counts.gio) bits.push(`${counts.gio} already in Gio`)
      if (typeof counts.outside === 'number' && counts.outside) bits.push(`${counts.outside} outside the places`)
      return bits.join(', ')
    }
    case 'pick_people': {
      const n = typeof data.picked === 'number' ? data.picked : 0
      return n ? `${n} picked` : 'Nobody picked'
    }
    case 'find_contact_details': {
      if (data.found === true) return input.phone === true ? 'Looking for a phone; it arrives in a few minutes' : 'Contact details found'
      return typeof data.error === 'string' ? data.error : 'Nothing found'
    }
    default:
      return null
  }
}

/** Words for what a lookup could not do, never the provider's text. */
export function lookupErrorWords(code: string | null | undefined, status: number): string {
  if (code === 'CREDITS_EXHAUSTED') return 'No credits left this cycle'
  if (code === 'NOT_ALLOWED' || status === 403) return 'Not allowed to spend credits on this candidate'
  if (code === 'NOT_CONFIGURED') return 'Contact lookups are not set up'
  if (code === 'NO_LINKEDIN') return 'No LinkedIn link on the candidate'
  return 'The lookup did not go through'
}

// ---------- lists ----------

const cleanStr = (v: unknown, max = 160): string | null => {
  if (typeof v !== 'string') return null
  const t = v.replace(/\s+/g, ' ').trim()
  return t ? t.slice(0, max) : null
}

/** The rows of a Find answer as the list card carries them. */
export function listRowsFrom(rows: unknown): ListRow[] {
  if (!Array.isArray(rows)) return []
  return (rows as Array<Record<string, unknown>>).slice(0, LIST_ROWS_MAX).map((r, i) => ({
    key: cleanStr(r.key, 200) ?? `row-${i}`,
    name: cleanStr(r.name, 120) ?? 'Unnamed',
    title: cleanStr(r.title),
    company: cleanStr(r.company, 120),
    location: cleanStr(r.location, 120),
    lane: cleanStr(r.lane, 20),
    candidate_id: cleanStr(r.candidate_id, 80),
    linkedin_url: cleanStr(r.linkedin_url, 300),
    match_score: typeof r.match_score === 'number' ? Math.round(r.match_score) : null,
    country: cleanStr(r.country, 80),
    in_place: typeof r.in_place === 'boolean' ? r.in_place : null,
  }))
}

/** The job a search is for, as find_create answers it. */
export function listJobFrom(v: unknown): ListData['job'] {
  if (!v || typeof v !== 'object') return null
  const j = v as Record<string, unknown>
  if (typeof j.id !== 'string' || typeof j.title !== 'string') return null
  return { id: j.id, title: j.title, job_code: typeof j.job_code === 'string' ? j.job_code : null }
}

export function placesFrom(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((p): p is string => typeof p === 'string' && !!p.trim()).slice(0, 20) : []
}

/** The model's picks against the list's rows: unknown keys dropped, at most PICKS_MAX. */
export function picksFrom(input: Record<string, unknown>, rows: ListRow[]): { title: string | null; picks: ListPick[] } {
  const keys = new Set(rows.map((r) => r.key))
  const seen = new Set<string>()
  const picks: ListPick[] = []
  for (const p of Array.isArray(input.picks) ? (input.picks as Array<Record<string, unknown>>) : []) {
    const key = cleanStr(p.key, 200)
    if (!key || !keys.has(key) || seen.has(key)) continue
    seen.add(key)
    picks.push({ key, why: cleanStr(p.why, 200) })
    if (picks.length >= PICKS_MAX) break
  }
  return { title: cleanStr(input.title, 80), picks }
}

// ---------- model output ----------

export function clipText(s: string, max = TOOL_RESULT_MAX): string {
  return s.length > max ? s.slice(0, max) + '\n... [cut]' : s
}

export function toolResultText(value: unknown, max = TOOL_RESULT_MAX): string {
  if (typeof value === 'string') return clipText(value, max)
  try {
    return clipText(JSON.stringify(value ?? null), max)
  } catch {
    return 'null'
  }
}

/** Gio's answer: the text blocks of the last assistant turn. */
export function reportFrom(content: unknown): string {
  if (!Array.isArray(content)) return ''
  return content
    .filter((b): b is { type: 'text'; text: string } => !!b && typeof b === 'object' && (b as { type?: unknown }).type === 'text' && typeof (b as { text?: unknown }).text === 'string')
    .map((b) => b.text.trim())
    .filter(Boolean)
    .join('\n\n')
    .slice(0, 6000)
}

export function toolUses(content: unknown): Array<{ id: string; name: string; input: Record<string, unknown> }> {
  if (!Array.isArray(content)) return []
  return content
    .filter((b) => !!b && typeof b === 'object' && (b as { type?: unknown }).type === 'tool_use')
    .map((b) => {
      const t = b as { id: string; name: string; input?: unknown }
      return { id: t.id, name: t.name, input: t.input && typeof t.input === 'object' ? (t.input as Record<string, unknown>) : {} }
    })
}

// ---------- the panel's view ----------

/** What a thread shows the panel: never the transcript, never held results. */
export interface RunView {
  id: string
  /** The thread's first message, cut. */
  title: string
  goal: string
  status: RunStatus
  turns: Turn[]
  steps: Step[]
  pending: { id: string; question: string; detail: string | null; permission: PermissionKind | 'none'; count: number | null } | null
  /** The latest reply (kept for the older panel). */
  report: string | null
  error: string | null
  usage: { turns: number; tokens: number; adds: number; lookups: number }
  created_at: string
  updated_at: string | null
  finished_at: string | null
}

export interface RunRow {
  id: string
  goal: string
  status: RunStatus
  steps: unknown
  pending: unknown
  report: string | null
  error: string | null
  usage: unknown
  created_at: string
  updated_at?: string | null
  finished_at: string | null
  turns?: unknown
}

export function turnsFrom(v: unknown): Turn[] {
  if (!Array.isArray(v)) return []
  return (v as Array<Record<string, unknown>>)
    .filter((t) => typeof t.n === 'number' && typeof t.text === 'string')
    .map((t) => ({
      n: t.n as number,
      text: t.text as string,
      jobs: Array.isArray(t.jobs) ? (t.jobs as TurnJob[]) : [],
      at: typeof t.at === 'string' ? t.at : '',
      reply: typeof t.reply === 'string' ? t.reply : null,
    }))
}

export function runView(row: RunRow): RunView {
  const usage = { ...EMPTY_USAGE, ...((row.usage && typeof row.usage === 'object' ? row.usage : {}) as Partial<Usage>) }
  const pending = row.pending && typeof row.pending === 'object' ? (row.pending as Pending) : null
  const turns = turnsFrom(row.turns)
  const lastReply = [...turns].reverse().find((t) => t.reply)?.reply ?? row.report
  return {
    id: row.id,
    title: threadTitle(turns[0]?.text ?? row.goal),
    goal: row.goal,
    status: row.status,
    turns,
    steps: Array.isArray(row.steps) ? (row.steps as Step[]).map((s) => ({ ...s, turn: typeof s.turn === 'number' ? s.turn : 1 })) : [],
    pending: pending && pending.kind === 'ask'
      ? { id: pending.id, question: pending.question, detail: pending.detail, permission: pending.permission, count: pending.count }
      : null,
    report: lastReply ?? null,
    error: row.error,
    usage: { turns: usage.turns, tokens: tokensUsed(usage), adds: usage.adds, lookups: usage.lookups },
    created_at: row.created_at,
    updated_at: row.updated_at ?? null,
    finished_at: row.finished_at,
  }
}

/** A thread in the recent list. */
export interface ThreadSummary {
  id: string
  title: string
  status: RunStatus
  messages: number
  created_at: string
  updated_at: string | null
}

export function threadSummary(row: RunRow): ThreadSummary {
  const turns = turnsFrom(row.turns)
  return {
    id: row.id,
    title: threadTitle(turns[0]?.text ?? row.goal),
    status: row.status,
    messages: Math.max(1, turns.length),
    created_at: row.created_at,
    updated_at: row.updated_at ?? null,
  }
}

/** Whether the panel should call again right away. */
export function shouldContinue(status: RunStatus, pending: Pending | null): boolean {
  return status === 'running' && !pending
}

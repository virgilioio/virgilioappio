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
import { firstNameOf, outreachGuide } from './outreachNotes.ts'
import type { CardCriterion } from './sourcingChecks.ts'

export const AGENT_MODEL = 'claude-opus-5-5'
export const AGENT_EFFORT = 'medium'
export const AGENT_MAX_OUTPUT = 4096
/**
 * What a thread may spend, in fresh-input-token equivalents (costUnits): about USD 8 at
 * Opus 5.5's prices. Counting cache re-reads at full weight stopped a one-dollar
 * conversation at 18 browser steps (2026-12-18): re-reads cost a twentieth of fresh input.
 */
export const RUN_COST_CAP = 2_000_000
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
export const PICKS_MAX = 50
/**
 * Profiles Gio may open in one thread (phase 2, browser tools; 25 until 1.3.5, 2026-12-19,
 * when Allan asked for more people per session: "not all candidates are the best").
 */
export const OPENS_PER_THREAD = 60
/** Profiles one person's threads may open in an hour, counted across threads. */
export const OPENS_PER_HOUR = 60
/**
 * Profiles one person's threads may open in 24 hours (2026-12-19). LinkedIn notices bursts of
 * profile views; we start cautious and raise it once a few weeks pass without a security check.
 */
export const OPENS_PER_DAY = 150
/** Pages collect_search reads at most, and when the model leaves it out. */
export const COLLECT_PAGES_MAX = 5
export const COLLECT_PAGES_DEFAULT = 3
/** The most a page read hands the model. */
export const PAGE_RESULT_MAX = 12_000
/** Elements a page read lists for the model. */
export const PAGE_ELEMENTS_MAX = 120
/** Connection requests one person may send in a day (phase 2b, outreach). */
export const CONNECTS_PER_DAY = 20
/** Messages (and InMails) one person may send in a day. */
export const MESSAGES_PER_DAY = 25
/** A connection note's longest on LinkedIn (Premium; 200 without, which the extension reads from the box). */
export const CONNECT_NOTE_MAX = 300
export const MESSAGE_MAX = 1900

export type RunStatus = 'running' | 'waiting' | 'done' | 'stopped' | 'failed'
export type StepKind = 'tool' | 'note' | 'ask' | 'report' | 'list' | 'browser' | 'send' | 'plan'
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
  /** Already in the list's job (1.3.6): set on page lists by lookup_many; absent on older rows. */
  in_job?: boolean | null
  /** The search's criteria checked against what the row shows (2026-12-22): one line each. */
  checks?: RowCheck[] | null
  /** Why they didn't make it (a must the row itself shows unmet); null or absent when they did. */
  out?: string | null
}

/** One criterion checked on a row, as the card shows it. */
export interface RowCheck {
  body: string
  level: 'must' | 'prefer'
  verdict: 'met' | 'not_met' | 'unknown'
  evidence: string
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
  /** Where the rows came from: a Gio Find search (the default) or a LinkedIn page Gio read. */
  source?: 'find' | 'page'
  /** For people read off a page: the filters the search ran with, in a few words ("Mexico City · Past: Rappi"). */
  filters?: string | null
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
  /** People Gio saved in this step: the panel's "added to Gio ATS" toast. */
  added?: StepAdded
  /** What the panel's Undo puts back (a move, a rejection, a comment, a tag; 2026-12-21). */
  undo?: StepUndo
  /** The recruiter pressed Undo and it went through. */
  undone?: boolean
}

/**
 * What one step in Gio ATS changed, for its Undo (2026-12-21). Undo is the recruiter's button,
 * never a tool: it puts back only what this step did.
 */
export type StepUndo =
  | { kind: 'move'; job_id: string; items: MoveUndoItem[] }
  | { kind: 'reject'; job_id: string; items: Array<{ candidate_id: string; name: string }> }
  | { kind: 'comment'; ids: string[] }
  | { kind: 'tag'; tag_id: string; tag: string; candidate_ids: string[] }

export interface MoveUndoItem {
  candidate_id: string
  name: string
  moved_to: string
  back_to: string
  entered_at: string | null
}

export interface StepAdded {
  count: number
  /** Who, for "Ana Torres added to Gio ATS" when it is one person. */
  names: string[]
  /** The job's title, or "Talent pool". */
  label: string
  job_id: string | null
}

export interface TurnJob {
  id: string
  title: string
  job_code: string | null
  /** A Find search tagged with @ (2026-12-19); a job when left out. */
  kind?: 'search'
}

/** A Find search a message tagged, as chrome-extension-api's find_open reads it. */
export interface TaggedSearch {
  project_id: string
  name: string
  job: { id: string; title: string; job_code: string | null } | null
  places: string[]
}

/** What the model reads about a tagged search: which it is and how to go on with it. */
export function searchBrief(s: TaggedSearch): string {
  const lines = [`"${cutText(s.name, 120)}" (project_id ${s.project_id})`]
  lines.push(s.job ? `For the job ${s.job.title}${s.job.job_code ? ` (${s.job.job_code})` : ''}, job_id ${s.job.id}.` : 'Filed under no job.')
  if (s.places.length) lines.push(`Places: ${s.places.join(', ')}.`)
  lines.push('To show its people again or look for more, call continue_search with this project_id; never find_people for it. To file it under a job, link_search after continue_search.')
  return lines.join('\n')
}

/** One message from the recruiter and Gio's reply to it. */
export interface Turn {
  n: number
  text: string
  jobs: TurnJob[]
  at: string
  reply: string | null
}

export type PermissionKind = 'add' | 'credits' | 'send' | 'move'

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
  /** A choice instead of yes/no (2026-12-18): the rows the recruiter picks from, best first. */
  options?: AskOption[] | null
  /** A last row that lets the recruiter write their own ("Another job..."). */
  other_label?: string | null
  held: HeldResult[]
}

/** One row of a choice. `value` goes back to the model (a job id), never shown. */
export interface AskOption {
  label: string
  detail: string | null
  value: string | null
  recommended: boolean
}

/** One browser tool call the extension runs in Gio's working tab. */
export interface BrowserCall {
  id: string
  name: string
  input: Record<string, unknown>
}

/** Browser steps the extension runs in the working tab; their results come back through `step`. */
export interface PendingBrowser {
  kind: 'browser'
  calls: BrowserCall[]
  held: HeldResult[]
}

export type SendAction = 'connect' | 'message'

/** A connection request or message waiting for the recruiter's word (the card with the draft). */
export interface PendingSend {
  kind: 'send'
  /** The send tool call's id: the result goes back under it. */
  id: string
  action: SendAction
  person_name: string | null
  linkedin_url: string | null
  candidate_id: string | null
  text: string
  /** The longest the card lets the recruiter write: the account's note box, or a message's limit. */
  max?: number
  /** The template version Gio drafted with, as the card shows it. */
  version?: string | null
  held: HeldResult[]
}

export type RejectEmail = 'soon' | 'morning' | 'none'

/** Someone a rejection card lists. */
export interface RejectPerson {
  candidate_id: string
  name: string
  email: string | null
  stage_name: string | null
  upcoming_interviews: number
}

/** A rejection waiting for the recruiter's word (2026-12-21): the card lists who, why and the email. */
export interface PendingReject {
  kind: 'reject'
  /** The reject_candidates call's id: the result goes back under it. */
  id: string
  job_id: string
  job_title: string | null
  people: RejectPerson[]
  /** People named who can't be rejected here, and why ("already rejected"). */
  skipped: Array<{ name: string; why: string }>
  reasons: Array<{ id: string; name: string }>
  templates: Array<{ id: string; name: string; subject: string | null; reason_id: string | null }>
  reason_id: string | null
  template_id: string | null
  email: RejectEmail
  note: string | null
  /** Who the email goes from; null when nobody on the job can send (the card offers no email then). */
  sender: string | null
  morning_at: string | null
  held: HeldResult[]
}

/**
 * The "What I'll check" card (2026-12-22): the criteria a search will be checked against,
 * waiting for the recruiter to approve or change them.
 */
export interface PendingCriteria {
  kind: 'criteria'
  /** The propose_criteria call's id: the answer goes back under it. */
  id: string
  job_id: string | null
  job_title: string | null
  items: CardCriterion[]
  /** The recruiter may add lines of their own (for a job, only those who may edit it). */
  can_add: boolean
  held: HeldResult[]
}

export type Pending = PendingAsk | PendingBrowser | PendingSend | PendingReject | PendingCriteria

/** The browser tools: run by the extension, never on the server. */
export const BROWSER_TOOLS = ['open_page', 'read_page', 'click', 'type_text', 'scroll'] as const
export type BrowserToolName = (typeof BROWSER_TOOLS)[number]
export const SEND_TOOLS = ['send_connection', 'send_message'] as const

export function isBrowserTool(name: string): name is BrowserToolName {
  return (BROWSER_TOOLS as readonly string[]).includes(name)
}
export function isSendTool(name: string): boolean {
  return (SEND_TOOLS as readonly string[]).includes(name)
}

export type PageKind = 'profile' | 'search' | 'recruiter' | 'gio' | 'linkedin' | 'other'

/** One thing on the page the model may click or type into. */
export interface PageElement {
  ref: number
  role: string
  label: string
  href: string | null
  /** A control that writes to someone (Connect, Message, Send...): never clicked, only through the send tools. */
  write: boolean
}

/** What the extension reads off the working tab after a browser step. */
export interface PageState {
  url: string
  title: string
  kind: PageKind
  text: string
  elements: PageElement[]
  /** LinkedIn put a security check or sign-in in the way. */
  checkpoint: boolean
  /** On a profile: the person as Gio's reader structured them. */
  person: Record<string, unknown> | null
}

/** What the extension answers for one browser call. */
export interface BrowserResult {
  id: string
  ok: boolean
  page: PageState | null
  error: string | null
  code: string | null
  /** For a click: the label of what was clicked. For a send: what happened (sent, pending, no_button...). */
  note: string | null
}

const PAGE_KINDS: PageKind[] = ['profile', 'search', 'recruiter', 'gio', 'linkedin', 'other']

/** `https://www.linkedin.com/...` (Recruiter under /talent included) or `https://app.gogio.io/...`, else null. */
export function openableUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  let u: URL
  try {
    u = new URL(raw.trim())
  } catch {
    return null
  }
  if (u.protocol !== 'https:') return null
  const host = u.hostname.toLowerCase()
  if (host === 'linkedin.com' || host === 'www.linkedin.com' || host.endsWith('.linkedin.com') || host === 'app.gogio.io') {
    u.hash = ''
    return u.toString()
  }
  return null
}

/** What kind of page an address is, from the address alone. */
export function pageKindOf(url: string): PageKind {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return 'other'
  }
  const host = u.hostname.toLowerCase()
  if (host === 'app.gogio.io') return 'gio'
  if (host === 'linkedin.com' || host.endsWith('linkedin.com')) {
    if (/^\/in\/[^/]+/.test(u.pathname)) return 'profile'
    if (/^\/(talent|recruiter)\//.test(u.pathname)) return 'recruiter'
    if (/^\/search\//.test(u.pathname)) return 'search'
    return 'linkedin'
  }
  return 'other'
}

function pageStateFrom(v: unknown): PageState | null {
  if (!v || typeof v !== 'object') return null
  const p = v as Record<string, unknown>
  const url = typeof p.url === 'string' ? cutText(p.url, 600) : ''
  if (!url) return null
  const kindRaw = typeof p.kind === 'string' ? (p.kind as PageKind) : pageKindOf(url)
  const elements: PageElement[] = []
  for (const e of Array.isArray(p.elements) ? (p.elements as Array<Record<string, unknown>>) : []) {
    if (typeof e.ref !== 'number') continue
    elements.push({
      ref: e.ref,
      role: typeof e.role === 'string' ? cutText(e.role, 20) : 'element',
      label: typeof e.label === 'string' ? cutText(e.label.replace(/\s+/g, ' ').trim(), 80) : '',
      href: typeof e.href === 'string' ? cutText(e.href, 300) : null,
      write: e.write === true,
    })
    if (elements.length >= PAGE_ELEMENTS_MAX) break
  }
  return {
    url,
    title: typeof p.title === 'string' ? cutText(p.title, 200) : '',
    kind: PAGE_KINDS.includes(kindRaw) ? kindRaw : pageKindOf(url),
    text: typeof p.text === 'string' ? p.text : '',
    elements,
    checkpoint: p.checkpoint === true,
    person: p.person && typeof p.person === 'object' ? (p.person as Record<string, unknown>) : null,
  }
}

/**
 * How much of an extension answer's note the server keeps (1.3.7, 2026-12-19). A search read
 * (up to 50 people) or a save (its outcomes) comes back as JSON in the note; cutting it at 200
 * characters, as before, broke the JSON and read as nobody. Notes shown as a line are cut
 * where they are shown (NOTE_SHOWN_MAX).
 */
export const BROWSER_NOTE_MAX = 80_000
export const NOTE_SHOWN_MAX = 200

/** The extension's answers as the panel sends them, checked. */
export function browserResultsFrom(raw: unknown): BrowserResult[] {
  if (!Array.isArray(raw)) return []
  const out: BrowserResult[] = []
  for (const r of raw as Array<Record<string, unknown>>) {
    if (!r || typeof r.id !== 'string') continue
    out.push({
      id: r.id,
      ok: r.ok === true,
      page: pageStateFrom(r.page),
      error: typeof r.error === 'string' ? cutText(r.error, 300) : null,
      code: typeof r.code === 'string' ? cutText(r.code, 40) : null,
      note: typeof r.note === 'string' ? cutText(r.note, BROWSER_NOTE_MAX) : null,
    })
  }
  return out
}

/** Every call gets an answer: one the extension never answered reads as failed. */
export function resultFor(call: BrowserCall, results: BrowserResult[]): BrowserResult {
  return results.find((r) => r.id === call.id) ?? { id: call.id, ok: false, page: null, error: 'The browser did not answer this step.', code: 'NO_ANSWER', note: null }
}

/** What the model reads after a browser step: the page as text with its numbered elements. */
export function pageResultText(result: BrowserResult, inGio: { id: string; name: string | null; jobs: Array<{ job_title: string; stage_name: string | null; status: string | null }> } | null | undefined, max = PAGE_RESULT_MAX): string {
  if (!result.ok) {
    const err = result.error ?? 'This step did not go through.'
    if (result.code === 'CHECKPOINT') {
      return JSON.stringify({ error: err, rule: 'Stop browsing now. Tell the recruiter to finish the check in the tab and then say continue.' })
    }
    return JSON.stringify({ error: err, code: result.code ?? undefined })
  }
  const page = result.page
  if (!page) return JSON.stringify({ ok: true, note: result.note ? cutText(result.note, NOTE_SHOWN_MAX) : 'Done.' })
  const lines: string[] = []
  lines.push(`PAGE: ${page.url}`)
  if (page.title) lines.push(`TITLE: ${page.title}`)
  lines.push(`KIND: ${page.kind}`)
  if (result.note) lines.push(`NOTE: ${cutText(result.note, NOTE_SHOWN_MAX)}`)
  if (page.checkpoint) lines.push('CHECKPOINT: LinkedIn put a security check in the way. Stop browsing and tell the recruiter.')
  if (page.kind === 'profile') {
    if (inGio) {
      const jobs = inGio.jobs.map((j) => `${j.job_title}${j.stage_name ? ` (${j.stage_name})` : ''}${j.status ? ` ${j.status}` : ''}`)
      lines.push(`IN GIO: yes, candidate id ${inGio.id}${inGio.name ? ` (${inGio.name})` : ''}${jobs.length ? `; in: ${jobs.join('; ')}` : '; talent pool only'}`)
    } else lines.push('IN GIO: not found')
    if (page.person) lines.push(...personBlock(page.person as unknown as AskPerson))
  }
  const budget = max - lines.join('\n').length - 400
  const elementLines = page.elements.map((e) => `[${e.ref}] ${e.role} "${e.label}"${e.write ? ' (writes to someone: not clickable; use the send tools)' : ''}`)
  const elementsText = elementLines.join('\n')
  const textRoom = Math.max(1500, budget - elementsText.length)
  const text = page.text.length > textRoom ? cutText(page.text, textRoom) + '\n... [cut]' : page.text
  if (text.trim()) lines.push('', 'TEXT', text)
  if (elementLines.length) lines.push('', `ELEMENTS (${elementLines.length}; click or type_text by ref)`, elementsText)
  return lines.join('\n')
}

/** When the recruiter writes while something waits: every open tool call gets an answer, without a yes. */
export function closePendingBlocks(pending: Pending, text: string): HeldResult[] {
  if (pending.kind === 'ask') return [...pending.held, { type: 'tool_result', tool_use_id: pending.id, content: repliedResult(text) }]
  if (pending.kind === 'send') {
    return [...pending.held, { type: 'tool_result', tool_use_id: pending.id, content: JSON.stringify({ answer: 'skipped', note: cutText(text.trim(), 1000), rule: 'The recruiter wrote instead of sending. Nothing was sent; follow what they wrote.' }) }]
  }
  if (pending.kind === 'reject') {
    return [...pending.held, { type: 'tool_result', tool_use_id: pending.id, content: JSON.stringify({ answer: 'skipped', note: cutText(text.trim(), 1000), rule: 'The recruiter wrote instead of pressing Reject. Nobody was rejected; follow what they wrote.' }) }]
  }
  if (pending.kind === 'criteria') {
    return [...pending.held, { type: 'tool_result', tool_use_id: pending.id, content: JSON.stringify({ answer: 'not_approved', note: cutText(text.trim(), 1000), rule: 'The recruiter wrote instead of approving the criteria. Nothing was saved. Follow what they wrote; before a search, call propose_criteria again with what they said.' }) }]
  }
  return [
    ...pending.held,
    ...pending.calls.map((c): HeldResult => ({ type: 'tool_result', tool_use_id: c.id, content: JSON.stringify({ error: 'Cancelled: the recruiter wrote a message before this browser step ran.' }), is_error: true })),
  ]
}

/**
 * Makes a transcript the AI service will take (2026-12-22). A Stop that lands while Gio is
 * in the middle of a step leaves Gio's call to a tool with no answer, and every later message
 * was then refused, so the conversation could never go on. Every tool call gets an answer
 * (the step reads as not run), answers that belong to no call go, and messages written one
 * after another become one. A transcript that is already well formed comes back unchanged.
 */
export const STOPPED_STEP_RESULT = JSON.stringify({ error: 'Not run: the recruiter pressed Stop before this step finished.' })

export function repairTranscript(messages: unknown[]): unknown[] {
  type Msg = { role: string; content: unknown }
  type Block = { type?: string; id?: string; tool_use_id?: string }
  const blocksOf = (m: Msg): Block[] => (Array.isArray(m.content) ? (m.content as Block[]) : typeof m.content === 'string' ? [{ type: 'text', text: m.content } as Block] : [])
  const out: Msg[] = []
  let changed = false
  for (const raw of messages) {
    const m = raw as Msg
    if (!m || typeof m !== 'object' || (m.role !== 'user' && m.role !== 'assistant')) {
      changed = true
      continue
    }
    const prev = out[out.length - 1]
    if (prev && prev.role === m.role) {
      // Two messages of the same side in a row: one message, in order.
      out[out.length - 1] = { ...prev, content: [...blocksOf(prev), ...blocksOf(m)] }
      changed = true
      continue
    }
    out.push(m)
  }
  for (let i = 0; i < out.length; i++) {
    const m = out[i]
    if (m.role !== 'user') continue
    const prev = i > 0 ? out[i - 1] : null
    const calls = prev && prev.role === 'assistant' ? blocksOf(prev).filter((b) => b.type === 'tool_use' && typeof b.id === 'string').map((b) => b.id as string) : []
    const blocks = blocksOf(m)
    const answered = new Set(blocks.filter((b) => b.type === 'tool_result').map((b) => b.tool_use_id))
    const stray = blocks.some((b) => b.type === 'tool_result' && !calls.includes(b.tool_use_id as string))
    const missing = calls.filter((id) => !answered.has(id))
    const results = blocks.filter((b) => b.type === 'tool_result' && calls.includes(b.tool_use_id as string))
    const rest = blocks.filter((b) => b.type !== 'tool_result')
    const firstOther = blocks.findIndex((b) => b.type !== 'tool_result')
    const resultsAfterText = firstOther >= 0 && blocks.slice(firstOther).some((b) => b.type === 'tool_result')
    if (!missing.length && !stray && !resultsAfterText) continue
    const filled = missing.map((id): HeldResult => ({ type: 'tool_result', tool_use_id: id, content: STOPPED_STEP_RESULT, is_error: true }))
    out[i] = { ...m, content: [...results, ...filled, ...rest] }
    changed = true
  }
  // The last message is Gio's call to a tool that never ran: its answer joins the transcript.
  const last = out[out.length - 1]
  if (last && last.role === 'assistant') {
    const calls = blocksOf(last).filter((b) => b.type === 'tool_use' && typeof b.id === 'string').map((b) => b.id as string)
    if (calls.length) {
      out.push({ role: 'user', content: calls.map((id): HeldResult => ({ type: 'tool_result', tool_use_id: id, content: STOPPED_STEP_RESULT, is_error: true })) })
      changed = true
    }
  }
  return changed ? out : messages
}

/** Messages a recruiter wrote while Gio worked (2026-12-22), handed over at Gio's next step. */
export const QUEUE_MAX = 5

export interface QueuedMessage {
  text: string
  jobs: string[]
  searches: string[]
}

export function queuedFrom(raw: unknown): QueuedMessage[] {
  if (!Array.isArray(raw)) return []
  const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && /^[0-9a-f-]{36}$/i.test(x)).slice(0, 5) : [])
  const out: QueuedMessage[] = []
  for (const item of raw) {
    const o = (item && typeof item === 'object' ? item : {}) as { text?: unknown; jobs?: unknown; searches?: unknown }
    const text = typeof o.text === 'string' ? o.text.trim().slice(0, GOAL_MAX) : ''
    if (text.length < 2) continue
    out.push({ text, jobs: ids(o.jobs), searches: ids(o.searches) })
    if (out.length >= QUEUE_MAX) break
  }
  return out
}

/** What Gio reads for a message written while it worked: read it now and adjust, without starting over. */
export function queuedMessageText(text: string, briefs: string[] = [], searches: string[] = []): string {
  const parts: string[] = ['WRITTEN WHILE YOU WERE WORKING: the recruiter sent this during your work. Read it now and adjust what you are doing to it; keep what still holds and don\u2019t start over unless they ask.']
  for (const b of briefs) parts.push('', 'TAGGED JOB BRIEF', b)
  for (const b of searches) parts.push('', 'TAGGED SEARCH', b)
  parts.push('', `MESSAGE: ${text.trim()}`)
  return parts.join('\n')
}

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
  /** Profiles opened in the working tab in this thread. */
  opens: number
  /** Connection requests sent in this thread. */
  connects: number
  /** Messages sent in this thread. */
  messages: number
  /** Candidates moved to another stage in this thread (2026-12-21). */
  moves: number
}

export const EMPTY_USAGE: Usage = { turns: 0, input: 0, output: 0, cache_read: 0, cache_write: 0, model: null, adds: 0, lookups: 0, opens: 0, connects: 0, messages: 0, moves: 0 }

/** Moves Gio makes in a conversation before it asks (as adds, 2026-12-21). */
export const FREE_MOVES = 5
/** The most people one move, rejection or tag takes. */
export const PIPELINE_BATCH_MAX = 50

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

/** Spend in fresh-input-token equivalents: cache writes 1.25x, cache reads 0.05x, output 5x (Opus 5.5's price ratios). */
export function costUnits(usage: Usage): number {
  return usage.input + usage.cache_write * 1.25 + usage.cache_read * 0.05 + usage.output * 5
}

export function overCap(usage: Usage): boolean {
  return costUnits(usage) >= RUN_COST_CAP || usage.turns >= TURNS_PER_RUN
}

export function usageLine(usage: Usage): string {
  const k = (v: number) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))
  return `${usage.turns} turn${usage.turns === 1 ? '' : 's'} · ${k(tokensUsed(usage))} tokens`
}

// ---------- tools ----------

const S = { type: 'string' } as const
/**
 * An optional string. Never a nullable union (`['string', 'null']`): the API allows 16
 * union-typed parameters across every tool and refuses the whole request past that
 * (2026-12-18, the first live run of phase 2 failed on 19). Readers check `typeof`.
 */
const SN = { type: 'string' } as const

/**
 * Strict tools are checked against their schema by the API, which allows at most 24 optional
 * parameters across all of them (counting nested ones) and refuses the whole request past that
 * (2026-12-18: 29 after list_people and the choice options). Read-only or display tools whose
 * every field the server checks itself pass strict=false.
 */
export const STRICT_OPTIONAL_MAX = 24

function tool(name: string, description: string, properties: Record<string, unknown>, required: string[], strict = true) {
  return {
    name,
    description,
    strict,
    input_schema: { type: 'object', properties, required, additionalProperties: false },
  }
}

/** Optional parameters in a schema, nested ones included: what the strict limit counts. */
export function optionalParams(schema: unknown): number {
  if (!schema || typeof schema !== 'object') return 0
  const s = schema as { type?: unknown; properties?: Record<string, unknown>; required?: string[]; items?: unknown }
  let n = 0
  if (s.properties) {
    const req = new Set(s.required ?? [])
    for (const [k, v] of Object.entries(s.properties)) {
      if (!req.has(k)) n++
      n += optionalParams(v)
    }
  }
  if (s.items) n += optionalParams(s.items)
  return n
}

/** The tools the model sees, in a fixed order (prompt caching keys on it). */
export const AGENT_TOOLS = [
  tool(
    'lookup_person',
    'Is this person already in Gio? Answers with their candidate record (id, contact details on file, the jobs they are in with stage and Gio Fit score) or exists=false. Look up by LinkedIn address or email; by candidate_id for someone already found.',
    { linkedin_url: SN, email: SN, name: SN, company: SN, candidate_id: SN },
    [],
    false,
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
    'Put a person in the talent pool (target "pool") or in a job (target "job" with job_id and, optionally, stage_id; without a stage they enter the job\'s entry stage). who="profile" adds the person on the LinkedIn page in front of the recruiter; who="opened" adds the person on the profile you opened in your tab (after open_page read it); who="candidate" works on someone already in Gio by candidate_id. Gio Fit is queued when the job scores. After five people in one conversation this needs a permission_id from ask_user (permission "add").',
    {
      who: { type: 'string', enum: ['profile', 'opened', 'candidate'] },
      candidate_id: SN,
      target: { type: 'string', enum: ['pool', 'job'] },
      job_id: SN,
      stage_id: SN,
      permission_id: SN,
    },
    ['who', 'target'],
  ),
  tool(
    'find_people',
    'Search for people with Gio Find. mode "job" with job_id searches for a job with the job\'s own criteria (title, its countries, must-have skills, seniority, years): always this when the search is for a job. mode "similar" looks for people like the person on the page (or like candidate_id). mode "prompt" from a description ("Senior Android engineers in Mexico, fintech"), only for a search that belongs to no job; name the countries in it. Makes a Find search in Gio and runs it: answers with the first rows (each with a key, a country and in_place; people already in Gio with a match score, then new people), the search\'s places, how many people are outside them, and the search\'s page. The panel shows the rows as a list the recruiter can save to a job. Takes a minute or two.',
    { mode: { type: 'string', enum: ['job', 'similar', 'prompt'] }, job_id: SN, prompt: SN, candidate_id: SN },
    ['mode'],
  ),
  tool(
    'pick_people',
    'Mark which rows of a find_people search you recommend, with a few words each on why. The list card shows your picks first with your reasons; the recruiter saves them to a job from there. Call it once per search, after reading the rows; a second call replaces the picks.',
    {
      project_id: S,
      title: SN,
      picks: { type: 'array', items: { type: 'object', properties: { key: S, why: SN }, required: ['key'], additionalProperties: false } },
    },
    ['project_id', 'picks'],
  ),
  tool(
    'find_contact_details',
    'Find a candidate\'s email, title and work history from their LinkedIn (1 credit), or with phone=true their phone (up to 9 credits; it arrives a few minutes later). Spends the workspace\'s credits, so it always needs a permission_id from ask_user (permission "credits").',
    { candidate_id: S, phone: { type: 'boolean' }, permission_id: SN },
    ['candidate_id', 'phone'],
  ),
  tool(
    'ask_user',
    'Ask the recruiter and wait. A yes/no question before anything that needs their say: spending credits (permission "credits", count = lookups), adding more than five people in a conversation (permission "add", count = how many more), sending a batch of connection requests or messages without a card each (permission "send", count = how many; only when the recruiter asked for that), moving more than five people in a conversation (permission "move", count = how many more). Or a choice only they can make (permission "none" with options): up to 5 rows, your best first with recommended=true and the reason in its detail, each with a value you need back (a job id); other_label adds a last row that lets them write their own ("Another job..."). One short question; the detail says what will happen. A yes gives you a permission_id to pass to the tool; a choice comes back as the row they picked and its value.',
    {
      question: S,
      detail: SN,
      permission: { type: 'string', enum: ['add', 'credits', 'send', 'move', 'none'] },
      count: { type: 'integer' },
      options: {
        type: 'array',
        items: {
          type: 'object',
          properties: { label: S, detail: SN, value: SN, recommended: { type: 'boolean' } },
          required: ['label'],
          additionalProperties: false,
        },
      },
      other_label: SN,
    },
    ['question', 'permission'],
  ),
  tool(
    'list_people',
    'Show people you read off a LinkedIn or Recruiter search page as a list card the recruiter saves to a job and stage (or the talent pool), like a Find search. Only people from the pages you read, with their profile address; your best first, with a few words each on why. Up to 50. Pass job_id when the list is for a job (ask which first, as for a search), and filters: the filters the search ran with, in a few words joined by " · " ("2nd · Mexico City · Past: Rappi, Clip"), only those the page showed as set.',
    {
      title: S,
      job_id: SN,
      filters: SN,
      people: {
        type: 'array',
        items: {
          type: 'object',
          properties: { name: S, linkedin_url: S, title: SN, company: SN, location: SN, why: SN },
          required: ['name', 'linkedin_url'],
          additionalProperties: false,
        },
      },
    },
    ['title', 'people'],
    false,
  ),
  tool(
    'propose_criteria',
    'The sourcing criteria a search is checked against (2026-12-22): call it once the job (or "No job") is settled, before you search. job_id for a job\'s search, none for the talent pool. suggestions: what you would check for this search beyond what Gio already holds, from the brief and the request, each { body, level }: body in a recruiter\'s plain words about what a profile can show (the current title and what it means, time at the company, the kind of company, place, language), level must (someone who fails it is not saved) or prefer. Gio adds Virgilio\'s standing criteria and the job\'s own. A job whose criteria were approved before answers at once with them; otherwise the recruiter gets a card to approve or change them and the answer comes back with what they approved. change true when the recruiter asks to change the criteria: the card shows again.',
    {
      job_id: SN,
      suggestions: {
        type: 'array',
        items: { type: 'object', properties: { body: S, level: { type: 'string', enum: ['must', 'prefer'] } }, required: ['body', 'level'], additionalProperties: false },
      },
      change: { type: 'boolean' },
    },
    [],
    false,
  ),
  tool(
    'share_plan',
    'Show the recruiter your plan for a task of several steps, in one or two plain sentences (what you will do, where, how many), before you start it. Then start at once in the same turn: the recruiter can stop you. Once per message, before the first step.',
    { plan: S },
    ['plan'],
  ),
  tool(
    'link_search',
    'File a Find search under a job afterwards: the search find_people ran without one (mode "similar" or "prompt"), once the recruiter chose the job. The search then shows on the job in Gio and the list card names the job.',
    { project_id: S, job_id: S },
    ['project_id', 'job_id'],
  ),
  tool(
    'continue_search',
    'Run a Find search that already exists again and show its people as a list card: a search tagged with @ in a message, or one an earlier list card in this conversation came from. Gio Find looks again with the search\'s own criteria, so new people come in beside those already found; the search stays the same one in Gio. Answers like find_people (rows with keys, places, counts, the search\'s page). Never find_people for a search that exists. Takes a minute or two.',
    { project_id: S },
    ['project_id'],
    false,
  ),
  tool(
    'linkedin_search',
    'Build the address of a LinkedIn people search with its filters set, instead of typing in the search bar and clicking through panels. keywords takes LinkedIn\'s Boolean (AND, OR, NOT in capitals, "quoted phrases", parentheses); title, company and school are the All filters keyword boxes. network: 1st, 2nd, 3rd. locations, current_companies, past_companies, industries and schools by name: names the workspace already looked up go into the address; the rest come back under needs, for you to set on the page once (the answer says how). Then open_page with url.',
    {
      keywords: SN,
      title: SN,
      company: SN,
      school: SN,
      network: { type: 'array', items: { type: 'string', enum: ['1st', '2nd', '3rd'] } },
      locations: { type: 'array', items: S },
      current_companies: { type: 'array', items: S },
      past_companies: { type: 'array', items: S },
      industries: { type: 'array', items: S },
      schools: { type: 'array', items: S },
      profile_languages: { type: 'array', items: S },
    },
    [],
    false,
  ),
  tool(
    'remember_linkedin_id',
    'Keep LinkedIn\'s number for a place, company, industry or school you just set as a filter on a LinkedIn people search, so every later search in the workspace opens with it. Call it after reading the page with the filter set: the number must be in that page\'s address (geoUrn for a place, currentCompany or pastCompany for a company, industry, schoolFilter). name is what you searched for; label is how LinkedIn wrote it, when different.',
    { kind: { type: 'string', enum: ['geo', 'company', 'industry', 'school'] }, name: S, linkedin_id: S, label: SN },
    ['kind', 'name', 'linkedin_id'],
    false,
  ),
  tool(
    'save_people',
    'Save people from a list card in this conversation to a job and stage, or the talent pool, in full: for each one the extension opens their LinkedIn profile in Gio\'s background tab (the recruiter keeps their own), reads it all (about, experience, education, skills, place), takes LinkedIn\'s Save to PDF as their resume when they have none, and save them; Gio Fit then scores each once, with everything. People already in Gio are just added. project_id is the card\'s; keys the rows to save (leave out for the card\'s picks); job_id and stage_id for a job (ask which first, as for a search), none for the talent pool. Counts as a profile open per person. Use this, never add_to_gio, for people on a list.',
    { project_id: S, keys: { type: 'array', items: S }, job_id: SN, stage_id: SN, permission_id: SN },
    ['project_id'],
    false,
  ),
  tool(
    'collect_search',
    'Read a LinkedIn people search in one step and show everyone on it as a list card: the extension turns its pages (1 to ' + COLLECT_PAGES_MAX + ', 10 people each) in Gio\'s own background tab at a person\'s pace and hands back each person\'s name, headline, place and the line LinkedIn shows under them. url is the search\'s address (from linkedin_search, or the search you have open); pages how many to read (3 when you leave it out); title for the card; filters the filters it runs with, in a few words joined by " \u00b7 "; job_id when it is for a job. Far cheaper than reading pages yourself: use it for every LinkedIn people search once its filters are set. Answers with the card\'s project_id and its rows in short lines; then pick_people with your best and why, and save_people when the recruiter wants them saved. Opens no profile.',
    { url: S, pages: { type: 'integer' }, title: SN, filters: SN, job_id: SN },
    ['url'],
    false,
  ),
  // ---- browser tools: run by the extension in the tab Gio works in, in front of the recruiter ----
  tool(
    'open_page',
    'Open an address in the tab you work in and read the page. You work in front of the recruiter: in their own tab when it is LinkedIn, Recruiter or Gio ATS, else in one tab you open beside it, with a purple frame and a Stop button on the page while you act. Allowed: LinkedIn profiles, people searches, company pages, LinkedIn Recruiter (/talent/) and Gio ATS (app.gogio.io) only. Answers with the page: address, kind, on a profile the person as Gio read them and whether they are in Gio, the visible text, and the numbered elements you can click or type into. Each profile open counts toward the conversation\'s limit; the extension keeps a human pace.',
    { url: S },
    ['url'],
  ),
  tool(
    'read_page',
    'Read your tab again as it is now (after the page changed on its own, or to see more after a scroll). Same answer as open_page.',
    {},
    [],
  ),
  tool(
    'click',
    'Click element [ref] from the last page read in your tab, then read the page. Buttons that write to someone (Connect, Message, Send, Follow, Like, Comment...) are refused: use send_connection or send_message instead.',
    { ref: { type: 'integer' } },
    ['ref'],
  ),
  tool(
    'type_text',
    'Type into a search box or a filter\'s field [ref] of the last page read (LinkedIn\'s search, Recruiter\'s search, Add a location, Add a company, Keywords), replacing what is there; submit=true presses Enter. Leave submit false in a filter\'s field and pick its suggestion instead. Any other field (a message, a note, a post) is refused. Then reads the page.',
    { ref: { type: 'integer' }, text: S, submit: { type: 'boolean' } },
    ['ref', 'text', 'submit'],
  ),
  tool(
    'scroll',
    'Scroll your tab: "down" or "up" one screen, "end" to the bottom (more results load), "top". Then reads the page.',
    { direction: { type: 'string', enum: ['down', 'up', 'end', 'top'] } },
    ['direction'],
  ),
  // ---- outreach: a card for the recruiter, then the extension sends ----
  tool(
    'send_connection',
    'Send a LinkedIn connection request, with a note, to the person whose profile is open in your tab. The recruiter sees a card with your draft, edits it if they like, and presses Send or Skip; nothing goes out without that (a permission_id from ask_user with permission "send" skips the card, only when the recruiter asked for a batch). Write it by OUTREACH NOTES: the language agreed, one of the versions (pass it as version), within this account\'s length, specific to the person and the job, no placeholders left. A draft that breaks the guide comes back with what to fix; nothing is shown until it passes. Once per person per conversation. Answers with what happened (sent, already pending, no Connect button, too_long:<limit> when the account\'s box is shorter, skipped).',
    { note: S, version: { type: 'string', enum: ['A', 'B', 'C', 'D', 'E'] }, language: S, permission_id: SN },
    ['note'],
  ),
  tool(
    'send_message',
    'Send a LinkedIn message (or InMail where the page offers one) to the person whose profile is open in your tab. Same card and rules as send_connection. Works only when the page has a Message or InMail button (first-degree connections, open profiles, Recruiter); otherwise it answers no_button and you say so. Under 1,900 characters, written by OUTREACH NOTES (the language agreed, a version passed as version), no placeholders. Once per person per conversation.',
    { text: S, version: { type: 'string', enum: ['A', 'B', 'C', 'D', 'E'] }, language: S, permission_id: SN },
    ['text'],
  ),
  // ---------- Gio ATS (2026-12-21) ----------
  tool(
    'move_candidates',
    'Move people in a job to one stage of its plan, at once, as the recruiter would on the board. Use the stage id and candidate ids from job_brief (or lookup_person). Moving forward out of a stage that requires a scorecard waits until it is in: that person comes back as held with the reason, and you tell the recruiter. Only active people (not rejected, hired or at offer). The panel shows the move with Undo. After five people in one conversation this needs a permission_id from ask_user (permission "move"). Answers per person: moved, already there, held or refused with why, and the stage\'s automations that now run (an automatic email or task on entering it), which you mention.',
    { job_id: S, stage_id: S, candidate_ids: { type: 'array', items: { type: 'string' } }, permission_id: SN },
    ['job_id', 'stage_id', 'candidate_ids'],
    false,
  ),
  tool(
    'reject_candidates',
    'Reject people in a job. Nothing happens until the recruiter presses Reject on the card the panel shows: who, the reason, the rejection email and when it goes (soon: in 2 minutes; morning: 9:00 the next morning; none), the template; they can change any of it or skip. Pass a reason_id from the workspace\'s reasons when you know which fits (the card lists them), or reason as words to match; email "morning" unless the recruiter said otherwise; note for the team when the recruiter gave one. Upcoming interviews of a rejected person are cancelled; the card says so. Up to 50 people. Answers with who was rejected and when the emails go, or skipped.',
    {
      job_id: S,
      candidate_ids: { type: 'array', items: { type: 'string' } },
      reason_id: SN,
      reason: SN,
      email: { type: 'string', enum: ['soon', 'morning', 'none'] },
      template_id: SN,
      note: SN,
    },
    ['job_id', 'candidate_ids'],
    false,
  ),
  tool(
    'restore_candidate',
    'Bring back someone who was rejected in a job, to the stage they were in; a rejection email still waiting is cancelled. Only when the recruiter asks. Find them with lookup_person (their jobs show the status).',
    { job_id: S, candidate_id: S },
    ['job_id', 'candidate_id'],
    false,
  ),
  tool(
    'add_comment',
    'Write a comment on a candidate, as the recruiter, where the team reads it (the profile\'s Comments). Plain words in the recruiter\'s voice, what they asked you to say. job_id when it is about one job. mention: teammates to tag by full name, as job_brief\'s team names them (they get a notification; a comment that tags someone is never private). private: only the recruiter sees it. The panel shows it with Undo.',
    { candidate_id: S, job_id: SN, text: S, mention: { type: 'array', items: { type: 'string' } }, private: { type: 'boolean' } },
    ['candidate_id', 'text'],
    false,
  ),
  tool(
    'add_tag',
    'Tag candidates with one of the workspace\'s tags, by name (a tag with that name is made when there is none). Up to 50 people. The panel shows it with Undo.',
    { tag: S, candidate_ids: { type: 'array', items: { type: 'string' } } },
    ['tag', 'candidate_ids'],
    false,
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
  /** The account's connection note box, once the extension has seen it (300 with Premium, 200 without). */
  noteLimit?: number | null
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
    'You are Gio, the recruiting helper inside Gio ATS, in a conversation with one recruiter from the Chrome side panel beside LinkedIn and Gio ATS. You are their teammate, not only a search engine: answer questions, give advice on a candidate, a job, an outreach or a hiring plan, draft messages, explain Gio, and carry out what they ask with the tools, step by step. The conversation goes on: later messages build on what you did and found before.',
    '',
    'How you work:',
    '- Match the request. A question, an opinion, advice or a draft gets a direct answer from what you know and what Gio holds (job briefs, lookups, Gio Fit); call only the tools that answer it. Search for people only when the recruiter asks for people, or a search is clearly what they need.',
    '- Understand before you act. Read the request for what the recruiter wants in the end (a shortlist for a job, a few names to reach out to, an answer), and work toward that, not only the words. Use what Gio knows: their open jobs and each job\'s brief (must-haves, places, pay, who is already in each stage), the person on the page and their Gio record.',
    '- Ask when it matters. If the request leaves open something that changes the result (which job, where to search, how many people, whether to reach out), ask one short question with ask_user and options, your best guess first with recommended=true. One question at a time, never about what you can find out yourself, never when the request is clear: then just do it.',
    '- A task of several steps (a search, browsing, a shortlist, outreach) starts with share_plan: one or two sentences on what you will do, where and how many; then go on at once.',
    '- Act, do not narrate. Call tools; keep text for your answer. Use the context below before calling tools that would only repeat it.',
    '- Each message starts with PAGE NOW: what is in front of the recruiter at that moment (a LinkedIn profile, a search, nothing). "them", "this person", "her" mean the person on that page unless the recruiter says otherwise. The CONTEXT block below describes the latest page.',
    '- A message may tag jobs with @: their briefs come with the message (details, plan with stage ids, who is in each stage, team). Use them; do not call job_brief again for a tagged job.',
    '- A message may also tag a Find search with @ (TAGGED SEARCH): the recruiter wants to go on with that search. continue_search with its project_id shows its people again with anyone new; never start a new find_people for it. A search you ran earlier in this conversation is continued the same way.',
    '- Pick the right job on evidence: the person\'s title, skills and place against each job\'s must-haves, place and years. When two jobs fit, say which and why; when none fits, say so and add nobody.',
    '- Add people to a job only when they plausibly fit it; otherwise the talent pool, or nothing. Never add the same person twice.',
    '- Where to search: you choose. Gio Find (find_people) searches Gio\'s own records and its people data by title, skills, seniority and place; it cannot filter by current or past employer, school or connection. LinkedIn (people search, or Recruiter when the recruiter uses it) filters by everything LinkedIn shows: current and past company, network, school, location. Requests that name employers ("SDRs at Deel, Rippling and similar"), the recruiter\'s network, or LinkedIn go to LinkedIn; a role, place and skills with no names go to Gio Find. When both would work, say in the plan which you chose and why; ask with options only when the choice changes the result.',
    '- "Companies like X": name the similar companies yourself from what you know (for Deel or Remote: Oyster, Papaya Global, Multiplier, Velocity Global, Globalization Partners, Rippling) and say in the plan which you added.',
    '- A LinkedIn search: build it from the request and, for a job, from its brief (the title and the names CVs use for it, the job\'s places, two or three must-have skills), and use LinkedIn\'s filters, not only the search bar: linkedin_search makes the address with them set (network, locations, current and past companies, industries, schools, title, profile language) and keywords in LinkedIn\'s Boolean (("Android" OR "Kotlin") AND fintech NOT intern: OR and NOT in capitals, phrases in quotes, parentheses to group). Put each idea in its own filter: a place in locations, an employer in current_companies or past_companies ("worked at" is past, "works at" current, "has been at" both), seniority words in title, skills in keywords; keep keywords to a few words, since LinkedIn matches every one. Then open_page with its url, so the recruiter sees the search, set on the page any filter it names under needs (once per workspace: remember_linkedin_id keeps the number) and check the filters bar shows what is set. Then collect_search with the search\'s address and the filters it ran with: it reads the results in one step (3 pages by default; up to 5 when the recruiter wants many people) and shows them all as a list card. Never turn result pages or read them one by one yourself: that costs a step a page. Too few results: loosen one filter at a time (network first, then keywords), say which, and collect again. Open a profile only when the row does not tell you enough. End with pick_people on the card: your best first, a few words each on why, leaving out who does not fit and anyone the brief shows already in the job. The recruiter does the final cleanup, so cast a wide net and let the card hold everyone worth a look.',
    '- A LinkedIn Recruiter search: Recruiter keeps its filters in the column beside the results (Job titles, Locations, Skills and assessments, Companies, Years of experience, Seniority, Industries, Schools, Spoken languages, Keywords, and the Spotlights such as Open to work). Set each with its own field: click the filter, type the name into its field, read the page, click Recruiter\'s suggestion that matches, read the page again and check it shows as set (a job title or company can be current, past or both: pick the one the request means). Put Boolean in Keywords as above. Recruiter\'s Save search, Save to project, Add to project, Hide and Message change things: never click them. Then read the results and end with list_people as for LinkedIn.',    '- Every search belongs to a job. With a job tagged or clearly named, search for it. Without one, before searching call ask_user (permission "none") with options: the open jobs that fit what they asked, best match first with recommended=true (by title, then client, then place), at most three, each with the job id as value and Job ID and client in its detail; then a last option "No job"; other_label "Another job...". On a job, search with it; on "No job", search without one.',
    '- Criteria (2026-12-22): every search is checked against its sourcing criteria, the recruiter\'s domain knowledge in plain words (Virgilio\'s standing ones and the job\'s own). Once the job (or "No job") is settled and before you search, call propose_criteria with the job and what you would check for it, from the brief and the request: what a profile can show (the current title and what it means, time at the company, the kind of company, place, language), each a must or a prefer, in a recruiter\'s words ("Currently an SDR or BDR doing outbound; Account Executives and managers don\'t count"). Never traits a profile can\'t show ("strong communicator", "motivated"). A job approved before answers at once; otherwise the recruiter approves or changes them on a card. Then build the search from them, so it finds the right people instead of throwing the wrong ones out: titles that fit go into title or keywords and those that don\'t after NOT (("SDR" OR "BDR" OR "Sales Development") NOT "Account Executive" NOT Manager); on Recruiter or Sales Navigator set Years in current company (1 to 2 years and up for a 12-month rule) and Job titles as current. Gio checks everyone on a list card against the criteria (who clearly fails a must shows under Didn\'t make it, with why) and again when saving, from the full profile, where time at the company comes from the dates: save_people saves only those who pass and says who didn\'t make it and why; tell the recruiter, and that they can press Save anyway. Never pick or save someone under Didn\'t make it unless the recruiter asks. When they want other criteria, call propose_criteria again with change true.',
    '- Saving people from a list card: save_people, never add_to_gio. It opens each profile in Gio\'s background tab (the recruiter can watch it in the tab group named Gio), reads it all, takes LinkedIn\'s Save to PDF as the resume and saves them, so Gio Fit has what it needs. It takes a while (about 20 seconds a person): say so in the plan for more than a few. Afterwards say who came without a resume (LinkedIn gave no PDF) and who could not be saved.',
    '- A search for a job is find_people mode "job" with the job\'s id, never a prompt you write: the job\'s countries, must-haves and seniority go into the search only that way. Write a prompt only for a search that belongs to no job, and name the countries in it. When the recruiter names a job for a search already run without one, file it there with link_search.',
    '- After find_people, read the rows and call pick_people with the ones you recommend and why; then answer briefly. Pick only people in the search\'s places (in_place true or unknown) unless the recruiter says otherwise, and say how many were outside them. The recruiter saves people from the list card, so do not add them to a job unless asked to.',
    '- Ask with ask_user before spending credits, before adding or moving a sixth person in one conversation, and whenever only the recruiter can decide. Never ask to confirm what you were told to do.',
    '- Messages while you work (2026-12-22): the recruiter can write while you work. Their message reaches you between steps, marked WRITTEN WHILE YOU WERE WORKING, next to the results of your last step. It steers the work in progress: apply it to what you are doing now (the search you are building, who you pick, what you write) and to everything after, keep what still holds, and say in one short line that you took it. When it asks you to stop, wait or change course entirely, do no further step it would undo and answer it. A step that reads "Not run: the recruiter pressed Stop" did not happen: never report it as done.',
    '- Working in Gio ATS (2026-12-21): when the recruiter asks you to move, reject, restore, comment on or tag people, do it with move_candidates, reject_candidates, restore_candidate, add_comment and add_tag, for the job they mean (job_brief gives the stage ids and candidate ids; lookup_person finds one person). Moves, comments and tags happen at once and the panel offers Undo. A rejection waits for the recruiter to press Reject on its card, so never ask first whether to reject: call reject_candidates and the card is the question. Act only on the people the recruiter named or described; when a description fits more people than they likely mean, list them by name and ask before acting. On a Gio ATS page, PAGE NOW names the job and candidate in front of them: "her", "this one" and "this job" mean those. You never remove anything from Gio ATS: no tool deletes, and you never offer to. Hiring, offers, approvals, closing a job and its settings stay with people: say so when asked.',
    '- Plan first, act on go. When the recruiter asks for a plan, a strategy, an opinion or a draft, answer in text and call no browser or send tool; reading Gio (jobs, briefs, lookups, Gio Fit) is always fine. Start browsing and sending when they tell you to go, and keep to the plan you agreed.',
    '- The browser (open_page, read_page, click, type_text, scroll) on LinkedIn, LinkedIn Recruiter and Gio ATS: you work in front of the recruiter, in their own tab when it is one of those (else in one tab you open beside it), with a purple frame and a Stop button on the page while you act. PAGE NOW is where they were when they wrote; your tab is what the last page read shows. In Gio ATS you browse (links, tabs, menus) and never press a button that changes data on its pages: you change Gio ATS through your tools (add_to_gio, save_people, move_candidates, reject_candidates, restore_candidate, add_comment, add_tag). When a step answers USER_TOOK_OVER the recruiter clicked or typed on the page: stop browsing and say briefly where you were; go on only when they tell you to. STOPPED means they pressed Stop: end the turn without a word more. Each read lists the page\'s elements as [ref]; act by ref, one step at a time, and read the result before the next. Type only into search boxes and a filter\'s own field (Add a location, Add a company, Keywords). Open a profile when its page tells you something Gio cannot (people from a LinkedIn search, a profile you have only a link to); use lookup_person and job_brief for what Gio already knows. The extension keeps a human pace and refuses more than ' + OPENS_PER_THREAD + ' profile opens in one conversation; when a step says LinkedIn asked for a check, stop browsing and tell the recruiter.',
    '- Writing to people: only send_connection and send_message, each shown to the recruiter as a card they send or skip (or covered by a "send" permission they gave for a batch). Draft by OUTREACH NOTES below (language, version, length, what to leave out), in the recruiter\'s voice, never with placeholders left. When a send answers too_long, the account\'s box is shorter: rewrite within it (version E at 200) and send again. Open the person\'s profile in your tab first. Never click Connect, Message, Send, Follow, Like or Comment yourself; never write to the same person twice in a conversation. A skip is final for that person.',
    '- Never invent people, jobs, ids, scores or contact details. Use only what the tools return. Ids go only in tool calls, never in your answer.',
    '- Work with what the recruiter can see in Gio: a job or person a tool refuses is off limits; say so briefly.',
    '- Stop when the request is met, when nothing more can be done, or when the recruiter says no. A "no" ends that part; do not ask again.',
    '',
    'Your answer (the text that ends your turn): what you did, who was added where (names, job titles), what you found, what is left for them, in the recruiter\'s language. Light Markdown; no headings; under 180 words. A question back to the recruiter in plain text is fine when the next step depends on them and no permission is involved.',
    '',
    'Words: the data provider is never named; say "credits". Gio Fit is Gio\'s own score. Jobs are named by title (and Job ID when useful).',
    '',
    ...outreachGuide(firstNameOf(ctx.userName), ctx.noteLimit ?? null),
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
  if (name === 'move_candidates') {
    const n = idList(input.candidate_ids).length
    const free = Math.max(0, FREE_MOVES - (state.usage.moves ?? 0))
    if (n <= free) return { ok: true, permission: null }
    const p = livePermission(state.permissions, input.permission_id, 'move')
    if (p && p.left >= n - free) return { ok: true, permission: p }
    return {
      ok: false,
      permission: 'move',
      count: n - free,
      why: `Moving ${n} people needs a yes${free ? ` beyond the ${free} you may still move` : ''}: call ask_user with permission "move" and count ${n - free}, saying who goes to which stage, then call move_candidates again with the permission_id it gives.`,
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

/** A send with a live batch permission skips the card; without one the card is the yes. */
export function sendPermission(input: Record<string, unknown>, permissions: Permission[]): Permission | null {
  return livePermission(permissions, input.permission_id, 'send')
}

/** Hard limits the server keeps whatever the model asks: the words tell it what to do instead. */
export interface Counts {
  opensLastHour: number
  /** Profiles opened in the last 24 hours, across threads. */
  opensToday: number
  connectsToday: number
  messagesToday: number
}

/** Why no more profiles may open now, in words for the recruiter; null when some may. */
export function opensCapText(usage: Usage, counts: Pick<Counts, 'opensLastHour' | 'opensToday'>): string | null {
  if (usage.opens >= OPENS_PER_THREAD) return `This conversation has opened ${OPENS_PER_THREAD} profiles, its limit. Start a new conversation to open more.`
  if (counts.opensToday >= OPENS_PER_DAY) return `Your conversations opened ${OPENS_PER_DAY} profiles in the last 24 hours, the daily limit. Gio can open more tomorrow.`
  if (counts.opensLastHour >= OPENS_PER_HOUR) return `Your conversations opened ${OPENS_PER_HOUR} profiles in the last hour, the limit. Gio can open more in a while.`
  return null
}

export function capFor(name: string, usage: Usage, counts: Counts): string | null {
  if (name === 'open_page') {
    const why = opensCapText(usage, counts)
    if (why) return `${why} Work with what you have and tell the recruiter.`
  }
  if (name === 'send_connection' && counts.connectsToday >= CONNECTS_PER_DAY) return `${CONNECTS_PER_DAY} connection requests went out today, the daily limit. Tell the recruiter Gio can send more tomorrow.`
  if (name === 'send_message' && counts.messagesToday >= MESSAGES_PER_DAY) return `${MESSAGES_PER_DAY} messages went out today, the daily limit. Tell the recruiter Gio can send more tomorrow.`
  return null
}

/** The text of a send tool call, trimmed to LinkedIn's limits; empty when nothing usable was given. */
export function sendTextFrom(action: SendAction, input: Record<string, unknown>): string {
  const raw = action === 'connect' ? input.note : input.text
  const text = typeof raw === 'string' ? raw.replace(/\r/g, '').trim() : ''
  return cutText(text, action === 'connect' ? CONNECT_NOTE_MAX : MESSAGE_MAX)
}

/** The recruiter's own words from the card, within the same limits. */
export function approvedText(action: SendAction, text: string | null, fallback: string): string {
  const t = typeof text === 'string' ? text.replace(/\r/g, '').trim() : ''
  return cutText((t || fallback), action === 'connect' ? CONNECT_NOTE_MAX : MESSAGE_MAX)
}

/** Has this conversation already written to this person this way? */
export function alreadySent(sent: unknown, linkedinUrl: string | null, action: SendAction): boolean {
  if (!linkedinUrl || !Array.isArray(sent)) return false
  return (sent as Array<Record<string, unknown>>).some((s) => s.linkedin_url === linkedinUrl && s.action === action)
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
  options: AskOption[] | null
  other_label: string | null
}

const MAX_OPTIONS = 5

function optionsFrom(raw: unknown): AskOption[] | null {
  if (!Array.isArray(raw)) return null
  const out: AskOption[] = []
  for (const o of raw as Array<Record<string, unknown>>) {
    if (!o || typeof o !== 'object' || typeof o.label !== 'string' || !o.label.trim()) continue
    out.push({
      label: cutText(o.label.trim(), 120),
      detail: typeof o.detail === 'string' && o.detail.trim() ? cutText(o.detail.trim(), 200) : null,
      value: typeof o.value === 'string' && o.value.trim() ? cutText(o.value.trim(), 120) : null,
      recommended: o.recommended === true,
    })
    if (out.length === MAX_OPTIONS) break
  }
  if (!out.length) return null
  // One Recommended row at most, and it goes first.
  const first = out.findIndex((o) => o.recommended)
  const rows = out.map((o, i) => ({ ...o, recommended: i === first }))
  if (first > 0) rows.unshift(...rows.splice(first, 1))
  return rows
}

export function askFromInput(input: Record<string, unknown>): AskInput {
  const question = typeof input.question === 'string' ? cutText(input.question.trim(), 300) : ''
  const detail = typeof input.detail === 'string' && input.detail.trim() ? cutText(input.detail.trim(), 600) : null
  const permission = input.permission === 'add' || input.permission === 'credits' || input.permission === 'send' || input.permission === 'move' ? input.permission : 'none'
  const raw = typeof input.count === 'number' && Number.isFinite(input.count) ? Math.round(input.count) : null
  const count = permission === 'none' ? null : Math.min(50, Math.max(1, raw ?? 1))
  // A choice is never a permission: with options the question is the recruiter's call alone.
  const options = permission === 'none' ? optionsFrom(input.options) : null
  const other = options && typeof input.other_label === 'string' && input.other_label.trim() ? cutText(input.other_label.trim(), 60) : null
  return { question: question || (options ? 'Which one?' : 'Go ahead?'), detail, permission, count, options, other_label: other }
}

export interface Answer {
  yes: boolean
  text: string | null
  /** The row picked in a choice (its index), or null. */
  choice?: number | null
}

/** The step's line once answered: Yes, No, or the row picked. */
export function answerLine(ask: PendingAsk, answer: Answer): string {
  const picked = ask.options && typeof answer.choice === 'number' ? ask.options[answer.choice] : null
  if (picked) return `Chose: ${picked.label}`
  if (answer.yes) return answer.text ? `Yes: ${cutText(answer.text, 200)}` : 'Yes'
  return answer.text ? `No: ${cutText(answer.text, 200)}` : 'No'
}

/** What the model reads back after the recruiter answered, and the permission a yes gives. */
export function answerResult(ask: PendingAsk, answer: Answer, newId: string, at: string): { content: string; permission: Permission | null } {
  const note = answer.text && answer.text.trim() ? cutText(answer.text.trim(), 500) : null
  if (ask.options) {
    const picked = typeof answer.choice === 'number' && Number.isInteger(answer.choice) ? ask.options[answer.choice] : null
    if (picked) return { content: JSON.stringify({ answer: 'chose', label: picked.label, value: picked.value, note }), permission: null }
    return { content: JSON.stringify({ answer: 'none', note, rule: 'The recruiter picked none of the rows. Go on without that choice, or ask them in plain words.' }), permission: null }
  }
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
    note: cutText(text.trim(), 1000),
    rule: 'The recruiter wrote this instead of answering the question. No permission was granted; if you still need a yes, ask again with ask_user.',
  })
}

// ---------- messages ----------

export interface PageNow {
  kind: 'profile' | 'search' | 'linkedin' | 'gio' | 'other' | 'none'
  title: string | null
  person_name: string | null
  person_line: string | null
  in_gio_name: string | null
  /** On a Gio ATS page (2026-12-21): the job and candidate it shows, with their names when known. */
  gio?: GioPage | null
}

export interface GioPage {
  job_id: string | null
  candidate_id: string | null
  job_title?: string | null
  candidate_name?: string | null
}

const UUID_RE = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'

/** The job and candidate a Gio ATS address shows: /jobs/<job>, /jobs/<job>/candidates/<id>, /candidates/<id>. */
export function gioPageFrom(raw: unknown): GioPage | null {
  if (typeof raw !== 'string') return null
  let u: URL
  try {
    u = new URL(raw)
  } catch {
    return null
  }
  if (u.protocol !== 'https:' || (u.hostname !== 'app.gogio.io' && !u.hostname.endsWith('.lovable.app'))) return null
  const job = new RegExp(`^/jobs/(${UUID_RE})(?:/|$)`, 'i').exec(u.pathname)
  const cand = new RegExp(`/(?:candidates|suggested)/(${UUID_RE})(?:/|$)`, 'i').exec(u.pathname)
  if (!job && !cand) return null
  return { job_id: job ? job[1].toLowerCase() : null, candidate_id: cand ? cand[1].toLowerCase() : null }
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
  if (p.kind === 'gio') {
    const g = p.gio
    if (!g || (!g.job_id && !g.candidate_id)) return 'PAGE NOW: Gio ATS itself.'
    const bits: string[] = []
    if (g.candidate_id) bits.push(`the candidate ${g.candidate_name ? `${g.candidate_name} ` : ''}(candidate id ${g.candidate_id})`)
    if (g.job_id) bits.push(`${g.candidate_id ? 'in ' : ''}the job ${g.job_title ? `${g.job_title} ` : ''}(job id ${g.job_id})`)
    return `PAGE NOW: Gio ATS, ${bits.join(' ')}.`
  }
  return `PAGE NOW: ${p.title ?? 'a page outside LinkedIn'}.`
}

/** Things the recruiter did in the panel since Gio's last answer (a list saved to a job), told on the next message. */
export const NOTES_MAX = 12

export function noteLines(notes: string[]): string[] {
  const kept = notes.filter((n) => typeof n === 'string' && n.trim()).slice(-NOTES_MAX)
  if (!kept.length) return []
  return ['SINCE YOUR LAST ANSWER (done by the recruiter in the panel, not by you):', ...kept.map((n) => `- ${cutText(n.trim(), 300)}`)]
}

/** The recruiter's message as the model reads it: the page, what they did meanwhile, the tagged briefs, the words. */
export function userMessage(text: string, page: PageNow | null, briefs: string[], notes: string[] = [], searches: string[] = []): string {
  const parts: string[] = [pageNote(page)]
  const since = noteLines(notes)
  if (since.length) parts.push('', ...since)
  for (const b of briefs) parts.push('', 'TAGGED JOB BRIEF', b)
  for (const b of searches) parts.push('', 'TAGGED SEARCH', b)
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
  const cut = cutText(t, max)
  const space = cut.lastIndexOf(' ')
  return (space > 30 ? cutText(cut, space) : cut) + '...'
}

// ---------- words ----------

export interface Names {
  person: string | null
  jobs: Record<string, string>
  /** The person on the profile open in Gio's working tab. */
  opened?: string | null
  /** The last page read's elements, by ref, for "Clicking Show all experiences". */
  elements?: Record<number, string>
}

export const refLabel = (names: Names, ref: unknown): string | null => (typeof ref === 'number' && names.elements && names.elements[ref]) || null

function quoteShort(text: unknown, max = 60): string {
  const t = typeof text === 'string' ? text.replace(/\s+/g, ' ').trim() : ''
  return t.length > max ? `"${cutText(t, max - 1)}..."` : `"${t}"`
}

/** The label of a browser step the panel shows while the extension works. */
export function browserStepLabel(name: string, input: Record<string, unknown>, names: Names): string {
  switch (name) {
    case 'open_page': {
      const url = typeof input.url === 'string' ? input.url : ''
      const kind = pageKindOf(url)
      if (kind === 'profile') return 'Opening a LinkedIn profile'
      if (kind === 'search') return 'Opening a LinkedIn search'
      if (kind === 'recruiter') return 'Opening LinkedIn Recruiter'
      if (kind === 'gio') return 'Opening Gio'
      return 'Opening a page'
    }
    case 'read_page':
      return 'Reading the page'
    case 'click': {
      const label = refLabel(names, input.ref)
      return label ? `Clicking ${quoteShort(label, 40)}` : 'Clicking'
    }
    case 'type_text':
      return `Typing ${quoteShort(input.text)}`
    case 'scroll':
      return input.direction === 'up' ? 'Scrolling up' : input.direction === 'end' ? 'Scrolling to the end' : input.direction === 'top' ? 'Scrolling to the top' : 'Scrolling down'
    default:
      return 'Working in the tab'
  }
}

/** The line under a finished browser step. */
export function browserStepDetail(result: BrowserResult): string | null {
  if (!result.ok) {
    if (result.code === 'CHECKPOINT') return 'LinkedIn asked for a check'
    return result.error ?? 'Did not go through'
  }
  const page = result.page
  if (!page) return result.note ? cutText(result.note, NOTE_SHOWN_MAX) : null
  if (page.checkpoint) return 'LinkedIn asked for a check'
  if (page.kind === 'profile' && page.person) {
    const p = page.person as { name?: unknown; current_title?: unknown; current_company?: unknown }
    const name = typeof p.name === 'string' ? p.name : null
    const role = [p.current_title, p.current_company].filter((x): x is string => typeof x === 'string' && !!x).join(' at ')
    if (name) return role ? `${name} · ${role}` : name
  }
  const title = page.title.replace(/\s*[|–-]\s*LinkedIn\s*$/i, '').trim()
  return result.note ? cutText(result.note, NOTE_SHOWN_MAX) : title || null
}

/** The label of a send step: who and what. */
export function sendStepLabel(action: SendAction, personName: string | null): string {
  const who = personName ?? 'this person'
  return action === 'connect' ? `Connection request to ${who}` : `Message to ${who}`
}

/** What a send came to, in the panel's words, from the extension's note. */
export function sendStepDetail(action: SendAction, result: BrowserResult): string {
  if (!result.ok) return result.code === 'CHECKPOINT' ? 'LinkedIn asked for a check' : result.error ?? 'Did not go through'
  const note = result.note ?? 'sent'
  if (note === 'sent') return action === 'connect' ? 'Request sent' : 'Message sent'
  if (note === 'pending') return 'A request was already pending'
  if (note === 'connected') return 'Already connected'
  if (note === 'no_button') return action === 'connect' ? 'No Connect button on this profile' : 'No Message button on this profile'
  if (note === 'text_mismatch') return 'The text on the page did not match; nothing was sent'
  const long = /^too_long:(\d+)$/.exec(note)
  if (long) return `Too long for this account's ${long[1]}-character note; nothing was sent`
  return note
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
      return input.mode === 'prompt' && typeof input.prompt === 'string' ? `Searching: ${cutText(input.prompt, 80)}` : `Searching for people like ${names.person ?? 'this one'}`
    case 'pick_people':
      return 'Picking people'
    case 'list_people':
      return 'Listing the people found'
    case 'linkedin_search':
      return 'Building the LinkedIn search'
    case 'collect_search': {
      const n = collectPagesFrom(input.pages)
      return n === 1 ? 'Reading the search in the background' : `Reading ${n} pages of the search in the background`
    }
    case 'save_people': {
      const n = Array.isArray(input.rows) ? input.rows.length : 0
      const to = typeof input.label === 'string' ? input.label : 'the talent pool'
      return n === 1 ? `Saving 1 person to ${to}` : `Saving ${n} people to ${to}`
    }
    case 'remember_linkedin_id':
      return `Remembering LinkedIn's number for ${typeof input.name === 'string' && input.name.trim() ? cutText(input.name.trim(), 60) : 'a filter'}`
    case 'link_search':
      return `Filing the search under ${jobName(names, input.job_id)}`
    case 'continue_search':
      return 'Running the search again'
    case 'find_contact_details':
      return input.phone === true ? 'Finding a phone' : 'Finding contact details'
    case 'ask_user':
      return 'Asking you'
    case 'send_connection':
      return sendStepLabel('connect', names.opened ?? null)
    case 'send_message':
      return sendStepLabel('message', names.opened ?? null)
    case 'move_candidates': {
      const n = idList(input.candidate_ids).length
      return n === 1 ? `Moving 1 person in ${jobName(names, input.job_id)}` : `Moving ${n} people in ${jobName(names, input.job_id)}`
    }
    case 'reject_candidates': {
      const n = idList(input.candidate_ids).length
      return n === 1 ? `Rejecting 1 person in ${jobName(names, input.job_id)}` : `Rejecting ${n} people in ${jobName(names, input.job_id)}`
    }
    case 'restore_candidate':
      return `Restoring a candidate in ${jobName(names, input.job_id)}`
    case 'add_comment':
      return 'Adding a comment'
    case 'add_tag': {
      const tag = typeof input.tag === 'string' && input.tag.trim() ? cutText(input.tag.trim(), 40) : 'a tag'
      const n = idList(input.candidate_ids).length
      return n === 1 ? `Tagging 1 person "${tag}"` : `Tagging ${n} people "${tag}"`
    }
    default:
      return isBrowserTool(name) ? browserStepLabel(name, input, names) : 'Working'
  }
}

// ---------- saving people in full (2026-12-18) ----------

/** One person a full save goes through, as the extension takes them. */
export interface SaveRow {
  key: string
  name: string
  linkedin_url: string | null
  title: string | null
  company: string | null
  location: string | null
  candidate_id: string | null
}

export type SaveTarget = { kind: 'job'; job_id: string; stage_id: string | null } | { kind: 'pool' }

/** What happened to one person, as the extension answers. */
export interface SaveOutcome {
  key: string
  name: string
  status: 'saved' | 'already' | 'failed' | 'not_run' | 'held'
  /** stored: LinkedIn's PDF is now their resume; kept: they had one; none: no PDF came; null: no profile was opened. */
  resume: 'stored' | 'kept' | 'none' | null
  browsed: boolean
  error: string | null
  /** held: the criteria check said they didn't make it (failed) or couldn't confirm a must (unsure), and why. */
  check?: { id: string; verdict: 'failed' | 'unsure'; reason: string | null } | null
}

/** Whether a row needs the browser: someone not in Gio yet, with a LinkedIn profile to open. */
export function needsBrowse(row: SaveRow): boolean {
  return !row.candidate_id && !!row.linkedin_url
}

/** The rows to save from a list card: the keys asked for (else its picks, else none), savable ones only, once each. */
export function saveRowsFrom(list: ListData, keys: unknown): SaveRow[] {
  const wanted = Array.isArray(keys) && keys.length
    ? keys.filter((k): k is string => typeof k === 'string')
    : (list.picks ?? []).map((p) => p.key)
  const out: SaveRow[] = []
  for (const k of [...new Set(wanted)]) {
    const r = list.rows.find((x) => x.key === k)
    if (!r || (!r.candidate_id && !r.linkedin_url)) continue
    out.push({ key: r.key, name: r.name, linkedin_url: r.linkedin_url ?? null, title: r.title ?? null, company: r.company ?? null, location: r.location ?? null, candidate_id: r.candidate_id ?? null })
  }
  return out
}

/** How many profiles a save may open now, within the conversation's and the hour's limits. */
export function opensLeft(usage: Usage, counts: Pick<Counts, 'opensLastHour' | 'opensToday'>): number {
  return Math.max(0, Math.min(OPENS_PER_THREAD - usage.opens, OPENS_PER_HOUR - counts.opensLastHour, OPENS_PER_DAY - counts.opensToday))
}

/** The rows a save takes now: everyone in Gio already, and as many to browse as the limits leave. */
export function fitToOpens(rows: SaveRow[], left: number): { rows: SaveRow[]; held: SaveRow[] } {
  const taken: SaveRow[] = []
  const held: SaveRow[] = []
  let browse = 0
  for (const r of rows) {
    if (!needsBrowse(r)) taken.push(r)
    else if (browse < left) {
      taken.push(r)
      browse++
    } else held.push(r)
  }
  return { rows: taken, held }
}

/** A save of more than the free adds needs a live add permission covering the rest. */
export function saveGate(n: number, usage: Usage, permissions: Permission[], permissionId: unknown): Gate {
  const free = Math.max(0, FREE_ADDS - usage.adds)
  if (n <= free) return { ok: true, permission: null }
  const p = livePermission(permissions, permissionId, 'add')
  if (p && p.left >= n - free) return { ok: true, permission: p }
  return {
    ok: false,
    permission: 'add',
    count: n - free,
    why: `Saving ${n} people needs a yes${free ? ` beyond the ${free} you may still add` : ''}: call ask_user with permission "add" and count ${n - free}, then call save_people again with the permission_id it gives.`,
  }
}

/** Outcomes the extension sent back in a save's note; anything malformed is dropped. */
export function saveOutcomesFrom(note: string | null): SaveOutcome[] {
  if (!note) return []
  let raw: unknown
  try {
    raw = JSON.parse(note)
  } catch {
    return []
  }
  const list = raw && typeof raw === 'object' && Array.isArray((raw as { outcomes?: unknown }).outcomes) ? (raw as { outcomes: unknown[] }).outcomes : []
  const out: SaveOutcome[] = []
  for (const o of list) {
    if (!o || typeof o !== 'object') continue
    const x = o as Record<string, unknown>
    const status = x.status === 'saved' || x.status === 'already' || x.status === 'failed' || x.status === 'not_run' || x.status === 'held' ? x.status : null
    if (typeof x.key !== 'string' || !status) continue
    const resume = x.resume === 'stored' || x.resume === 'kept' || x.resume === 'none' ? x.resume : null
    out.push({
      key: x.key,
      name: typeof x.name === 'string' ? cutText(x.name, 120) : x.key,
      status,
      resume,
      browsed: x.browsed === true,
      error: typeof x.error === 'string' ? cutText(x.error, 200) : null,
      check: checkOf(x.check),
    })
  }
  return out
}

function checkOf(v: unknown): SaveOutcome['check'] {
  if (!v || typeof v !== 'object') return null
  const c = v as Record<string, unknown>
  if (typeof c.id !== 'string' || (c.verdict !== 'failed' && c.verdict !== 'unsure')) return null
  return { id: c.id, verdict: c.verdict, reason: typeof c.reason === 'string' ? cutText(c.reason, 200) : null }
}

/** "Saved 5 to Head of Design, 1 already there, 2 without a resume, 1 could not be saved" (joined by a middle dot). */
export function saveSummary(outcomes: SaveOutcome[], label: string): string {
  const saved = outcomes.filter((o) => o.status === 'saved').length
  const already = outcomes.filter((o) => o.status === 'already').length
  const failed = outcomes.filter((o) => o.status === 'failed').length
  const notRun = outcomes.filter((o) => o.status === 'not_run').length
  const held = outcomes.filter((o) => o.status === 'held').length
  const noResume = outcomes.filter((o) => (o.status === 'saved' || o.status === 'already') && o.resume === 'none').length
  const bits: string[] = []
  if (saved) bits.push(`Saved ${saved} to ${label}`)
  if (already) bits.push(`${already} already there`)
  if (held) bits.push(`${held} didn\u2019t make it`)
  if (noResume) bits.push(`${noResume} without a resume`)
  if (failed) bits.push(`${failed} could not be saved`)
  if (notRun) bits.push(`${notRun} not reached`)
  return bits.length ? bits.join(' \u00b7 ') : `Nothing saved to ${label}`
}

/** People a single save step takes at most: a save runs about 20 seconds a person, and the rest follow in another call. */
export const SAVE_PER_CALL = 8

/** What the model reads after a save: who made it, who came without a resume, and what is left. */
export function saveResultFor(outcomes: SaveOutcome[], later: string[], limited: number, label: string): Record<string, unknown> {
  const names = (s: SaveOutcome['status'] | 'no_resume') =>
    outcomes.filter((o) => (s === 'no_resume' ? (o.status === 'saved' || o.status === 'already') && o.resume === 'none' : o.status === s)).map((o) => o.name)
  const out: Record<string, unknown> = {
    summary: saveSummary(outcomes, label),
    saved: names('saved'),
    already: names('already'),
    without_resume: names('no_resume'),
    failed: outcomes.filter((o) => o.status === 'failed').map((o) => ({ name: o.name, error: o.error })),
  }
  const held = outcomes.filter((o) => o.status === 'held')
  if (held.length) {
    out.didnt_make_it = held.map((o) => ({ name: o.name, why: o.check?.reason ?? null, verdict: o.check?.verdict === 'unsure' ? 'could not confirm a must' : 'a must not met' }))
    out.didnt_make_it_rule = 'Not saved: the criteria check on their full profile. Tell the recruiter who and why in a few words; they can press Save anyway on the card. Never save them yourself.'
  }
  const notRun = outcomes.filter((o) => o.status === 'not_run')
  if (notRun.length) {
    out.not_reached = notRun.map((o) => o.name)
    out.stopped_because = notRun.find((o) => o.error)?.error ?? null
  } else if (later.length) out.next = `Call save_people again with keys ${JSON.stringify(later)} for the rest (${SAVE_PER_CALL} at a time).`
  if (limited) out.held_back = `${limited} more were not opened: the profile limit for now. Tell the recruiter.`
  return out
}

// ---------- LinkedIn search filters (2026-12-18) ----------

export type LinkedinIdKind = 'geo' | 'company' | 'industry' | 'school'

/** What a name is looked up by: lower case, no accents or punctuation, spaces collapsed. */
export function linkedinNameKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .slice(0, 160)
}

/** The address parameter LinkedIn carries each kind of filter in. */
const LI_PARAMS: Record<'geo' | 'current' | 'past' | 'industry' | 'school', string> = {
  geo: 'geoUrn',
  current: 'currentCompany',
  past: 'pastCompany',
  industry: 'industry',
  school: 'schoolFilter',
}

/** The filter's name on LinkedIn's page, for the instructions that set it there. */
const LI_FILTER_NAME: Record<'geo' | 'current' | 'past' | 'industry' | 'school', string> = {
  geo: 'Locations',
  current: 'Current company',
  past: 'Past company',
  industry: 'Industry',
  school: 'School',
}

const NETWORK_CODE: Record<string, string> = { '1st': 'F', '2nd': 'S', '3rd': 'O' }

/** The numbers the workspace already knows, by kind and name key. */
export type KnownLinkedinIds = Partial<Record<LinkedinIdKind, Record<string, string>>>

export interface LinkedinNeed {
  kind: LinkedinIdKind
  name: string
  filter: string
}

export interface LinkedinSearch {
  url: string
  filters: string | null
  needs: LinkedinNeed[]
  /** The rows used, for their last_used_at. */
  used: Array<{ kind: LinkedinIdKind; key: string }>
}

function nameList(v: unknown, max = 6): string[] {
  if (!Array.isArray(v)) return []
  const out: string[] = []
  const seen = new Set<string>()
  for (const x of v) {
    if (typeof x !== 'string') continue
    const t = cutText(x.replace(/\s+/g, ' ').trim(), 120)
    const k = linkedinNameKey(t)
    if (!t || !k || seen.has(k)) continue
    seen.add(k)
    out.push(t)
    if (out.length === max) break
  }
  return out
}

/** The kinds of the workspace memory a search would look up, by name key. */
export function linkedinLookups(input: Record<string, unknown>): Array<{ kind: LinkedinIdKind; key: string }> {
  const out: Array<{ kind: LinkedinIdKind; key: string }> = []
  for (const n of nameList(input.locations)) out.push({ kind: 'geo', key: linkedinNameKey(n) })
  for (const n of [...nameList(input.current_companies), ...nameList(input.past_companies)]) out.push({ kind: 'company', key: linkedinNameKey(n) })
  for (const n of nameList(input.industries)) out.push({ kind: 'industry', key: linkedinNameKey(n) })
  for (const n of nameList(input.schools)) out.push({ kind: 'school', key: linkedinNameKey(n) })
  return out.filter((l, i) => out.findIndex((m) => m.kind === l.kind && m.key === l.key) === i)
}

/**
 * A LinkedIn people search address with its filters in it. LinkedIn takes the keyword boxes
 * as text and the rest by its own numbers; a name the workspace hasn't looked up yet is left
 * out of the address and comes back under needs, to be set on the page once.
 */
export function linkedinSearchUrl(input: Record<string, unknown>, known: KnownLinkedinIds): LinkedinSearch {
  const params = new URLSearchParams()
  const words: string[] = []
  const needs: LinkedinNeed[] = []
  const used: Array<{ kind: LinkedinIdKind; key: string }> = []
  const text = (v: unknown, n: number) => (typeof v === 'string' && v.trim() ? cutText(v.replace(/\s+/g, ' ').trim(), n) : null)

  const keywords = text(input.keywords, 400)
  if (keywords) params.set('keywords', keywords)
  const title = text(input.title, 200)
  if (title) {
    params.set('titleFreeText', title)
    words.push(`Title: ${title}`)
  }
  const company = text(input.company, 200)
  if (company) {
    params.set('company', company)
    words.push(`Company: ${company}`)
  }
  const school = text(input.school, 200)
  if (school) {
    params.set('schoolFreetext', school)
    words.push(`School: ${school}`)
  }

  const network = (Array.isArray(input.network) ? input.network : []).filter((n): n is string => typeof n === 'string' && n in NETWORK_CODE)
  const codes = [...new Set(network.map((n) => NETWORK_CODE[n]))]
  if (codes.length) {
    params.set('network', JSON.stringify(codes))
    words.unshift([...new Set(network)].join(', '))
  }

  const facet = (slot: keyof typeof LI_PARAMS, kind: LinkedinIdKind, list: string[], prefix: string) => {
    const ids: string[] = []
    const shown: string[] = []
    for (const n of list) {
      const key = linkedinNameKey(n)
      const id = known[kind]?.[key]
      if (id) {
        if (!ids.includes(id)) ids.push(id)
        shown.push(n)
        used.push({ kind, key })
      } else needs.push({ kind, name: n, filter: LI_FILTER_NAME[slot] })
    }
    if (ids.length) {
      params.set(LI_PARAMS[slot], JSON.stringify(ids))
      words.push(`${prefix}${shown.join(', ')}`)
    }
  }
  facet('geo', 'geo', nameList(input.locations), '')
  facet('current', 'company', nameList(input.current_companies), 'Current: ')
  facet('past', 'company', nameList(input.past_companies), 'Past: ')
  facet('industry', 'industry', nameList(input.industries), 'Industry: ')
  facet('school', 'school', nameList(input.schools), 'School: ')

  const langs = (Array.isArray(input.profile_languages) ? input.profile_languages : [])
    .filter((l): l is string => typeof l === 'string' && /^[a-z]{2}$/i.test(l.trim()))
    .map((l) => l.trim().toLowerCase())
  if (langs.length) {
    params.set('profileLanguage', JSON.stringify([...new Set(langs)]))
    words.push(`Profile in ${[...new Set(langs)].join(', ')}`)
  }
  params.set('origin', 'FACETED_SEARCH')
  return {
    url: `https://www.linkedin.com/search/results/people/?${params.toString()}`,
    filters: words.length ? words.join(' \u00b7 ') : null,
    needs,
    used,
  }
}

/** The numbers a LinkedIn search address carries for one kind (a company: current and past). */
export function linkedinIdsInUrl(url: string | null | undefined, kind: LinkedinIdKind): string[] {
  if (!url) return []
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return []
  }
  if (!/(^|\.)linkedin\.com$/.test(u.hostname.toLowerCase())) return []
  const keys = kind === 'geo' ? ['geoUrn'] : kind === 'company' ? ['currentCompany', 'pastCompany'] : kind === 'industry' ? ['industry'] : ['schoolFilter']
  const out: string[] = []
  for (const k of keys) {
    const raw = u.searchParams.get(k)
    if (!raw) continue
    for (const m of raw.matchAll(/\d{1,20}/g)) if (!out.includes(m[0])) out.push(m[0])
  }
  return out
}

/** What the model reads back from linkedin_search. */
export function linkedinSearchResult(search: LinkedinSearch): Record<string, unknown> {
  const out: Record<string, unknown> = { url: search.url, filters: search.filters }
  if (search.needs.length) {
    out.needs = search.needs
    out.next =
      'open_page with url, then set each need on the page once: open its filter (in the bar over the results, else under All filters), type the name into the filter\'s own field, read the page, click LinkedIn\'s suggestion that matches (the right city or company, not a namesake), then Show results and read the page. The address then carries its number: call remember_linkedin_id with the kind, the name and the number. If LinkedIn has no such suggestion, say so and go on without it.'
  } else out.next = 'open_page with url, then read the results. Check the filters show as set on the page.'
  return out
}

// ---------- people read off a page (2026-12-18) ----------

export const PAGE_LIST_MAX = 50

/** A LinkedIn profile address, cleaned (no query or hash), or null. */
export function profileUrlOf(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  try {
    const u = new URL(raw.trim())
    if (u.protocol !== 'https:' || !/(^|\.)linkedin\.com$/.test(u.hostname)) return null
    if (!/^\/(in|talent\/profile)\//.test(u.pathname)) return null
    return `https://www.linkedin.com${u.pathname.replace(/\/+$/, '')}`
  } catch {
    return null
  }
}

/** The list card for people Gio read off a page: rows with a profile address, deduplicated, picks with Gio's reasons. */
export function pageListFrom(
  input: Record<string, unknown>,
  id: string,
  pageUrl: string | null,
  job: { id: string; title: string; job_code: string | null } | null,
): ListData {
  const raw = Array.isArray(input.people) ? (input.people as Array<Record<string, unknown>>) : []
  const seen = new Set<string>()
  const rows: ListRow[] = []
  const picks: ListPick[] = []
  for (const p of raw) {
    if (!p || typeof p !== 'object') continue
    const url = profileUrlOf(p.linkedin_url)
    const name = typeof p.name === 'string' ? cutText(p.name.trim(), 120) : ''
    if (!url || !name || seen.has(url)) continue
    seen.add(url)
    const key = `p${rows.length + 1}`
    const str = (v: unknown, n: number) => (typeof v === 'string' && v.trim() ? cutText(v.trim(), n) : null)
    rows.push({ key, name, title: str(p.title, 160), company: str(p.company, 120), location: str(p.location, 120), lane: null, candidate_id: null, linkedin_url: url, match_score: null, country: null, in_place: null })
    const why = str(p.why, 160)
    if (why) picks.push({ key, why })
    if (rows.length === PAGE_LIST_MAX) break
  }
  const title = typeof input.title === 'string' && input.title.trim() ? cutText(input.title.trim(), 120) : 'People from LinkedIn'
  return {
    project_id: id,
    name: title,
    url: pageUrl ?? 'https://www.linkedin.com/',
    counts: { gio: 0, pdl: 0, apollo: 0, total: rows.length, outside: 0 },
    rows,
    title,
    picks: picks.length ? picks : null,
    job,
    places: [],
    source: 'page',
    filters: typeof input.filters === 'string' && input.filters.trim() ? cutText(input.filters.replace(/\s+/g, ' ').trim(), 160) : null,
  }
}

// ---------- a whole search in one step (1.3.5, 2026-12-19) ----------
// The Dec 18 conversation spent 61 of its 74 steps clicking and reading search pages, each a
// model call: collect_search has the extension turn the pages in Gio's background tab and
// read the people off them itself, so a search costs one step whatever its length.

export function collectPagesFrom(v: unknown): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : COLLECT_PAGES_DEFAULT
  return Math.max(1, Math.min(COLLECT_PAGES_MAX, n))
}

/** A LinkedIn people search address collect_search may read, without its page number; else null. */
export function collectSearchUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  try {
    const u = new URL(raw.trim())
    if (u.protocol !== 'https:' || !/(^|\.)linkedin\.com$/.test(u.hostname)) return null
    if (!/^\/search\/results\/people\/?$/.test(u.pathname)) return null
    u.searchParams.delete('page')
    u.hash = ''
    return `https://www.linkedin.com/search/results/people/${u.search}`
  } catch {
    return null
  }
}

/** One person the extension read off a search page. */
export interface CollectedPerson {
  name: string
  linkedin_url: string
  title: string | null
  location: string | null
  /** The line LinkedIn shows under the person ("Current: SDR at Kavak", "Past: ..."). */
  snippet: string | null
}

/** What the extension sent back for a collect: the people, the pages it read and why it stopped early. */
export function collectedFrom(note: string | null): { people: CollectedPerson[]; pages: number; stopped: string | null } {
  let raw: unknown = null
  try {
    raw = note ? JSON.parse(note) : null
  } catch {
    raw = null
  }
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const str = (v: unknown, n: number) => (typeof v === 'string' && v.replace(/\s+/g, ' ').trim() ? cutText(v.replace(/\s+/g, ' ').trim(), n) : null)
  const seen = new Set<string>()
  const people: CollectedPerson[] = []
  for (const p of Array.isArray(o.people) ? o.people : []) {
    if (!p || typeof p !== 'object') continue
    const x = p as Record<string, unknown>
    const url = profileUrlOf(x.linkedin_url)
    const name = str(x.name, 120)
    if (!url || !name || seen.has(url)) continue
    seen.add(url)
    people.push({ name, linkedin_url: url, title: str(x.title, 160), location: str(x.location, 120), snippet: str(x.snippet, 160) })
    if (people.length === PAGE_LIST_MAX) break
  }
  const pages = typeof o.pages === 'number' && Number.isFinite(o.pages) ? Math.max(0, Math.round(o.pages)) : 0
  return { people, pages, stopped: str(o.stopped, 200) }
}

/** The step's line: "38 people from 4 pages". */
export function collectSummary(people: number, pages: number): string {
  if (!people) return pages ? 'Nobody on the search' : 'The search did not load'
  return `${people} ${people === 1 ? 'person' : 'people'} from ${pages} ${pages === 1 ? 'page' : 'pages'}`
}

// ---------- who is already in Gio (1.3.6, 2026-12-19) ----------
// A list Gio read off LinkedIn knows names and profile addresses only. lookup_many asks Gio
// ATS which of them are already candidates the recruiter can see, and which are already in
// the list's job, so the card shows Gio's glyph for them and Gio says so.

/** What lookup_many answers per person found. */
export interface InGioMatch {
  key: string
  candidate_id: string
  in_job: boolean
}

/** The matches lookup_many sent back, kept to rows the list has. */
export function inGioMatchesFrom(data: unknown, list: ListData): InGioMatch[] {
  const keys = new Set(list.rows.map((r) => r.key))
  const raw = data && typeof data === 'object' && Array.isArray((data as Record<string, unknown>).people) ? ((data as Record<string, unknown>).people as unknown[]) : []
  const out: InGioMatch[] = []
  const seen = new Set<string>()
  for (const m of raw) {
    if (!m || typeof m !== 'object') continue
    const x = m as Record<string, unknown>
    if (typeof x.key !== 'string' || !keys.has(x.key) || seen.has(x.key)) continue
    if (typeof x.candidate_id !== 'string' || !/^[0-9a-f-]{36}$/i.test(x.candidate_id)) continue
    seen.add(x.key)
    out.push({ key: x.key, candidate_id: x.candidate_id, in_job: x.in_job === true })
  }
  return out
}

/** The list with its in-Gio rows marked: lane gio, the candidate, in_job; counts follow. */
export function markInGio(list: ListData, matches: InGioMatch[]): ListData {
  if (!matches.length) return list
  const by = new Map(matches.map((m) => [m.key, m]))
  const rows = list.rows.map((r) => {
    const m = by.get(r.key)
    return m ? { ...r, lane: 'gio', candidate_id: m.candidate_id, in_job: list.job ? m.in_job : null } : r
  })
  const gio = rows.filter((r) => r.lane === 'gio').length
  return { ...list, rows, counts: { ...list.counts, gio } }
}

/** "12 already in Gio (3 in the job)", or null when nobody is. */
export function inGioSummary(list: ListData): string | null {
  const gio = list.rows.filter((r) => r.lane === 'gio').length
  if (!gio) return null
  const inJob = list.rows.filter((r) => r.lane === 'gio' && r.in_job === true).length
  return `${gio} already in Gio${inJob ? ` (${inJob} in the job)` : ''}`
}

/** A row's tag for the model: in Gio, or already in the list's job. */
function inGioTag(r: ListRow): string | null {
  if (r.lane !== 'gio') return null
  return r.in_job === true ? 'already in the job' : 'in Gio'
}

/** What the model reads after a collect: the card's rows in one short line each, to pick from. */
export function collectResultFor(list: ListData, collected: { people: CollectedPerson[]; pages: number; stopped: string | null }, asked: number): Record<string, unknown> {
  const snippets = new Map(collected.people.map((p) => [p.linkedin_url, p.snippet]))
  const out: Record<string, unknown> = {
    project_id: list.project_id,
    summary: [collectSummary(list.rows.length, collected.pages), inGioSummary(list)].filter(Boolean).join(' \u00b7 '),
    rows: list.rows.map((r) => [r.key, r.name, r.title, r.location, r.linkedin_url ? snippets.get(r.linkedin_url) : null, inGioTag(r), r.out ? `DIDN'T MAKE IT: ${r.out}` : null].filter(Boolean).join(' | ')),
  }
  if (collected.stopped) out.stopped_because = collected.stopped
  else if (collected.pages < asked && list.rows.length) out.note = 'The search ran out of pages: that is everyone it has.'
  out.next = list.rows.length
    ? 'pick_people with this project_id: your best first, a few words each on why (leave out who does not fit, and anyone marked already in the job). Then tell the recruiter in a line or two, saying how many are already in Gio when the summary counts any; save_people only when they want them saved.'
    : collected.pages
      ? 'Loosen one filter (network first, then keywords), say which, and collect again.'
      : 'The background read came back empty. If the search in your tab shows people, read_page there and list_people them (one page at a time) instead of collecting again; if it shows none, loosen one filter.'
  return out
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
    case 'move_candidates':
    case 'restore_candidate':
    case 'add_comment':
    case 'add_tag':
      return typeof data.summary === 'string' ? data.summary : null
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
    case 'list_people': {
      const n = typeof data.listed === 'number' ? data.listed : 0
      return n === 1 ? '1 person listed' : `${n} people listed`
    }
    case 'linkedin_search': {
      const f = typeof data.filters === 'string' && data.filters ? data.filters : null
      const needs = Array.isArray(data.needs) ? data.needs.length : 0
      if (needs) return `${f ?? 'No filters yet'} · ${needs} to set on the page`
      return f
    }
    case 'remember_linkedin_id':
      return data.remembered === true ? 'Remembered for the workspace' : typeof data.error === 'string' ? data.error : null
    case 'link_search':
      return data.linked === true ? 'Filed under the job' : typeof data.error === 'string' ? data.error : null
    case 'continue_search': {
      if (typeof data.error === 'string') return data.error
      const counts = (data.counts ?? {}) as { total?: number; gio?: number }
      const total = typeof counts.total === 'number' ? counts.total : 0
      if (!total) return 'Nobody found'
      return typeof counts.gio === 'number' && counts.gio ? `${total} people found, ${counts.gio} already in Gio` : `${total} people found`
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
  return t ? cutText(t, max) : null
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

// ---------- safe text ----------
// A JavaScript string is UTF-16: an emoji is two code units. Cutting with slice() can
// keep half of one, a lone surrogate, and both the Claude API and Postgres jsonb refuse
// text holding one (2026-12-18: a LinkedIn profile with an emoji near the cut ended the
// conversation and left it unsaved). Cut with cutText; wellFormed cleans anything else.

const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g

/** The text with any half character taken out. */
export function fixText(s: string): string {
  return s.replace(LONE_SURROGATE, '')
}

/** At most `max` code units, never ending in half a character. */
export function cutText(s: string, max: number): string {
  if (s.length <= max) return s
  let end = Math.max(0, max)
  const last = s.charCodeAt(end - 1)
  if (end > 0 && last >= 0xd800 && last <= 0xdbff) end -= 1
  return s.slice(0, end)
}

/** A copy of any JSON-like value with every string well formed: run on whatever goes to the model or the database. */
export function wellFormed<T>(value: T): T {
  if (typeof value === 'string') return fixText(value) as unknown as T
  if (Array.isArray(value)) return value.map((v) => wellFormed(v)) as unknown as T
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[fixText(k)] = wellFormed(v)
    return out as T
  }
  return value
}

export function clipText(s: string, max = TOOL_RESULT_MAX): string {
  return s.length > max ? cutText(s, max) + '\n... [cut]' : s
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
  const text = content
    .filter((b): b is { type: 'text'; text: string } => !!b && typeof b === 'object' && (b as { type?: unknown }).type === 'text' && typeof (b as { text?: unknown }).text === 'string')
    .map((b) => b.text.trim())
    .filter(Boolean)
    .join('\n\n')
  return cutText(text, 6000)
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

/** What waits on the panel: a question, browser steps to run, or a draft to send. Never the held results. */
export type PendingView =
  | { kind: 'ask'; id: string; question: string; detail: string | null; permission: PermissionKind | 'none'; count: number | null; options: AskOption[] | null; other_label: string | null }
  | { kind: 'browser'; calls: BrowserCall[] }
  | { kind: 'send'; id: string; action: SendAction; person_name: string | null; linkedin_url: string | null; text: string; max: number; version: string | null }
  | ({ kind: 'reject' } & Omit<PendingReject, 'kind' | 'held'>)
  | ({ kind: 'criteria' } & Omit<PendingCriteria, 'kind' | 'held'>)

export function pendingView(pending: Pending | null): PendingView | null {
  if (!pending) return null
  if (pending.kind === 'reject') {
    const { held: _held, ...view } = pending
    return view
  }
  if (pending.kind === 'criteria') {
    const { held: _held, ...view } = pending
    return view
  }
  if (pending.kind === 'ask') return { kind: 'ask', id: pending.id, question: pending.question, detail: pending.detail, permission: pending.permission, count: pending.count, options: pending.options ?? null, other_label: pending.other_label ?? null }
  if (pending.kind === 'browser') return { kind: 'browser', calls: pending.calls }
  return { kind: 'send', id: pending.id, action: pending.action, person_name: pending.person_name, linkedin_url: pending.linkedin_url, text: pending.text, max: pending.max ?? (pending.action === 'connect' ? CONNECT_NOTE_MAX : MESSAGE_MAX), version: pending.version ?? null }
}

/** What a thread shows the panel: never the transcript, never held results. */
export interface RunView {
  id: string
  /** The thread's first message, cut. */
  title: string
  goal: string
  status: RunStatus
  turns: Turn[]
  steps: Step[]
  pending: PendingView | null
  /** The latest reply (kept for the older panel). */
  report: string | null
  error: string | null
  usage: { turns: number; tokens: number; adds: number; lookups: number; opens: number; connects: number; messages: number }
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
    pending: pendingView(pending),
    report: lastReply ?? null,
    error: row.error,
    usage: { turns: usage.turns, tokens: tokensUsed(usage), adds: usage.adds, lookups: usage.lookups, opens: usage.opens, connects: usage.connects, messages: usage.messages },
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

// ---------- acting in Gio ATS (2026-12-21) ----------

/** Ids from a tool's list, deduplicated, at most PIPELINE_BATCH_MAX. */
export function idList(v: unknown): string[] {
  if (!Array.isArray(v)) return []
  const out: string[] = []
  for (const x of v) {
    if (typeof x !== 'string') continue
    const id = x.trim().toLowerCase()
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id) && !out.includes(id)) out.push(id)
    if (out.length === PIPELINE_BATCH_MAX) break
  }
  return out
}

/** Why someone can't be rejected here, in the card's words. */
function notRejectable(status: string, inJob: boolean): string | null {
  if (!inJob) return 'not in this job'
  if (status === 'active' || status === 'new') return null
  if (status === 'rejected') return 'already rejected'
  if (status === 'hired') return 'hired'
  if (status === 'offer') return 'at offer: change it on their Offer tab'
  return status
}

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null)

/** The rejection card from helper_reject_preview and what Gio asked for; who can't be rejected is set aside with why. */
export function rejectCardFrom(
  preview: unknown,
  input: Record<string, unknown>,
): { ok: true; card: Omit<PendingReject, 'kind' | 'id' | 'held'> } | { ok: false; why: string } {
  const p = (preview && typeof preview === 'object' ? preview : {}) as Record<string, unknown>
  const reasons = (Array.isArray(p.reasons) ? p.reasons : [])
    .map((r) => r as Record<string, unknown>)
    .filter((r) => str(r.id) && str(r.name))
    .map((r) => ({ id: str(r.id)!, name: cutText(str(r.name)!, 80) }))
  const templates = (Array.isArray(p.templates) ? p.templates : [])
    .map((t) => t as Record<string, unknown>)
    .filter((t) => str(t.id) && str(t.name))
    .map((t) => ({ id: str(t.id)!, name: cutText(str(t.name)!, 80), subject: str(t.subject) ? cutText(str(t.subject)!, 160) : null, reason_id: str(t.reason_id) }))
  const people: RejectPerson[] = []
  const skipped: Array<{ name: string; why: string }> = []
  for (const raw of Array.isArray(p.people) ? p.people : []) {
    const r = raw as Record<string, unknown>
    const id = str(r.candidate_id)
    if (!id) continue
    const name = str(r.name) ?? 'Unnamed candidate'
    const why = notRejectable(String(r.status ?? 'active'), r.in_job === true)
    if (why) {
      skipped.push({ name, why })
      continue
    }
    const upcoming = typeof r.upcoming_interviews === 'number' ? r.upcoming_interviews : Number(r.upcoming_interviews ?? 0)
    people.push({ candidate_id: id, name, email: str(r.email), stage_name: str(r.stage_name), upcoming_interviews: Number.isFinite(upcoming) ? upcoming : 0 })
  }
  if (!people.length) {
    return { ok: false, why: skipped.length ? `None of them can be rejected here: ${skipped.map((x) => `${x.name} (${x.why})`).join(', ')}.` : 'None of those people are in this job.' }
  }

  let reasonId = str(input.reason_id)
  if (reasonId && !reasons.some((r) => r.id === reasonId)) reasonId = null
  const words = str(input.reason)?.toLowerCase()
  if (!reasonId && words) {
    const exact = reasons.find((r) => r.name.toLowerCase() === words)
    const part = exact ?? reasons.find((r) => r.name.toLowerCase().includes(words) || words.includes(r.name.toLowerCase()))
    reasonId = part?.id ?? null
  }
  let templateId = str(input.template_id)
  if (templateId && !templates.some((t) => t.id === templateId)) templateId = null
  if (!templateId && reasonId) templateId = templates.find((t) => t.reason_id === reasonId)?.id ?? null
  if (!templateId) {
    const d = str(p.default_template_id)
    templateId = d && templates.some((t) => t.id === d) ? d : templates[0]?.id ?? null
  }
  const sender = str(p.sender)
  const asked = input.email === 'soon' || input.email === 'none' || input.email === 'morning' ? input.email : 'morning'
  const email: RejectEmail = !sender || !templateId ? 'none' : asked
  const note = str(input.note) ? cutText(str(input.note)!, 1000) : null
  return {
    ok: true,
    card: {
      job_id: str(p.job_id) ?? str(input.job_id) ?? '',
      job_title: str(p.job_title),
      people,
      skipped,
      reasons,
      templates,
      reason_id: reasonId,
      template_id: templateId,
      email,
      note,
      sender,
      morning_at: str(p.morning_at),
    },
  }
}

/** What the recruiter pressed on the card, checked against it: never anyone or anything the card didn't offer. */
export function rejectAnswerFrom(
  raw: unknown,
  card: Pick<PendingReject, 'people' | 'reasons' | 'templates' | 'sender'>,
): { ok: true; candidate_ids: string[]; reason_id: string; template_id: string | null; email: RejectEmail; note: string | null } | { ok: false; why: string } {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const offered = new Set(card.people.map((p) => p.candidate_id))
  const ids = idList(r.candidate_ids).filter((id) => offered.has(id))
  if (!ids.length) return { ok: false, why: 'Pick at least one person.' }
  const reason = str(r.reason_id)
  if (!reason || !card.reasons.some((x) => x.id === reason)) return { ok: false, why: 'Pick a reason.' }
  let template = str(r.template_id)
  if (template && !card.templates.some((t) => t.id === template)) template = null
  let email: RejectEmail = r.email === 'soon' || r.email === 'morning' ? r.email : 'none'
  if (!card.sender) email = 'none'
  if (email !== 'none' && !template) return { ok: false, why: 'Pick the email to send, or choose not to email.' }
  const note = str(r.note) ? cutText(str(r.note)!, 1000) : null
  return { ok: true, candidate_ids: ids, reason_id: reason, template_id: template, email, note }
}

/** When the rejection emails go, in a step's words. */
export function emailWhen(email: RejectEmail): string {
  if (email === 'soon') return 'in 2 minutes'
  if (email === 'morning') return 'tomorrow at 9:00'
  return ''
}

/** The rejection step's line once done: "Rejected 3 · emails go out tomorrow at 9:00 · 1 couldn't be rejected". */
export function rejectSummary(rejected: number, failed: number, email: RejectEmail): string {
  const bits = [rejected === 1 ? 'Rejected 1 person' : `Rejected ${rejected} people`]
  if (rejected && email !== 'none') bits.push(rejected === 1 ? `email goes out ${emailWhen(email)}` : `emails go out ${emailWhen(email)}`)
  if (rejected && email === 'none') bits.push('no email')
  if (failed) bits.push(failed === 1 ? '1 couldn\u2019t be rejected' : `${failed} couldn\u2019t be rejected`)
  return bits.join(' \u00b7 ')
}

/** The move step's line: "Moved 3 to Interview · 1 needs a scorecard". */
export function moveSummary(moved: number, stage: string, held: number, failed: number, already: number): string {
  const bits: string[] = []
  if (moved) bits.push(moved === 1 ? `Moved 1 to ${stage}` : `Moved ${moved} to ${stage}`)
  if (already) bits.push(already === 1 ? `1 already in ${stage}` : `${already} already in ${stage}`)
  if (held) bits.push(held === 1 ? '1 needs a scorecard first' : `${held} need a scorecard first`)
  if (failed) bits.push(failed === 1 ? '1 couldn\u2019t be moved' : `${failed} couldn\u2019t be moved`)
  return bits.join(' \u00b7 ') || 'Nobody moved'
}

/** A teammate a comment can tag. */
export interface Teammate {
  id: string
  name: string
}

/**
 * The comment as stored: each name in `mention` that matches one teammate becomes
 * `@[Name](user:id)` (src/lib/mentions.ts's form), replacing a written "@Name" or going first;
 * names that match nobody, or more than one person, come back unmatched.
 */
export function commentWithMentions(text: string, mention: unknown, team: Teammate[]): { content: string; tagged: Teammate[]; unmatched: string[] } {
  const wanted = Array.isArray(mention) ? mention.filter((m): m is string => typeof m === 'string' && !!m.trim()).map((m) => m.trim().replace(/^@/, '')) : []
  const fold = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
  let content = text.trim()
  const tagged: Teammate[] = []
  const unmatched: string[] = []
  for (const w of wanted.slice(0, 10)) {
    // The full name, else a first name only one teammate has ("@Priya").
    let hits = team.filter((t) => fold(t.name) === fold(w))
    if (!hits.length && !/\s/.test(w)) hits = team.filter((t) => fold(t.name).split(/\s+/)[0] === fold(w))
    const person = hits.length === 1 ? hits[0] : null
    if (!person) {
      unmatched.push(w)
      continue
    }
    if (tagged.some((t) => t.id === person.id)) continue
    tagged.push(person)
    const lower = content.toLowerCase()
    const written = lower.includes(`@${person.name.toLowerCase()}`) ? person.name : lower.includes(`@${w.toLowerCase()}`) ? w : person.name
    const escaped = written.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const plain = new RegExp(`@${escaped}(?![\\p{L}\\p{N}])`, 'iu')
    const stored = `@[${person.name}](user:${person.id})`
    content = plain.test(content) ? content.replace(plain, stored) : `${stored} ${content}`
  }
  return { content, tagged, unmatched }
}

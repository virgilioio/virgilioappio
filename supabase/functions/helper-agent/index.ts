// helper-agent (Gio Helper: the agent, 2026-12-18; the chat shell's threads the same day)
//
// The side panel is a conversation with Gio. Each message the recruiter writes
// goes into a thread (one helper_runs row) with a note on what page is in front
// of them and the briefs of the jobs they tagged with @; Gio carries it out
// step by step with Claude and the panel's own tools, asks when it needs a yes,
// and answers in a few sentences. Later messages continue the same thread.
//
// One request is one stretch of work (STEP_BUDGET_MS, ROUNDS_PER_STEP): the
// server appends what came in, asks the model, runs the tools it called, and
// hands back at a question for the recruiter (ask_user), at a draft to send
// (the card), at browser steps for the extension to run in Gio's working tab
// (pending.kind browser; their results come back through step), at Gio's
// answer, or when the stretch's budget is spent (then the panel calls again
// while `continue` is true). The row keeps the transcript, the turns, the steps the
// panel shows, the permissions a yes gave, usage.
//
//   start    { message, context, jobs? }      a new thread
//   message  { run_id, text, context, jobs? } the next message in a thread
//   step     { run_id, answer?: { id, yes, text? }, browser_results?: [...] }
//            the answer to a question or a send card; the results of browser steps the extension ran
//   note     { run_id, text }                 what the recruiter did in the panel (a list saved), told on the next message
//   stop     { run_id }
//   get      { run_id }
//   list     the last days' threads
//
// Who: the signed-in person, talent-pool rule (as chrome-extension-api). Every
// tool that touches Gio goes through chrome-extension-api in the caller's own
// name, so the rules and the words are the panel's own; the reads that need
// more (open jobs with their ids, Gio Fit dossiers, a job's brief) run under
// RLS here. The gates (credits, the sixth add) are enforced here, never by the
// model.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
import Anthropic from 'npm:@anthropic-ai/sdk';
import { handlePreflight, corsHeadersFor } from "../_shared/cors.ts";
import { callerFromRequest, type Caller, TALENT_POOL_REFUSED } from "../_shared/caller.ts";
import { normalizeLinkedinUrl, shapePerson, type LinkedinPerson } from "../_shared/linkedinProfile.ts";
import { type AskDossier, dossierBlock } from "../_shared/helperGio.ts";
import { BRIEF_TAGS_PER_MESSAGE, readJobBrief, renderJobBrief } from "../_shared/jobContext.ts";
import {
  AGENT_EFFORT, AGENT_MAX_OUTPUT, CONNECT_NOTE_MAX, MESSAGE_MAX, AGENT_MODEL, AGENT_TOOLS, EMPTY_USAGE, GOAL_MAX, LEASE_MS, MESSAGES_PER_THREAD, NOTES_MAX, ROUNDS_PER_STEP, RUNS_PER_DAY, STEP_BUDGET_MS, THREAD_LIST_DAYS,
  addUsage, agentSystemPrompt, queuedFrom, queuedMessageText, repairTranscript, type QueuedMessage, alreadySent, answerLine, answerResult, approvedText, askFromInput, browserResultsFrom, browserStepDetail, capFor, closePendingBlocks, gateFor, isBrowserTool, isSendTool, listJobFrom, listRowsFrom, lookupErrorWords, openableUrl, overCap, pageResultText, picksFrom, placesFrom, reportFrom, resultFor, runView, sendPermission, sendStepDetail, sendStepLabel, sendTextFrom, shouldContinue,
  collectPagesFrom, collectResultFor, collectSearchUrl, collectSummary, collectedFrom, inGioMatchesFrom, inGioSummary, markInGio, cutText, FREE_ADDS, SAVE_PER_CALL, opensCapText, fitToOpens, needsBrowse, opensLeft, saveGate, saveOutcomesFrom, saveResultFor, saveRowsFrom, saveSummary, linkedinIdsInUrl, linkedinLookups, linkedinNameKey, linkedinSearchResult, linkedinSearchUrl, pageListFrom, refLabel, spendPermission, stepDetail, stepLabel, threadSummary, toolResultText, toolUses, turnsFrom, userMessage, wellFormed,
  commentWithMentions, gioPageFrom, idList, moveSummary, rejectAnswerFrom, rejectCardFrom, rejectSummary, emailWhen, FREE_MOVES,
  type PendingCriteria, type PendingReject, type StepUndo, type MoveUndoItem, type Teammate, type GioPage,
  type AgentContext, type AgentJob, type BrowserCall, type KnownLinkedinIds, type LinkedinIdKind, type BrowserResult, type HeldResult, type ListData, type Names, type PageNow, type PageState, type Pending, type PendingSend, type Permission, type StepAdded, type RunRow, type RunStatus, type SendAction, type Step, type Turn, type TurnJob, type TaggedSearch, type Usage, searchBrief,
} from "../_shared/helperAgent.ts";
import { noteLimitFrom, noteProblems, noteVersionFrom, versionLabel } from "../_shared/outreachNotes.ts";
import {
  CHECKS_PER_DAY, PERSON_JUDGE_SCHEMA, PERSON_JUDGE_SYSTEM, ROWS_JUDGE_SCHEMA, ROWS_JUDGE_SYSTEM, ROWS_PER_JUDGE,
  appliedFromRows, approvedCriteria, cardAnswerFrom, cardCriteria, checksFrom, criteriaBlock, criteriaKey, criteriaRowsFrom,
  factsText, jobApprovedBefore, jsonFromText, overallOf, personKey, profileText, reasonOf, rowChecksFrom, rowOut, rowText, tenureFacts,
  type CriteriaRow, type Position, type SearchCriterion,
} from "../_shared/sourcingChecks.ts";

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ?? '';
const ANTHROPIC_API_KEY = Deno.env.get('ANTHROPIC_API_KEY');
const MODEL_TIMEOUT_MS = 100_000;
const TZ = 'America/Mexico_City';

const admin = createClient(SUPABASE_URL, SERVICE_KEY);

type Json = Record<string, unknown>;

class Refusal extends Error {
  constructor(message: string, readonly status: number, readonly code: string) {
    super(message);
  }
}

interface Ctx {
  caller: Caller;
  tenantId: string;
  organizationId: string;
  user: SupabaseClient;
  authHeader: string;
}

function userClient(authHeader: string): SupabaseClient {
  return createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

const nowIso = () => new Date().toISOString();
const newId = () => crypto.randomUUID();
const dayOf = (iso: string | Date) => new Date(iso).toLocaleDateString('en-CA', { timeZone: TZ });

// ---------- the panel's own tools, in the caller's name ----------

/** One call to chrome-extension-api with the caller's token: same rules, same words. */
async function callApi(ctx: Ctx, action: string, body: Json, timeoutMs = 60_000): Promise<{ ok: boolean; status: number; data: Json }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/chrome-extension-api`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: ANON_KEY, Authorization: ctx.authHeader },
      body: JSON.stringify({ action, ...body }),
      signal: controller.signal,
    });
    const text = await res.text();
    let data: Json = {};
    try {
      data = text ? (JSON.parse(text) as Json) : {};
    } catch {
      data = {};
    }
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    console.error('[helper-agent] chrome-extension-api', action, 'failed:', err instanceof Error ? err.message : err);
    return { ok: false, status: 502, data: { error: 'Gio did not answer in time.', error_code: 'TIMEOUT' } };
  } finally {
    clearTimeout(timer);
  }
}

/** The list with the people already in Gio marked (1.3.6). A lookup that fails leaves it as read. */
async function withInGio(ctx: Ctx, list: ListData): Promise<ListData> {
  const people = list.rows.filter((r) => r.linkedin_url).map((r) => ({ key: r.key, name: r.name, linkedin_url: r.linkedin_url, company: r.company }));
  if (!people.length) return list;
  const r = await callApi(ctx, 'lookup_many', { people, job_id: list.job?.id ?? null }, 25_000);
  if (!r.ok) {
    console.error('[helper-agent] in-Gio check failed:', r.status);
    return list;
  }
  return markInGio(list, inGioMatchesFrom(r.data, list));
}

/** The open jobs the caller can see, with their ids (the Ask Gio read plus id). */
async function openJobs(ctx: Ctx): Promise<AgentJob[]> {
  const { data } = await ctx.user
    .from('jobs')
    .select('id, title, job_code, skills, skill_priorities, location, additional_locations, work_mode, min_years_experience, max_years_experience, salary_min, salary_max, currency, salary_period, updated_at, organizations ( name )')
    .eq('status', 'open')
    .is('deleted_at', null)
    .order('updated_at', { ascending: false })
    .limit(25);
  // deno-lint-ignore no-explicit-any
  return ((data ?? []) as any[]).map((j) => ({
    id: j.id,
    title: j.title ?? 'Untitled job',
    job_code: j.job_code ?? null,
    client: j.organizations?.name ?? null,
    skills: Array.isArray(j.skills) ? j.skills.filter((s: unknown) => typeof s === 'string') : [],
    skill_priorities: j.skill_priorities && typeof j.skill_priorities === 'object' ? j.skill_priorities : null,
    location: j.location ?? null,
    additional_locations: Array.isArray(j.additional_locations) ? j.additional_locations : null,
    work_mode: j.work_mode ?? null,
    min_years: j.min_years_experience ?? null,
    max_years: j.max_years_experience ?? null,
    salary_min: j.salary_min ?? null,
    salary_max: j.salary_max ?? null,
    currency: j.currency ?? null,
    salary_period: j.salary_period ?? null,
  }));
}

/** The Gio Fit dossiers the caller can see for a candidate (RLS hides the rest). */
async function dossiers(ctx: Ctx, candidateId: string): Promise<AskDossier[]> {
  const { data } = await ctx.user
    .from('job_candidate_associations')
    .select('status, ai_fit_score, ai_fit_generated_at, ai_fit_analysis, jobs!inner ( title, job_code, status ), job_hiring_stages ( custom_stage_name, job_stages ( stage_name ) )')
    .eq('candidate_id', candidateId)
    .order('ai_fit_generated_at', { ascending: false, nullsFirst: false })
    .limit(6);
  // deno-lint-ignore no-explicit-any
  return ((data ?? []) as any[]).map((a) => ({
    job_title: a.jobs?.title ?? 'Untitled job',
    job_code: a.jobs?.job_code ?? null,
    job_status: a.jobs?.status ?? null,
    stage_name: a.job_hiring_stages?.custom_stage_name || a.job_hiring_stages?.job_stages?.stage_name || null,
    status: a.status ?? null,
    score: typeof a.ai_fit_score === 'number' ? a.ai_fit_score : null,
    generated_at: a.ai_fit_generated_at ?? null,
    analysis: a.ai_fit_analysis && typeof a.ai_fit_analysis === 'object' ? a.ai_fit_analysis : null,
  }));
}

interface CandidateLite {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  linkedin_url: string | null;
  title: string | null;
  company: string | null;
  url: string;
  jobs: Array<{ job_id: string; job_title: string; stage_name: string | null; status: string | null; fit_score: number | null }>;
}

function liteCandidate(c: Json | null | undefined): CandidateLite | null {
  if (!c || typeof c.id !== 'string') return null;
  const jobs = Array.isArray(c.jobs) ? (c.jobs as Json[]) : [];
  return {
    id: c.id,
    name: (c.name as string | null) ?? null,
    email: (c.email as string | null) ?? null,
    phone: (c.phone as string | null) ?? null,
    linkedin_url: (c.linkedin_url as string | null) ?? null,
    title: (c.title as string | null) ?? null,
    company: (c.company as string | null) ?? null,
    url: typeof c.url === 'string' ? c.url : `/candidates/${c.id}`,
    jobs: jobs.map((j) => ({
      job_id: String(j.job_id),
      job_title: String(j.job_title ?? 'Untitled job'),
      stage_name: (j.stage_name as string | null) ?? null,
      status: (j.status as string | null) ?? null,
      fit_score: typeof j.fit_score === 'number' ? j.fit_score : null,
    })),
  };
}

// ---------- run storage ----------

interface RunRecord extends RunRow {
  tenant_id: string;
  user_id: string;
  context: Json;
  turns: Turn[];
  messages: unknown[];
  steps: Step[];
  pending: Pending | null;
  permissions: Permission[];
  usage: Usage;
}

function recordFrom(row: Json): RunRecord {
  const context = (row.context && typeof row.context === 'object' ? row.context : {}) as Json;
  return {
    id: String(row.id),
    tenant_id: String(row.tenant_id),
    user_id: String(row.user_id),
    goal: String(row.goal ?? ''),
    status: (row.status as RunStatus) ?? 'running',
    context,
    turns: turnsFrom(context.turns),
    messages: Array.isArray(row.messages) ? row.messages : [],
    steps: Array.isArray(row.steps) ? (row.steps as Step[]).map((s) => ({ ...s, turn: typeof s.turn === 'number' ? s.turn : 1 })) : [],
    pending: row.pending && typeof row.pending === 'object' ? (row.pending as Pending) : null,
    permissions: Array.isArray(row.permissions) ? (row.permissions as Permission[]) : [],
    usage: { ...EMPTY_USAGE, ...((row.usage && typeof row.usage === 'object' ? row.usage : {}) as Partial<Usage>) },
    report: (row.report as string | null) ?? null,
    error: (row.error as string | null) ?? null,
    created_at: String(row.created_at),
    updated_at: (row.updated_at as string | null) ?? null,
    finished_at: (row.finished_at as string | null) ?? null,
  };
}

/** The row as the panel's view reads it (turns travel inside context). */
function viewOf(run: RunRecord) {
  return runView({ ...run, turns: run.turns });
}

const RUN_COLUMNS = 'id, tenant_id, user_id, goal, status, context, messages, steps, pending, permissions, usage, report, error, created_at, updated_at, finished_at, working_until';
const ALL_STATUSES = ['running', 'waiting', 'done', 'stopped', 'failed'];

async function loadRun(ctx: Ctx, runId: string): Promise<RunRecord> {
  const { data } = await admin.from('helper_runs').select(`${RUN_COLUMNS}, removed_at`).eq('id', runId).eq('user_id', ctx.caller.userId).maybeSingle();
  if (!data) throw new Refusal('This conversation is not one of yours.', 404, 'NOT_FOUND');
  if ((data as Json).removed_at) throw new Refusal('This conversation was deleted.', 404, 'REMOVED');
  return recordFrom(data as Json);
}

/**
 * Keeps which Find searches a conversation made, continued or filed (2026-12-19): many
 * conversations to one search, so deleting a conversation never touches its searches.
 * A link that can't be written is logged and the conversation goes on.
 */
async function linkProject(run: RunRecord, projectId: unknown, how: 'made' | 'continued' | 'filed') {
  if (typeof projectId !== 'string' || !/^[0-9a-f-]{36}$/i.test(projectId) || !run.id) return;
  const at = nowIso();
  const { data: existing } = await admin.from('helper_run_projects').select('how').eq('run_id', run.id).eq('project_id', projectId).maybeSingle();
  const { error } = existing
    ? await admin.from('helper_run_projects').update({ last_at: at }).eq('run_id', run.id).eq('project_id', projectId)
    : await admin.from('helper_run_projects').insert({ run_id: run.id, project_id: projectId, tenant_id: run.tenant_id, user_id: run.user_id, how, first_at: at, last_at: at });
  if (error) console.error('[helper-agent] search link failed:', error.message);
}

/**
 * Takes the lease on a run so one server call at a time drives it: a free lease (null),
 * else one that ran out. Two plain conditional updates, each atomic, so two callers can't
 * both win. Never one `.or('working_until.is.null,working_until.lt.<time>')`: through
 * PostgREST that matched no row at all (406 on every claim, 2026-12-18), so no message,
 * answer, second stretch or browser step could ever continue a conversation.
 */
async function claimRun(ctx: Ctx, runId: string, statuses: string[]): Promise<RunRecord | null> {
  const until = new Date(Date.now() + LEASE_MS).toISOString();
  const attempt = async (lease: 'free' | 'expired') => {
    let q = admin
      .from('helper_runs')
      .update({ working_until: until })
      .eq('id', runId)
      .eq('user_id', ctx.caller.userId)
      .is('removed_at', null)
      .in('status', statuses);
    q = lease === 'free' ? q.is('working_until', null) : q.lt('working_until', nowIso());
    const { data, error } = await q.select(RUN_COLUMNS);
    if (error) console.error('[helper-agent] claim failed:', error.message);
    const rows = (data ?? []) as Json[];
    return rows.length ? recordFrom(rows[0]) : null;
  };
  return (await attempt('free')) ?? (await attempt('expired'));
}

function markStopped(run: RunRecord) {
  run.status = 'stopped';
  run.pending = null;
  run.steps = run.steps.map((s) => (s.state === 'running' || s.state === 'waiting' ? { ...s, state: 'failed', detail: 'Stopped' } : s));
}

async function saveRun(run: RunRecord, release = false, restart = false) {
  const terminal = run.status === 'done' || run.status === 'stopped' || run.status === 'failed';
  // A Stop that landed meanwhile stands: a working stretch never writes over it.
  // Every string is made well formed first: Postgres jsonb refuses half an emoji.
  let q = admin
    .from('helper_runs')
    .update(wellFormed({
      status: run.status,
      context: { ...run.context, turns: run.turns },
      messages: run.messages,
      steps: run.steps,
      pending: run.pending,
      permissions: run.permissions,
      usage: run.usage,
      report: run.report,
      error: run.error,
      finished_at: terminal ? (run.finished_at ?? nowIso()) : null,
      ...(release || terminal ? { working_until: null } : {}),
    }))
    .eq('id', run.id);
  // A message written after Stop starts the conversation again (restart): that save is the one
  // that may replace "stopped" (2026-12-22; before, it was refused and Gio quit at once, for good).
  if (!terminal && !restart) q = q.neq('status', 'stopped');
  const { error } = await q;
  if (!error) return;
  console.error('[helper-agent] save failed:', error.message);
  // Never leave a conversation stuck as working: close it as failed, with words the panel shows.
  run.status = 'failed';
  run.pending = null;
  run.error = 'Gio lost track of this conversation. Start a new one to go on.';
  run.steps = run.steps.map((s) => (s.state === 'running' || s.state === 'waiting' ? { ...s, state: 'failed', detail: 'Stopped' } : s));
  const fallback = await admin
    .from('helper_runs')
    .update({ status: 'failed', pending: null, error: run.error, finished_at: nowIso(), working_until: null })
    .eq('id', run.id)
    .neq('status', 'stopped');
  if (fallback.error) console.error('[helper-agent] closing after a failed save failed too:', fallback.error.message);
}

const currentTurn = (run: RunRecord) => Math.max(1, run.turns.length);

function pushStep(run: RunRecord, step: Omit<Step, 'id' | 'at' | 'turn'> & { id?: string }): Step {
  const s: Step = { id: step.id ?? newId(), kind: step.kind, label: step.label, detail: step.detail, state: step.state, at: nowIso(), turn: currentTurn(run) };
  if (step.data) s.data = step.data;
  run.steps = [...run.steps, s];
  return s;
}

function setStep(run: RunRecord, id: string, patch: Partial<Step>) {
  run.steps = run.steps.map((s) => (s.id === id ? { ...s, ...patch } : s));
}

// ---------- the page in front of the recruiter ----------

function pageNow(run: RunRecord): PageNow {
  const person = run.context.person as LinkedinPerson | null | undefined;
  const inGio = run.context.in_gio as CandidateLite | null | undefined;
  const kindRaw = typeof run.context.page_kind === 'string' ? run.context.page_kind : null;
  const title = typeof run.context.page_title === 'string' ? run.context.page_title : null;
  if (person?.name || run.context.linkedin_url) {
    const role = person ? [person.current_title, person.current_company].filter(Boolean).join(' at ') : '';
    return { kind: 'profile', title, person_name: person?.name ?? null, person_line: role || null, in_gio_name: inGio?.name ?? null };
  }
  const kind = kindRaw === 'search' || kindRaw === 'linkedin' || kindRaw === 'gio' || kindRaw === 'other' ? kindRaw : 'none';
  const gio = kind === 'gio' ? ((run.context.gio_page as GioPage | null | undefined) ?? null) : null;
  return { kind, title, person_name: null, person_line: null, in_gio_name: null, ...(gio ? { gio } : {}) };
}

/**
 * What the panel says is open now: the profile it read, the candidate it
 * matched, the kind of page. Gio is looked up only when the page changed.
 */
async function applyPage(ctx: Ctx, run: RunRecord, raw: Json | null) {
  if (!raw) return;
  const person = raw.person ? shapePerson(raw.person, (raw.person as Json).linkedin_url as string | undefined) : null;
  const linkedin_url = normalizeLinkedinUrl(typeof raw.linkedin_url === 'string' ? raw.linkedin_url : person?.linkedin_url ?? null);
  const candidateId = typeof raw.candidate_id === 'string' ? raw.candidate_id : null;
  const kind = typeof raw.page_kind === 'string' ? cutText(raw.page_kind, 20) : typeof raw.page === 'string' ? cutText(raw.page, 20) : null;
  const title = typeof raw.page_title === 'string' ? cutText(raw.page_title, 120) : null;
  // The account's note box, as the extension last saw it (300 with Premium, 200 without).
  const noteLimit = noteLimitFrom(raw.note_limit);

  const before = run.context;
  const samePerson = linkedin_url && before.linkedin_url === linkedin_url;
  let inGio = samePerson ? ((before.in_gio as CandidateLite | null | undefined) ?? null) : null;
  if (candidateId && (!inGio || inGio.id !== candidateId)) {
    const r = await callApi(ctx, 'lookup', { candidate_id: candidateId });
    inGio = r.ok ? liteCandidate(r.data.candidate as Json | undefined) : null;
  } else if (!inGio && !samePerson && (linkedin_url || person?.email)) {
    const r = await callApi(ctx, 'lookup', { linkedin_url, email: person?.email ?? null, name: person?.name ?? null, company: person?.current_company ?? null });
    if (r.ok && r.data.exists === true) inGio = liteCandidate(r.data.candidate as Json | undefined);
  }
  // On a Gio ATS page (2026-12-21): the job and candidate it shows, named once per page.
  const gioAt = kind === 'gio' ? gioPageFrom(raw.page_url) : null;
  let gioPage: GioPage | null = null;
  if (gioAt) {
    const was = before.gio_page as GioPage | null | undefined;
    if (was && was.job_id === gioAt.job_id && was.candidate_id === gioAt.candidate_id) gioPage = was;
    else {
      gioPage = { ...gioAt };
      if (gioAt.job_id) {
        const { data: job } = await ctx.user.from('jobs').select('title').eq('id', gioAt.job_id).maybeSingle();
        const t = (job as { title?: string } | null)?.title;
        if (t) gioPage.job_title = cutText(t, 120);
        else gioPage.job_id = null;
      }
      if (gioAt.candidate_id) {
        const r = await callApi(ctx, 'lookup', { candidate_id: gioAt.candidate_id });
        const c = r.ok ? liteCandidate(r.data.candidate as Json | undefined) : null;
        if (c) gioPage.candidate_name = c.name;
        else gioPage.candidate_id = null;
      }
      if (!gioPage.job_id && !gioPage.candidate_id) gioPage = null;
    }
  }
  run.context = {
    ...before,
    gio_page: gioPage,
    person: person && person.name ? person : samePerson ? before.person ?? null : null,
    linkedin_url,
    in_gio: inGio,
    page_kind: kind,
    page_title: title,
    ...(noteLimit ? { note_limit: noteLimit } : {}),
  };
}

/** The briefs of the jobs a message tagged, and the chips the turn keeps. */
async function taggedJobs(ctx: Ctx, run: RunRecord, ids: unknown, names: Names): Promise<{ briefs: string[]; jobs: TurnJob[] }> {
  const list = (Array.isArray(ids) ? ids : []).filter((x): x is string => typeof x === 'string').slice(0, BRIEF_TAGS_PER_MESSAGE);
  const briefs: string[] = [];
  const jobs: TurnJob[] = [];
  for (const id of list) {
    const brief = await readJobBrief(ctx.user, id);
    if (!brief) {
      briefs.push(`The tagged job ${id} is not one the recruiter can open.`);
      continue;
    }
    names.jobs[brief.id] = brief.title;
    jobs.push({ id: brief.id, title: brief.title, job_code: brief.job_code });
    briefs.push(renderJobBrief(brief));
  }
  if (jobs.length) {
    const known = (Array.isArray(run.context.jobs) ? run.context.jobs : []) as Array<{ id: string; title: string }>;
    const merged = new Map(known.map((j) => [j.id, j]));
    for (const j of jobs) merged.set(j.id, { id: j.id, title: j.title });
    run.context = { ...run.context, jobs: [...merged.values()] };
  }
  return { briefs, jobs };
}

/**
 * The Find searches a message tagged with @ (2026-12-19): each read under the recruiter's
 * own rights, linked to the conversation, its brief for the model and a chip on the turn.
 */
async function taggedSearches(ctx: Ctx, run: RunRecord, ids: unknown, names: Names): Promise<{ briefs: string[]; chips: TurnJob[]; ids: string[] }> {
  const list = (Array.isArray(ids) ? ids : []).filter((x): x is string => typeof x === 'string').slice(0, BRIEF_TAGS_PER_MESSAGE);
  const briefs: string[] = [];
  const chips: TurnJob[] = [];
  const found: string[] = [];
  for (const id of list) {
    const r = await callApi(ctx, 'find_open', { project_id: id });
    if (!r.ok) {
      briefs.push(`The tagged search ${id} is not one the recruiter can open (it may have been archived or removed on the Find page).`);
      continue;
    }
    const job = listJobFrom(r.data.job);
    if (job) names.jobs[job.id] = job.title;
    const search: TaggedSearch = { project_id: id, name: String(r.data.name ?? 'Find search'), job, places: placesFrom(r.data.places) };
    chips.push({ id, title: search.name, job_code: null, kind: 'search' });
    briefs.push(searchBrief(search));
    found.push(id);
  }
  return { briefs, chips, ids: found };
}

// ---------- tools ----------

interface ToolOutcome {
  data: Json;
  error: boolean;
  list?: ListData;
  /** Someone saved: the panel's "added to Gio ATS" toast. */
  added?: StepAdded;
  /** What the step changed in Gio ATS, for the panel's Undo (2026-12-21). */
  undo?: StepUndo;
}

/** Gio's working tab as the last browser step left it (phase 2). */
interface BrowserState {
  url: string;
  title: string;
  kind: PageState['kind'];
  /** On a profile: the person as Gio's reader structured them, with the address. */
  person: LinkedinPerson | null;
  in_gio: CandidateLite | null;
  /** The last read's elements by ref, for the step words. */
  elements: Record<number, string>;
}

function browserState(run: RunRecord): BrowserState | null {
  const b = run.context.browser;
  if (!b || typeof b !== 'object') return null;
  const s = b as Partial<BrowserState>;
  if (typeof s.url !== 'string') return null;
  return {
    url: s.url,
    title: typeof s.title === 'string' ? s.title : '',
    kind: (s.kind as PageState['kind']) ?? 'other',
    person: s.person && typeof s.person === 'object' ? (s.person as LinkedinPerson) : null,
    in_gio: s.in_gio && typeof s.in_gio === 'object' ? (s.in_gio as CandidateLite) : null,
    elements: s.elements && typeof s.elements === 'object' ? (s.elements as Record<number, string>) : {},
  };
}

function namesFor(run: RunRecord): Names {
  const person = (run.context.person as LinkedinPerson | null | undefined)?.name ?? null;
  const jobs: Record<string, string> = {};
  for (const j of (Array.isArray(run.context.jobs) ? run.context.jobs : []) as Array<{ id: string; title: string }>) jobs[j.id] = j.title;
  const b = browserState(run);
  return { person, jobs, opened: b?.person?.name ?? null, elements: b?.elements ?? {} };
}

/** The person on the page, as the panel read it, for an add. */
function profilePerson(run: RunRecord): Json | null {
  const p = run.context.person as LinkedinPerson | null | undefined;
  return p && p.name ? (p as unknown as Json) : null;
}

/** The person on the profile Gio opened in its working tab. */
function openedPerson(run: RunRecord): Json | null {
  const b = browserState(run);
  return b && b.kind === 'profile' && b.person && b.person.name ? (b.person as unknown as Json) : null;
}

/** Someone already in Gio, as chrome-extension-api's add takes a person (it matches them back to their record). */
function candidatePerson(c: CandidateLite | null): Json | null {
  if (!c || !c.name) return null;
  return { name: c.name, email: c.email, phone: c.phone, linkedin_url: c.linkedin_url, current_title: c.title, current_company: c.company };
}

/** LinkedIn's numbers the workspace already learned, for a search's names; none when the table isn't there yet. */
async function knownLinkedinIds(tenantId: string, lookups: Array<{ kind: LinkedinIdKind; key: string }>): Promise<KnownLinkedinIds> {
  const known: KnownLinkedinIds = {};
  if (!lookups.length) return known;
  const { data, error } = await admin
    .from('helper_linkedin_ids')
    .select('kind, name_key, linkedin_id')
    .eq('tenant_id', tenantId)
    .in('name_key', [...new Set(lookups.map((l) => l.key))]);
  if (error) {
    console.error('[helper-agent] linkedin ids read failed:', error.message);
    return known;
  }
  for (const r of (data ?? []) as Array<{ kind: LinkedinIdKind; name_key: string; linkedin_id: string }>) {
    (known[r.kind] ??= {})[r.name_key] = r.linkedin_id;
  }
  return known;
}

async function touchLinkedinIds(tenantId: string, used: Array<{ kind: LinkedinIdKind; key: string }>) {
  const keys = [...new Set(used.map((u) => u.key))];
  const { error } = await admin.from('helper_linkedin_ids').update({ last_used_at: nowIso() }).eq('tenant_id', tenantId).in('name_key', keys);
  if (error) console.error('[helper-agent] linkedin ids touch failed:', error.message);
}

async function runTool(ctx: Ctx, run: RunRecord, name: string, input: Json, names: Names): Promise<ToolOutcome> {
  const gate = gateFor(name, input, { usage: run.usage, permissions: run.permissions });
  if (gate.ok === false) {
    const refused: Json = { refused: 'permission_needed', permission: gate.permission, how: gate.why };
    return { data: refused, error: false };
  }

  switch (name) {
    case 'lookup_person': {
      const body: Json = {};
      for (const k of ['linkedin_url', 'email', 'name', 'company', 'candidate_id']) if (typeof input[k] === 'string' && input[k]) body[k] = input[k];
      if (!body.candidate_id && !body.linkedin_url && !body.email) {
        const url = run.context.linkedin_url;
        if (typeof url === 'string') body.linkedin_url = url;
      }
      const r = await callApi(ctx, 'lookup', body);
      if (!r.ok) return { data: r.data, error: true };
      const c = liteCandidate(r.data.candidate as Json | undefined);
      return { data: c ? { exists: true, candidate: c } : { exists: false }, error: false };
    }
    case 'list_open_jobs': {
      const jobs = await openJobs(ctx);
      for (const j of jobs) names.jobs[j.id] = j.title;
      run.context = { ...run.context, jobs: jobs.map((j) => ({ id: j.id, title: j.title })) };
      return { data: { jobs }, error: false };
    }
    case 'job_brief': {
      if (typeof input.job_id !== 'string') return { data: { error: 'job_id is needed.' }, error: true };
      const brief = await readJobBrief(ctx.user, input.job_id);
      if (!brief) return { data: { error: 'This job is not one you can open.' }, error: true };
      names.jobs[brief.id] = brief.title;
      return { data: { active: brief.candidates.length, stages: brief.stages.length, text: renderJobBrief(brief) }, error: false };
    }
    case 'job_stages': {
      const r = await callApi(ctx, 'stages', { job_id: input.job_id });
      return { data: r.data, error: !r.ok };
    }
    case 'read_gio_fit': {
      if (typeof input.candidate_id !== 'string') return { data: { error: 'candidate_id is needed.' }, error: true };
      const list = await dossiers(ctx, input.candidate_id);
      return { data: { scored: list.filter((d) => d.score != null).length, text: dossierBlock(list).join('\n') || 'No Gio Fit yet for this candidate.' }, error: false };
    }
    case 'add_to_gio': {
      let candidate: CandidateLite | null = null;
      if (input.who === 'candidate') {
        if (typeof input.candidate_id !== 'string') return { data: { error: 'candidate_id is needed for who="candidate".' }, error: true };
        const r = await callApi(ctx, 'lookup', { candidate_id: input.candidate_id });
        candidate = r.ok ? liteCandidate(r.data.candidate as Json | undefined) : null;
        if (!candidate) return { data: { error: 'This candidate is not one you can open.' }, error: true };
      }
      const person = input.who === 'profile' ? profilePerson(run) : input.who === 'opened' ? openedPerson(run) : candidatePerson(candidate);
      if (!person) {
        return {
          data: { error: input.who === 'opened' ? 'Your working tab is not on a profile Gio has read; open the person\'s profile with open_page first.' : 'There is no profile on the page to add; look the person up or search for them first.' },
          error: true,
        };
      }
      const target = input.target === 'job'
        ? { kind: 'job', job_id: input.job_id, stage_id: typeof input.stage_id === 'string' ? input.stage_id : null }
        : { kind: 'pool' };
      if (target.kind === 'job' && typeof target.job_id !== 'string') return { data: { error: 'job_id is needed for target "job".' }, error: true };
      const r = await callApi(ctx, 'add', { person, target });
      if (!r.ok) return { data: r.data, error: true };
      run.usage = { ...run.usage, adds: run.usage.adds + 1 };
      if (gate.permission) run.permissions = spendPermission(run.permissions, gate.permission.id);
      const c = liteCandidate(r.data.candidate as Json | undefined);
      if (input.who === 'profile' && c) run.context = { ...run.context, in_gio: c };
      if (input.who === 'opened' && c) {
        const b = browserState(run);
        if (b) run.context = { ...run.context, browser: { ...b, in_gio: c } };
      }
      const assoc = (r.data.association ?? null) as { action?: string } | null;
      const isNew = target.kind === 'job' ? assoc?.action === 'added' : r.data.candidate_action === 'created';
      const who = c?.name ?? (typeof (person as Json).name === 'string' ? (person as Json).name as string : null);
      const added: StepAdded | undefined = isNew
        ? { count: 1, names: who ? [who] : [], label: target.kind === 'job' ? (names.jobs[target.job_id as string] ?? 'the job') : 'Talent pool', job_id: target.kind === 'job' ? (target.job_id as string) : null }
        : undefined;
      return { data: { candidate_action: r.data.candidate_action, association: r.data.association ?? null, candidate: c }, error: false, added };
    }
    case 'find_people': {
      let body: Json;
      if (input.mode === 'job') {
        if (typeof input.job_id !== 'string') return { data: { error: 'job_id is needed for mode "job".' }, error: true };
        body = { mode: 'job', job_id: input.job_id };
      } else if (input.mode === 'prompt') {
        body = { mode: 'prompt', prompt: input.prompt };
      } else {
        body = { mode: 'similar', ...(typeof input.candidate_id === 'string' ? { candidate_id: input.candidate_id } : { person: run.context.person ?? undefined }) };
      }
      const created = await callApi(ctx, 'find_create', body);
      if (!created.ok) return { data: created.data, error: true };
      const job = listJobFrom(created.data.job);
      if (job) names.jobs[job.id] = job.title;
      await linkProject(run, created.data.project_id, 'made');
      const ran = await callApi(ctx, 'find_run', { project_id: created.data.project_id }, 145_000);
      if (!ran.ok) return { data: { ...ran.data, url: created.data.url }, error: true };
      const rows = listRowsFrom(ran.data.rows);
      const counts = { gio: 0, pdl: 0, apollo: 0, total: 0, outside: 0, ...((ran.data.counts ?? {}) as Partial<ListData['counts']>) };
      const places = placesFrom(ran.data.places ?? created.data.places);
      const list: ListData = {
        project_id: String(created.data.project_id),
        name: String(created.data.name ?? 'Find search'),
        url: String(created.data.url ?? `/find/${created.data.project_id}`),
        counts,
        rows,
        title: null,
        picks: null,
        job,
        places,
      };
      return { data: { project_id: list.project_id, name: list.name, url: list.url, job, places, criteria: created.data.criteria, counts, rows }, error: false, list };
    }
    case 'continue_search': {
      const projectId = typeof input.project_id === 'string' ? input.project_id : null;
      if (!projectId) return { data: { error: 'project_id is needed.' }, error: true };
      const opened = await callApi(ctx, 'find_open', { project_id: projectId });
      if (!opened.ok) return { data: opened.data, error: true };
      const job = listJobFrom(opened.data.job);
      if (job) names.jobs[job.id] = job.title;
      await linkProject(run, projectId, 'continued');
      const ran = await callApi(ctx, 'find_run', { project_id: projectId }, 145_000);
      if (!ran.ok) return { data: { ...ran.data, url: opened.data.url }, error: true };
      const rows = listRowsFrom(ran.data.rows);
      const counts = { gio: 0, pdl: 0, apollo: 0, total: 0, outside: 0, ...((ran.data.counts ?? {}) as Partial<ListData['counts']>) };
      const places = placesFrom(ran.data.places ?? opened.data.places);
      const list: ListData = {
        project_id: projectId,
        name: String(opened.data.name ?? 'Find search'),
        url: String(opened.data.url ?? `/find/${projectId}`),
        counts,
        rows,
        title: null,
        picks: null,
        job,
        places,
      };
      return { data: { project_id: list.project_id, name: list.name, url: list.url, job, places, criteria: opened.data.criteria, counts, rows }, error: false, list };
    }
    case 'pick_people': {
      const projectId = typeof input.project_id === 'string' ? input.project_id : null;
      const step = projectId ? [...run.steps].reverse().find((s) => s.kind === 'list' && s.data?.project_id === projectId) : null;
      if (!step || !step.data) return { data: { error: 'No search with that project_id in this conversation; call find_people first.' }, error: true };
      const { title, picks: asked } = picksFrom(input, step.data.rows);
      // Someone who didn't make it on the criteria is never a pick (2026-12-22).
      const outOf = (k: string) => step.data!.rows.find((r) => r.key === k)?.out ?? null;
      const picks = asked.filter((p) => !outOf(p.key));
      const leftOut = asked.filter((p) => outOf(p.key)).map((p) => ({ key: p.key, why: outOf(p.key) }));
      setStep(run, step.id, { data: { ...step.data, title, picks } });
      return { data: { picked: picks.length, picks, ...(leftOut.length ? { not_picked: leftOut, rule: 'These didn\u2019t make it on the criteria; they stay under Didn\u2019t make it.' } : {}) }, error: false };
    }
    case 'list_people': {
      const jobId = typeof input.job_id === 'string' ? input.job_id : null;
      const known = jobId ? ((Array.isArray(run.context.jobs) ? run.context.jobs : []) as Array<{ id: string; title: string; job_code?: string | null }>).find((j) => j.id === jobId) : null;
      const job = jobId && (known || names.jobs[jobId]) ? { id: jobId, title: known?.title ?? names.jobs[jobId], job_code: known?.job_code ?? null } : null;
      const browser = (run.context.browser ?? null) as { url?: string | null; kind?: string | null } | null;
      const pageUrl = browser && (browser.kind === 'search' || browser.kind === 'recruiter') && typeof browser.url === 'string' ? browser.url : null;
      if (!approvedCriteria(run.context, criteriaKey(job?.id ?? null))) return { data: { error: 'First call propose_criteria for this search (job_id, or none for the talent pool), so everyone on the card is checked against what the recruiter approved; then list_people again.' }, error: true };
      const read = pageListFrom(input, `page_${newId().slice(0, 8)}`, pageUrl, job);
      if (!read.rows.length) return { data: { error: 'No one with a LinkedIn profile address to list. Read the search page first and pass each person\'s profile address.' }, error: true };
      const list = await checkList(await withInGio(ctx, read), await criteriaForSearch(ctx, run, job?.id ?? null));
      const inGio = list.rows.filter((r) => r.lane === 'gio').map((r) => `${r.key} ${r.name}${r.in_job === true ? ' (already in the job)' : ''}`);
      const out = list.rows.filter((r) => r.out).map((r) => `${r.key} ${r.name}: ${r.out}`);
      return { data: { listed: list.rows.length, project_id: list.project_id, ...(inGio.length ? { already_in_gio: inGio, note: 'Tell the recruiter who is already in Gio.' } : {}), ...(out.length ? { didnt_make_it: out, rule: 'Shown under Didn\u2019t make it on the card; never pick or save them unless the recruiter asks.' } : {}) }, error: false, list };
    }
    case 'linkedin_search': {
      const known = await knownLinkedinIds(run.tenant_id, linkedinLookups(input));
      const search = linkedinSearchUrl(input, known);
      if (search.used.length) await touchLinkedinIds(run.tenant_id, search.used);
      return { data: linkedinSearchResult(search) as Json, error: false };
    }
    case 'remember_linkedin_id': {
      const kind = typeof input.kind === 'string' && ['geo', 'company', 'industry', 'school'].includes(input.kind) ? (input.kind as LinkedinIdKind) : null;
      const id = typeof input.linkedin_id === 'string' ? input.linkedin_id.trim() : '';
      const nameIn = typeof input.name === 'string' ? cutText(input.name.replace(/\s+/g, ' ').trim(), 160) : '';
      if (!kind || !nameIn || !/^\d{1,20}$/.test(id)) return { data: { error: 'Give the kind, the name and LinkedIn\'s number (digits only).' }, error: true };
      const seenUrls = [browserState(run)?.url ?? null, ...((Array.isArray(run.context.li_urls) ? run.context.li_urls : []) as string[])];
      if (!seenUrls.some((u) => linkedinIdsInUrl(u, kind).includes(id))) {
        return { data: { error: 'That number is not in the address of a search page you read. Set the filter, Show results, read the page, then take the number from its address.' }, error: true };
      }
      const label = typeof input.label === 'string' ? cutText(input.label.replace(/\s+/g, ' ').trim(), 160) : '';
      const rows = [nameIn, label]
        .filter((n, i, all) => n && linkedinNameKey(n) && all.findIndex((m) => linkedinNameKey(m) === linkedinNameKey(n)) === i)
        .map((n) => ({ tenant_id: run.tenant_id, kind, name: n, name_key: linkedinNameKey(n), linkedin_id: id, learned_by: run.user_id, learned_at: nowIso() }));
      const { error } = await admin.from('helper_linkedin_ids').upsert(rows, { onConflict: 'tenant_id,kind,name_key' });
      if (error) {
        console.error('[helper-agent] linkedin id save failed:', error.message);
        return { data: { remembered: false, note: 'Could not keep it for the workspace this time; the search on the page is set anyway.' }, error: false };
      }
      return { data: { remembered: true }, error: false };
    }
    case 'link_search': {
      const projectId = typeof input.project_id === 'string' ? input.project_id : null;
      const step = projectId ? [...run.steps].reverse().find((s) => s.kind === 'list' && s.data?.project_id === projectId) : null;
      if (!step || !step.data) return { data: { error: 'No search with that project_id in this conversation.' }, error: true };
      if (step.data.source === 'page') {
        // People read off a page are no Find search: the card keeps the job for its Save button.
        const jobId = typeof input.job_id === 'string' ? input.job_id : '';
        setStep(run, step.id, { data: { ...step.data, job: { id: jobId, title: names.jobs[jobId] ?? 'the job', job_code: null } } });
        return { data: { linked: true }, error: false };
      }
      const r = await callApi(ctx, 'find_link', { project_id: projectId, job_id: input.job_id });
      if (!r.ok) return { data: r.data, error: true };
      await linkProject(run, projectId, 'filed');
      const job = listJobFrom(r.data.job);
      if (job) names.jobs[job.id] = job.title;
      setStep(run, step.id, { data: { ...step.data, job } });
      return { data: { linked: true, job }, error: false };
    }
    case 'find_contact_details': {
      const r = await callApi(ctx, 'contact_details', { candidate_id: input.candidate_id, phone: input.phone === true }, 90_000);
      if (!r.ok) return { data: r.data, error: true };
      run.usage = { ...run.usage, lookups: run.usage.lookups + 1 };
      if (gate.permission) run.permissions = spendPermission(run.permissions, gate.permission.id);
      const inner = (r.data.result ?? {}) as Json;
      const status = typeof r.data.status === 'number' ? r.data.status : 200;
      const found = inner.found === true || (Array.isArray(inner.results) && (inner.results as Json[]).some((x) => x.found === true));
      const code = typeof inner.error_code === 'string' ? inner.error_code : null;
      const data: Json = { found };
      if (!found) data.error = lookupErrorWords(code, status);
      const c = liteCandidate(r.data.candidate as Json | undefined);
      if (c) data.candidate = { email: c.email, phone: c.phone, title: c.title, company: c.company };
      return { data, error: false };
    }
    case 'move_candidates': {
      const ids = idList(input.candidate_ids);
      if (typeof input.job_id !== 'string' || typeof input.stage_id !== 'string' || !ids.length) return { data: { error: 'job_id, stage_id and candidate_ids are needed.' }, error: true };
      const r = await callApi(ctx, 'pipe_move', { job_id: input.job_id, stage_id: input.stage_id, candidate_ids: ids });
      if (!r.ok) return { data: r.data, error: true };
      const rows = (Array.isArray(r.data.results) ? r.data.results : []) as Json[];
      const moved = rows.filter((x) => !x.error && !x.unchanged && typeof x.from_stage_id === 'string');
      const already = rows.filter((x) => x.unchanged === true);
      const held = rows.filter((x) => x.code === 'GHA04');
      const failed = rows.filter((x) => x.error && x.code !== 'GHA04');
      const stageName = String(moved[0]?.to_stage_name ?? already[0]?.to_stage_name ?? 'the stage');
      if (moved.length) {
        // Only the first five moves of a conversation are free; past them a "move" OK pays for each.
        const paid = Math.max(0, moved.length - Math.max(0, FREE_MOVES - run.usage.moves));
        run.usage = { ...run.usage, moves: run.usage.moves + moved.length };
        if (gate.permission && paid) run.permissions = spendPermission(run.permissions, gate.permission.id, paid);
      }
      const items: MoveUndoItem[] = moved.map((x) => ({
        candidate_id: String(x.candidate_id), name: String(x.candidate_name ?? 'Unnamed candidate'),
        moved_to: String(x.to_stage_id), back_to: String(x.from_stage_id), entered_at: typeof x.from_entered_at === 'string' ? x.from_entered_at : null,
      }));
      const automations = [...new Set(moved.flatMap((x) => (Array.isArray(x.stage_automations) ? x.stage_automations : []).filter((a): a is string => typeof a === 'string')))];
      const data: Json = {
        summary: moveSummary(moved.length, stageName, held.length, failed.length, already.length),
        moved: moved.map((x) => ({ name: x.candidate_name, from: x.from_stage_name, to: x.to_stage_name })),
        already: already.map((x) => x.candidate_name),
        needs_scorecard: held.map((x) => ({ candidate_id: x.candidate_id, why: x.error })),
        failed: failed.map((x) => ({ candidate_id: x.candidate_id, why: x.error })),
        ...(automations.length ? { stage_automations: automations, note: `Moving into ${stageName} starts its automations: ${automations.join(', ')}.` } : {}),
        undo_note: 'The recruiter has Undo on this step in the panel; never move them back yourself unless asked.',
      };
      return { data, error: !moved.length && !already.length, ...(items.length ? { undo: { kind: 'move', job_id: input.job_id, items } } : {}) };
    }
    case 'restore_candidate': {
      if (typeof input.job_id !== 'string' || typeof input.candidate_id !== 'string') return { data: { error: 'job_id and candidate_id are needed.' }, error: true };
      const r = await callApi(ctx, 'pipe_restore', { job_id: input.job_id, candidate_ids: [input.candidate_id] });
      if (!r.ok) return { data: r.data, error: true };
      const row = ((Array.isArray(r.data.results) ? r.data.results : [])[0] ?? {}) as Json;
      if (row.error) return { data: { error: row.error }, error: true };
      const who = String(row.candidate_name ?? 'them');
      const summary = `Restored ${who} to ${row.stage_name ?? 'their stage'}${row.email_cancelled ? ' \u00b7 rejection email cancelled' : ''}`;
      return { data: { summary, restored: who, stage: row.stage_name ?? null, email_cancelled: row.email_cancelled === true }, error: false };
    }
    case 'add_comment': {
      const text = typeof input.text === 'string' ? input.text.trim() : '';
      if (typeof input.candidate_id !== 'string' || !text) return { data: { error: 'candidate_id and text are needed.' }, error: true };
      let team: Teammate[] = [];
      const wants = Array.isArray(input.mention) && input.mention.length > 0;
      if (wants) {
        // The same people the comment box's "@" menu offers for this candidate.
        const { data: people } = await ctx.user.rpc('comment_people', { _candidate_id: input.candidate_id });
        team = ((people ?? []) as Array<{ user_id?: string; name?: string }>).filter((p) => p.user_id && p.name).map((p) => ({ id: p.user_id!, name: p.name! }));
      }
      const { content, tagged, unmatched } = commentWithMentions(cutText(text, 4000), input.mention, team);
      const jobId = typeof input.job_id === 'string' && input.job_id ? input.job_id : null;
      const r = await callApi(ctx, 'pipe_comment', { candidate_id: input.candidate_id, job_id: jobId, content, private: input.private === true });
      if (!r.ok || typeof r.data.comment_id !== 'string') return { data: { error: typeof r.data.error === 'string' ? r.data.error : 'Couldn\u2019t post the comment.' }, error: true };
      const summary = tagged.length ? `Commented, tagging ${tagged.map((t) => t.name).join(', ')}` : input.private === true ? 'Commented (private)' : 'Commented';
      const data: Json = { summary, posted: true, tagged: tagged.map((t) => t.name), ...(unmatched.length ? { not_tagged: unmatched, why: 'No single teammate on this candidate has that name; the comment went without tagging them.' } : {}) };
      if (input.private === true && tagged.length) data.note = 'A comment that tags someone can\u2019t be private, so it went to the team.';
      return { data, error: false, undo: { kind: 'comment', ids: [r.data.comment_id] } };
    }
    case 'add_tag': {
      const ids = idList(input.candidate_ids);
      const tag = typeof input.tag === 'string' ? input.tag.trim() : '';
      if (!tag || !ids.length) return { data: { error: 'tag and candidate_ids are needed.' }, error: true };
      const r = await callApi(ctx, 'pipe_tag', { tag, candidate_ids: ids });
      if (!r.ok || typeof r.data.tag_id !== 'string') return { data: { error: typeof r.data.error === 'string' ? r.data.error : 'Couldn\u2019t tag them.' }, error: true };
      const added = (Array.isArray(r.data.added) ? r.data.added : []).filter((x): x is string => typeof x === 'string');
      const already = Array.isArray(r.data.already) ? r.data.already.length : 0;
      const name = String(r.data.tag);
      const bits = [added.length === 1 ? `Tagged 1 person ${name}` : `Tagged ${added.length} people ${name}`];
      if (already) bits.push(`${already} already had it`);
      return {
        data: { summary: bits.join(' \u00b7 '), tag: name, tag_made: r.data.made === true, tagged: added.length, already },
        error: false,
        ...(added.length ? { undo: { kind: 'tag', tag_id: r.data.tag_id, tag: name, candidate_ids: added } } : {}),
      };
    }
    default:
      return { data: { error: `Unknown tool ${name}.` }, error: true };
  }
}

// ---------- the model ----------

function anthropic(): Anthropic {
  if (!ANTHROPIC_API_KEY) throw new Refusal('Gio Helper is not set up yet.', 500, 'NOT_CONFIGURED');
  return new Anthropic({ apiKey: ANTHROPIC_API_KEY, timeout: MODEL_TIMEOUT_MS, maxRetries: 1 });
}

function withCacheMark(messages: unknown[]): unknown[] {
  // The transcript is replayed whole each turn: a breakpoint on its last block
  // lets the next turn read it from the cache (tools and system carry their own).
  if (!messages.length) return messages;
  const last = messages[messages.length - 1] as { role: string; content: unknown };
  if (!Array.isArray(last.content) || !last.content.length) return messages;
  const content = [...last.content];
  const tail = content[content.length - 1] as Json;
  content[content.length - 1] = { ...tail, cache_control: { type: 'ephemeral' } };
  return [...messages.slice(0, -1), { ...last, content }];
}

async function askModel(client: Anthropic, system: string, messages: unknown[]) {
  const tools = AGENT_TOOLS.map((t, i) => (i === AGENT_TOOLS.length - 1 ? { ...t, cache_control: { type: 'ephemeral' } } : t));
  // deno-lint-ignore no-explicit-any
  const params: any = {
    model: AGENT_MODEL,
    max_tokens: AGENT_MAX_OUTPUT,
    betas: ['server-side-fallback-2026-07-01', 'thinking-binding-controls-2026-08-01'],
    fallbacks: 'default',
    // Reasoning made under other instructions or tools (an earlier message, an older version of
    // Gio) is dropped instead of refusing the whole conversation.
    thinking: { type: 'adaptive', block_binding: { prefix_mismatch_behavior: 'drop_block' } },
    output_config: { effort: AGENT_EFFORT },
    // Page text can carry half an emoji; the API refuses the whole request over one.
    system: [{ type: 'text', text: wellFormed(system), cache_control: { type: 'ephemeral' } }],
    tools,
    messages: withCacheMark(wellFormed(messages)),
  };
  return await client.beta.messages.create(params);
}

/**
 * Gio's instructions for this message, written once and kept on the run until the recruiter
 * writes again. The API ties each piece of Gio's reasoning to the exact instructions and tools
 * it was made under; rebuilding them every stretch (a job changed, a Gio Fit came in) made it
 * drop that reasoning between tool steps, or refuse the conversation outright (2026-12-18).
 */
async function systemFor(ctx: Ctx, run: RunRecord): Promise<string> {
  const turn = currentTurn(run);
  const kept = run.context.system as { turn?: number; text?: string } | null | undefined;
  if (kept && kept.turn === turn && typeof kept.text === 'string' && kept.text) return kept.text;
  const text = agentSystemPrompt(await buildContext(ctx, run));
  run.context = { ...run.context, system: { turn, text } as unknown as Json };
  return text;
}

async function buildContext(ctx: Ctx, run: RunRecord): Promise<AgentContext> {
  const person = (run.context.person as LinkedinPerson | null | undefined) ?? null;
  const inGio = (run.context.in_gio as CandidateLite | null | undefined) ?? null;
  const jobsLite = (Array.isArray(run.context.jobs) ? run.context.jobs : []) as Array<{ id: string; title: string }>;
  const [jobs, list, profile] = await Promise.all([
    openJobs(ctx),
    inGio ? dossiers(ctx, inGio.id) : Promise.resolve([] as AskDossier[]),
    admin.from('profiles').select('full_name').eq('id', ctx.caller.userId).maybeSingle(),
  ]);
  if (!jobsLite.length) run.context = { ...run.context, jobs: jobs.map((j) => ({ id: j.id, title: j.title })) };
  return {
    goal: run.goal,
    person: person as unknown as AgentContext['person'],
    linkedin_url: (run.context.linkedin_url as string | null) ?? null,
    inGio: inGio ? { id: inGio.id, name: inGio.name, email: inGio.email, url: inGio.url, jobs: inGio.jobs } : null,
    dossiers: list,
    jobs,
    today: dayOf(new Date()),
    userName: ((profile.data ?? {}) as { full_name?: string | null }).full_name ?? null,
    noteLimit: noteLimitFrom(run.context.note_limit),
  };
}

function setReply(run: RunRecord, text: string) {
  const n = currentTurn(run);
  run.turns = run.turns.map((t) => (t.n === n ? { ...t, reply: text } : t));
  run.report = text;
}

// ---------- browser steps and outreach (phase 2) ----------

/** The counts the caps read, once per stretch; a missing function reads as 0 (the migration not applied yet). */
interface Counts {
  opensLastHour: number;
  opensToday: number;
  connectsToday: number;
  messagesToday: number;
}

async function countOf(fn: string, args: Json): Promise<number> {
  const { data, error } = await admin.rpc(fn, args);
  if (error) {
    console.error(`[helper-agent] ${fn} failed:`, error.message);
    return 0;
  }
  return typeof data === 'number' ? data : 0;
}

/** Profiles the person's conversations opened in the last 24 hours (OPENS_PER_DAY, 2026-12-19): conversations touched since, whole. */
async function opensToday(userId: string): Promise<number> {
  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  const { data, error } = await admin.from('helper_runs').select('usage').eq('user_id', userId).gte('updated_at', since).limit(500);
  if (error) {
    console.error('[helper-agent] daily opens read failed:', error.message);
    return 0;
  }
  return (data ?? []).reduce((sum, r) => {
    const n = Number((r as { usage?: { opens?: unknown } }).usage?.opens ?? 0);
    return sum + (Number.isFinite(n) ? n : 0);
  }, 0);
}

async function readCounts(ctx: Ctx): Promise<Counts> {
  const [opensLastHour, today, connectsToday, messagesToday] = await Promise.all([
    countOf('helper_opens_last_hour', { _user: ctx.caller.userId }),
    opensToday(ctx.caller.userId),
    countOf('helper_outreach_today', { _user: ctx.caller.userId, _action: 'connect' }),
    countOf('helper_outreach_today', { _user: ctx.caller.userId, _action: 'message' }),
  ]);
  return { opensLastHour, opensToday: Math.max(today, opensLastHour), connectsToday, messagesToday };
}

const sendActionOf = (name: string): SendAction => (name === 'send_message' ? 'message' : 'connect');

/** The person a send goes to: the profile open in Gio's working tab. */
function sendTarget(run: RunRecord): { person_name: string | null; linkedin_url: string | null; candidate_id: string | null } | null {
  const b = browserState(run);
  if (!b || b.kind !== 'profile') return null;
  const url = normalizeLinkedinUrl(b.person?.linkedin_url ?? b.url) ?? b.url;
  return { person_name: b.person?.name ?? null, linkedin_url: url, candidate_id: b.in_gio?.id ?? null };
}

/** A send step waits for the recruiter's word (the card), or goes straight to the browser with a batch permission. */
function stageSend(run: RunRecord, call: BrowserCall, held: HeldResult[], permission: Permission | null): void {
  const action = sendActionOf(call.name);
  const target = sendTarget(run)!;
  const text = sendTextFrom(action, call.input);
  if (permission) {
    run.permissions = spendPermission(run.permissions, permission.id);
    pushStep(run, { id: call.id, kind: 'send', label: sendStepLabel(action, target.person_name), detail: 'Sending', state: 'running' });
    run.pending = { kind: 'browser', calls: [{ id: call.id, name: call.name, input: { action, text, linkedin_url: target.linkedin_url } }], held };
    run.status = 'running';
    return;
  }
  pushStep(run, { id: call.id, kind: 'send', label: sendStepLabel(action, target.person_name), detail: 'Waiting for your word', state: 'waiting' });
  const version = noteVersionFrom(call.input.version);
  const max = action === 'connect' ? (noteLimitFrom(run.context.note_limit) ?? CONNECT_NOTE_MAX) : MESSAGE_MAX;
  const pending: PendingSend = { kind: 'send', id: call.id, action, person_name: target.person_name, linkedin_url: target.linkedin_url, candidate_id: target.candidate_id, text, max, version: version ? versionLabel(version, null) : null, held };
  run.pending = pending;
  run.status = 'waiting';
}

/** The recruiter pressed Send (with the text as they left it) or Skip on the card. */
function answerSend(run: RunRecord, pending: PendingSend, answer: { yes: boolean; text: string | null }): void {
  if (!answer.yes) {
    setStep(run, pending.id, { state: 'answered', detail: 'Skipped' });
    run.messages = [...run.messages, { role: 'user', content: [...pending.held, { type: 'tool_result', tool_use_id: pending.id, content: JSON.stringify({ result: 'skipped', rule: 'The recruiter skipped this person. Do not write to them again in this conversation.' }) }] }];
    run.pending = null;
    run.status = 'running';
    return;
  }
  const text = approvedText(pending.action, answer.text, pending.text);
  setStep(run, pending.id, { state: 'running', detail: 'Sending' });
  run.pending = {
    kind: 'browser',
    calls: [{ id: pending.id, name: pending.action === 'connect' ? 'send_connection' : 'send_message', input: { action: pending.action, text, linkedin_url: pending.linkedin_url, person_name: pending.person_name, candidate_id: pending.candidate_id } }],
    held: pending.held,
  };
  run.status = 'running';
}

/** What went out is kept: the outreach row (the daily caps count it) and, for a Gio candidate, an Activity line. */
async function recordOutreach(ctx: Ctx, run: RunRecord, call: BrowserCall, result: BrowserResult): Promise<void> {
  const action = sendActionOf(call.name);
  const sent = result.ok && (result.note ?? 'sent') === 'sent';
  const text = typeof call.input.text === 'string' ? call.input.text : '';
  const linkedinUrl = typeof call.input.linkedin_url === 'string' ? call.input.linkedin_url : null;
  const personName = typeof call.input.person_name === 'string' ? call.input.person_name : browserState(run)?.person?.name ?? null;
  const candidateId = typeof call.input.candidate_id === 'string' ? call.input.candidate_id : browserState(run)?.in_gio?.id ?? null;
  if (!sent) return;
  const sentList = (Array.isArray(run.context.sent) ? run.context.sent : []) as Json[];
  run.context = { ...run.context, sent: [...sentList, { action, linkedin_url: linkedinUrl, person_name: personName, at: nowIso() }].slice(-200) };
  run.usage = action === 'connect' ? { ...run.usage, connects: run.usage.connects + 1 } : { ...run.usage, messages: run.usage.messages + 1 };
  const { error } = await admin.from('helper_outreach').insert({
    tenant_id: run.tenant_id,
    user_id: run.user_id,
    run_id: run.id,
    candidate_id: candidateId,
    action,
    person_name: personName,
    linkedin_url: linkedinUrl,
    text: text || '(empty)',
    result: 'sent',
  });
  if (error) console.error('[helper-agent] outreach log failed:', error.message);
  if (candidateId) {
    const { error: actErr } = await admin.from('activities').insert({
      activity_type: 'linkedin_outreach',
      title: action === 'connect' ? 'LinkedIn connection request sent' : 'LinkedIn message sent',
      description: cutText(text, 1000),
      entity_type: 'candidate',
      entity_id: candidateId,
      user_id: run.user_id,
      organization_id: ctx.organizationId,
      tenant_id: run.tenant_id,
      metadata: { source: 'helper', action, linkedin_url: linkedinUrl, run_id: run.id, candidate_id: candidateId },
    });
    if (actErr) console.error('[helper-agent] outreach activity failed:', actErr.message);
  }
}

/** The extension ran the pending browser steps: the page goes into the transcript and the working tab's state. */
async function applyBrowserResults(ctx: Ctx, run: RunRecord, raw: unknown): Promise<void> {
  const pending = run.pending as { kind: 'browser'; calls: BrowserCall[]; held: HeldResult[] };
  const results = browserResultsFrom(raw);
  const blocks: HeldResult[] = [...pending.held];
  for (const call of pending.calls) {
    const result = resultFor(call, results);
    if (call.name === 'save_people') {
      const outcomes = result.ok ? saveOutcomesFrom(result.note) : [];
      const label = typeof call.input.label === 'string' ? call.input.label : 'the talent pool';
      const later = (Array.isArray(call.input.later) ? call.input.later : []).filter((k): k is string => typeof k === 'string');
      const limited = typeof call.input.limited === 'number' ? call.input.limited : 0;
      run.usage = {
        ...run.usage,
        opens: run.usage.opens + outcomes.filter((o) => o.browsed).length,
        adds: run.usage.adds + outcomes.filter((o) => o.status === 'saved').length,
      };
      const failed = !result.ok && !outcomes.length;
      const savedNow = outcomes.filter((o) => o.status === 'saved');
      const target = (call.input.target ?? null) as { kind?: string; job_id?: string } | null;
      const added = savedNow.length ? { count: savedNow.length, names: savedNow.map((o) => o.name).slice(0, 25), label: target?.kind === 'job' ? label : 'Talent pool', job_id: target?.kind === 'job' && typeof target.job_id === 'string' ? target.job_id : null } : undefined;
      setStep(run, call.id, { state: failed ? 'failed' : 'done', detail: failed ? (result.error ?? 'Did not go through') : saveSummary(outcomes, label), ...(added ? { added } : {}) });
      const leftOut = Array.isArray(call.input.left_out) ? call.input.left_out : [];
      const content = failed ? pageResultText(result, null) : JSON.stringify({ ...saveResultFor(outcomes, later, limited, label), ...(leftOut.length ? { not_saved_list_check: leftOut, not_saved_rule: 'They didn\u2019t make it on the list check and were not opened. The recruiter can tick them on the card and Save there.' } : {}) });
      blocks.push({ type: 'tool_result', tool_use_id: call.id, content, ...(failed ? { is_error: true } : {}) });
      continue;
    }
    if (call.name === 'collect_search') {
      const collected = result.ok ? collectedFrom(result.note) : { people: [], pages: 0, stopped: null };
      const url = typeof call.input.url === 'string' ? call.input.url : null;
      const jobId = typeof call.input.job_id === 'string' ? call.input.job_id : null;
      const known = jobId ? ((Array.isArray(run.context.jobs) ? run.context.jobs : []) as Array<{ id: string; title: string; job_code?: string | null }>).find((j) => j.id === jobId) : null;
      const job = jobId && (known || namesFor(run).jobs[jobId]) ? { id: jobId, title: known?.title ?? namesFor(run).jobs[jobId], job_code: known?.job_code ?? null } : null;
      const snippets = new Map(collected.people.map((p) => [p.linkedin_url, p.snippet]));
      const list = await checkList(
        await withInGio(ctx, pageListFrom({ title: call.input.title ?? 'People from LinkedIn', filters: call.input.filters ?? null, people: collected.people }, `page_${newId().slice(0, 8)}`, url, job)),
        await criteriaForSearch(ctx, run, job?.id ?? null),
        snippets,
      );
      const asked = typeof call.input.pages === 'number' ? call.input.pages : 1;
      if (url) {
        const kept = (Array.isArray(run.context.li_urls) ? run.context.li_urls : []).filter((u): u is string => typeof u === 'string' && u !== url);
        run.context = { ...run.context, li_urls: [url, ...kept].slice(0, 10) };
      }
      const failed = !result.ok && !collected.people.length;
      const checkpoint = result.code === 'CHECKPOINT';
      setStep(run, call.id, {
        state: failed ? 'failed' : 'done',
        detail: failed ? (checkpoint ? 'LinkedIn asked for a check' : (result.error ?? 'Did not go through')) : [collectSummary(list.rows.length, collected.pages), inGioSummary(list)].filter(Boolean).join(' \u00b7 '),
        ...(list.rows.length ? { kind: 'list', data: list } : {}),
      });
      const content = failed
        ? JSON.stringify({ error: result.error ?? 'The search did not load.', code: result.code ?? undefined })
        : JSON.stringify(collectResultFor(list, { ...collected, stopped: collected.stopped ?? (result.ok ? null : result.error) }, asked));
      blocks.push({ type: 'tool_result', tool_use_id: call.id, content, ...(failed ? { is_error: true } : {}) });
      continue;
    }
    if (isSendTool(call.name)) {
      const long = /^too_long:(\d+)$/.exec(result.note ?? '');
      if (long && noteLimitFrom(long[1])) run.context = { ...run.context, note_limit: Number(long[1]) };
      await recordOutreach(ctx, run, call, result);
      const detail = sendStepDetail(sendActionOf(call.name), result);
      setStep(run, call.id, { state: result.ok ? 'done' : 'failed', detail });
      const content = result.ok
        ? JSON.stringify({ result: result.note ?? 'sent', detail })
        : JSON.stringify({ error: result.error ?? 'The send did not go through.', code: result.code ?? undefined });
      blocks.push({ type: 'tool_result', tool_use_id: call.id, content, ...(result.ok ? {} : { is_error: true }) });
      continue;
    }
    let inGio: CandidateLite | null = null;
    if (result.ok && result.page) {
      const page = result.page;
      const before = browserState(run);
      const person = page.person ? shapePerson(page.person, (page.person as Json).linkedin_url as string | undefined ?? page.url) : null;
      const pageUrl = page.kind === 'profile' ? (normalizeLinkedinUrl(page.url) ?? page.url) : page.url;
      if (page.kind === 'profile') {
        if (before && before.kind === 'profile' && before.in_gio && (normalizeLinkedinUrl(before.url) ?? before.url) === pageUrl) inGio = before.in_gio;
        else {
          const r = await callApi(ctx, 'lookup', { linkedin_url: pageUrl, name: person?.name ?? null, email: person?.email ?? null, company: person?.current_company ?? null });
          if (r.ok && r.data.exists === true) inGio = liteCandidate(r.data.candidate as Json | undefined);
        }
        if (call.name === 'open_page') run.usage = { ...run.usage, opens: run.usage.opens + 1 };
      }
      const elements: Record<number, string> = {};
      for (const e of page.elements) elements[e.ref] = e.label;
      const state: BrowserState = {
        url: page.url,
        title: page.title,
        kind: page.kind,
        person: page.kind === 'profile' ? (person && person.name ? { ...person, linkedin_url: person.linkedin_url ?? pageUrl } : before && before.url === page.url ? before.person : null) : null,
        in_gio: page.kind === 'profile' ? inGio : null,
        elements,
      };
      run.context = { ...run.context, browser: state as unknown as Json };
      if (page.kind === 'search') {
        const kept = (Array.isArray(run.context.li_urls) ? run.context.li_urls : []).filter((u): u is string => typeof u === 'string' && u !== page.url);
        run.context = { ...run.context, li_urls: [page.url, ...kept].slice(0, 10) };
      }
    }
    setStep(run, call.id, { state: result.ok && !result.page?.checkpoint ? 'done' : 'failed', detail: browserStepDetail(result) });
    const content = pageResultText(result, inGio ? { id: inGio.id, name: inGio.name, jobs: inGio.jobs } : null);
    blocks.push({ type: 'tool_result', tool_use_id: call.id, content, ...(result.ok ? {} : { is_error: true }) });
  }
  run.messages = [...run.messages, { role: 'user', content: blocks }];
  run.pending = null;
  run.status = 'running';
}

/** One stretch of work on a run; the run is saved as it goes and released at the end. */
/**
 * The recruiter pressed Reject (with who, why and the email as they left the card) or Skip.
 * Only what the card offered goes through; the database checks everything again.
 */
async function answerReject(ctx: Ctx, run: RunRecord, pending: PendingReject, yes: boolean, raw: unknown): Promise<void> {
  const reply = (content: Json) => {
    run.messages = [...run.messages, { role: 'user', content: [...pending.held, { type: 'tool_result', tool_use_id: pending.id, content: JSON.stringify(content) }] }];
    run.pending = null;
    run.status = 'running';
  };
  if (!yes) {
    setStep(run, pending.id, { state: 'answered', detail: 'Skipped' });
    reply({ result: 'skipped', rule: 'The recruiter chose not to reject them. Do not offer to reject them again in this conversation unless they ask.' });
    return;
  }
  const a = rejectAnswerFrom(raw, pending);
  if (a.ok === false) {
    await saveRun(run, true);
    throw new Refusal(a.why, 400, 'BAD_ANSWER');
  }
  setStep(run, pending.id, { state: 'running', detail: 'Rejecting' });
  await saveRun(run);
  const r = await callApi(ctx, 'pipe_reject', { job_id: pending.job_id, candidate_ids: a.candidate_ids, reason_id: a.reason_id, template_id: a.template_id, email: a.email, note: a.note }, 120_000);
  const rows = (r.ok && Array.isArray(r.data.results) ? r.data.results : []) as Json[];
  const nameOf = (id: unknown) => pending.people.find((p) => p.candidate_id === id)?.name ?? 'Unnamed candidate';
  const done = rows.filter((x) => !x.error);
  const failed = r.ok ? rows.filter((x) => x.error) : a.candidate_ids.map((id) => ({ candidate_id: id, error: typeof r.data.error === 'string' ? r.data.error : 'Gio ATS didn\u2019t answer.' }) as Json);
  const leftOut = pending.people.filter((p) => !a.candidate_ids.includes(p.candidate_id)).map((p) => p.name);
  const reason = pending.reasons.find((x) => x.id === a.reason_id)?.name ?? null;
  const undo: StepUndo | undefined = done.length ? { kind: 'reject', job_id: pending.job_id, items: done.map((x) => ({ candidate_id: String(x.candidate_id), name: nameOf(x.candidate_id) })) } : undefined;
  setStep(run, pending.id, { state: done.length ? 'done' : 'failed', detail: rejectSummary(done.length, failed.length, a.email), ...(undo ? { undo } : {}) });
  const cancelled = typeof r.data.interviews_cancelled === 'number' ? r.data.interviews_cancelled : 0;
  const toCancel = typeof r.data.interviews_to_cancel === 'number' ? r.data.interviews_to_cancel : 0;
  reply({
    rejected: done.map((x) => nameOf(x.candidate_id)),
    reason,
    email: a.email === 'none' ? 'no rejection email' : `rejection email goes out ${emailWhen(a.email)} from ${pending.sender ?? 'the job\u2019s sender'}`,
    ...(failed.length ? { failed: failed.map((x) => ({ name: nameOf(x.candidate_id), why: x.error })) } : {}),
    ...(leftOut.length ? { left_out_by_recruiter: leftOut, rule: 'The recruiter took these off the card: leave them as they are.' } : {}),
    ...(toCancel ? { interviews_cancelled: cancelled, interviews_not_cancelled: toCancel - cancelled } : {}),
    undo_note: 'The recruiter has Undo on this step in the panel. Restore someone yourself only when asked.',
  });
}

async function agentStep(ctx: Ctx, run: RunRecord, answer: { yes: boolean; text: string | null; choice?: number | null } | null, browserResults: unknown = null, rejectRaw: unknown = null, criteriaRaw: unknown = null) {
  if (run.pending && run.pending.kind === 'ask') {
    if (!answer) {
      await saveRun(run, true);
      return { run: viewOf(run), continue: false };
    }
    const at = nowIso();
    const { content, permission } = answerResult(run.pending, answer, `perm_${newId().slice(0, 8)}`, at);
    if (permission) run.permissions = [...run.permissions, permission];
    setStep(run, run.pending.id, { state: 'answered', detail: answerLine(run.pending, answer) });
    run.messages = [...run.messages, { role: 'user', content: [...run.pending.held, { type: 'tool_result', tool_use_id: run.pending.id, content }] }];
    run.pending = null;
    run.status = 'running';
    await saveRun(run);
  } else if (run.pending && run.pending.kind === 'send') {
    if (!answer) {
      await saveRun(run, true);
      return { run: viewOf(run), continue: false };
    }
    answerSend(run, run.pending, answer);
    if (run.pending) {
      // Send pressed: the extension does the sending next.
      await saveRun(run, true);
      return { run: viewOf(run), continue: false };
    }
    await saveRun(run);
  } else if (run.pending && run.pending.kind === 'reject') {
    if (!answer) {
      await saveRun(run, true);
      return { run: viewOf(run), continue: false };
    }
    await answerReject(ctx, run, run.pending, answer.yes, rejectRaw);
    await saveRun(run);
  } else if (run.pending && run.pending.kind === 'criteria') {
    if (!answer) {
      await saveRun(run, true);
      return { run: viewOf(run), continue: false };
    }
    await answerCriteria(ctx, run, run.pending, answer.yes, criteriaRaw);
    await saveRun(run);
  } else if (run.pending && run.pending.kind === 'browser') {
    if (!browserResults) {
      // The panel asked again without results (a reopen): the steps are still its to run.
      await saveRun(run, true);
      return { run: viewOf(run), continue: false };
    }
    await applyBrowserResults(ctx, run, browserResults);
    await saveRun(run);
  }

  const names = namesFor(run);
  const counts = await readCounts(ctx);
  const client = anthropic();
  const system = await systemFor(ctx, run);
  const started = Date.now();
  let rounds = 0;

  while (run.status === 'running') {
    if (rounds >= ROUNDS_PER_STEP || Date.now() - started > STEP_BUDGET_MS) break;
    const { data: fresh } = await admin.from('helper_runs').select('status').eq('id', run.id).maybeSingle();
    if ((fresh as { status?: string } | null)?.status === 'stopped') {
      markStopped(run);
      break;
    }
    if (overCap(run.usage)) {
      run.status = 'failed';
      run.error = 'This conversation reached its limit. Start a new one to go on.';
      break;
    }
    rounds += 1;

    // deno-lint-ignore no-explicit-any
    let response: any;
    // A Stop mid-step can leave a call to a tool with no answer: mend it before the AI reads it.
    run.messages = repairTranscript(run.messages);
    try {
      response = await askModel(client, system, run.messages);
    } catch (err) {
      console.error('[helper-agent] model call failed:', err instanceof Error ? err.message : err);
      run.status = 'failed';
      run.error = 'Gio could not think this through right now. Try again in a moment.';
      break;
    }
    run.usage = addUsage(run.usage, response.usage, typeof response.model === 'string' ? response.model : null);
    run.messages = [...run.messages, { role: 'assistant', content: response.content }];

    if (response.stop_reason === 'refusal') {
      run.status = 'failed';
      run.error = 'Gio could not help with this.';
      break;
    }
    if (response.stop_reason === 'max_tokens') {
      run.status = 'failed';
      run.error = 'Gio\'s answer was cut off. Ask for less at once.';
      break;
    }
    const uses = toolUses(response.content);
    if (!uses.length) {
      if (response.stop_reason === 'pause_turn') {
        await saveRun(run);
        continue;
      }
      setReply(run, reportFrom(response.content) || 'Done.');
      run.status = 'done';
      break;
    }

    const results: HeldResult[] = [];
    let ask: { id: string; input: Json } | null = null;
    let send: BrowserCall | null = null;
    let reject: { id: string; input: Json; card: Omit<PendingReject, 'kind' | 'id' | 'held'> } | null = null;
    let crit: Omit<PendingCriteria, 'kind' | 'held'> | null = null;
    const browserCalls: BrowserCall[] = [];
    for (const u of uses) {
      if (u.name === 'propose_criteria') {
        // The criteria a search is checked against (2026-12-22): a card the recruiter approves, once per job.
        const r = await proposeCriteria(ctx, run, u.id, u.input, names, !!crit);
        if (r.card) crit = r.card;
        else results.push({ type: 'tool_result', tool_use_id: u.id, content: JSON.stringify(r.result), ...(r.error ? { is_error: true } : {}) });
        continue;
      }
      if (u.name === 'reject_candidates') {
        // A rejection is a card the recruiter answers (2026-12-21): one per round, never straight through.
        const refuse = (why: string) => results.push({ type: 'tool_result', tool_use_id: u.id, content: JSON.stringify({ error: why }), is_error: true });
        const ids = idList(u.input.candidate_ids);
        if (reject) refuse('One rejection card at a time; call this again once the first is answered.');
        else if (typeof u.input.job_id !== 'string' || !ids.length) refuse('job_id and candidate_ids are needed.');
        else {
          const r = await callApi(ctx, 'pipe_reject_preview', { job_id: u.input.job_id, candidate_ids: ids });
          if (!r.ok || !r.data.preview) refuse(typeof r.data.error === 'string' ? r.data.error : 'Gio ATS didn\u2019t answer. Try again in a moment.');
          else {
            const c = rejectCardFrom(r.data.preview, u.input);
            if (c.ok === false) refuse(c.why);
            else reject = { id: u.id, input: u.input, card: c.card };
          }
        }
        continue;
      }
      if (u.name === 'ask_user') {
        ask = ask ?? { id: u.id, input: u.input };
        if (ask.id !== u.id) results.push({ type: 'tool_result', tool_use_id: u.id, content: JSON.stringify({ error: 'One question at a time; ask this after the first is answered.' }), is_error: true });
        continue;
      }
      if (isSendTool(u.name)) {
        // A send waits for the recruiter (or a batch permission); one per round, and only to the profile open in the working tab.
        const action = sendActionOf(u.name);
        const target = sendTarget(run);
        const cap = capFor(u.name, run.usage, counts);
        const refuse = (why: string) => results.push({ type: 'tool_result', tool_use_id: u.id, content: JSON.stringify({ error: why }), is_error: true });
        if (send) refuse('One send at a time; call this again once the first is answered.');
        else if (cap) refuse(cap);
        else if (!target) refuse('Your working tab is not on a profile Gio has read. Open the person\'s profile with open_page first.');
        else if (alreadySent(run.context.sent, target.linkedin_url, action)) refuse('You already wrote to this person this way in this conversation. Never twice.');
        else if (!sendTextFrom(action, u.input)) refuse(action === 'connect' ? 'The note is empty.' : 'The message is empty.');
        else {
          // Gio's draft is checked against the outreach guide before the recruiter sees it.
          const raw = action === 'connect' ? u.input.note : u.input.text;
          const fix = noteProblems(typeof raw === 'string' ? raw : '', { action, limit: noteLimitFrom(run.context.note_limit), language: typeof u.input.language === 'string' ? u.input.language : null });
          if (fix.length) results.push({ type: 'tool_result', tool_use_id: u.id, content: JSON.stringify({ error: 'Not shown to the recruiter: rewrite it by OUTREACH NOTES and call again.', fix }), is_error: true });
          else send = { id: u.id, name: u.name, input: u.input };
        }
        continue;
      }
      if (u.name === 'save_people') {
        // A full save is one browser step the extension runs person by person (2026-12-18).
        const refuse = (why: string) => results.push({ type: 'tool_result', tool_use_id: u.id, content: JSON.stringify({ error: why }), is_error: true });
        const projectId = typeof u.input.project_id === 'string' ? u.input.project_id : null;
        const listStep = projectId ? [...run.steps].reverse().find((st) => st.kind === 'list' && st.data?.project_id === projectId) : null;
        const wanted = listStep?.data ? saveRowsFrom(listStep.data, u.input.keys) : [];
        // Who didn't make it on the list check isn't opened (2026-12-22); the card's own Save can still take them.
        const outOf = (k: string) => listStep?.data?.rows.find((r) => r.key === k)?.out ?? null;
        const all = wanted.filter((r) => !outOf(r.key));
        const leftOut = wanted.filter((r) => outOf(r.key)).map((r) => ({ name: r.name, why: outOf(r.key) }));
        if (!listStep?.data) refuse('No list card with that project_id in this conversation.');
        else if (browserCalls.length) refuse('Not run: a save goes on its own. Call it again once the other steps are answered.');
        else if (!all.length && leftOut.length) refuse(`Not saved: everyone asked for didn\u2019t make it on the criteria (${leftOut.map((x) => `${x.name}: ${x.why}`).join('; ')}). The recruiter can tick them on the card and Save there.`);
        else if (!all.length) refuse('None of those rows can be saved: pass the keys of rows with a LinkedIn profile address or a Gio candidate.');
        else {
          const gate = saveGate(all.length, run.usage, run.permissions, u.input.permission_id);
          if (gate.ok === false) {
            results.push({ type: 'tool_result', tool_use_id: u.id, content: JSON.stringify({ refused: 'permission_needed', permission: gate.permission, count: gate.count, how: gate.why }) });
          } else {
            const { rows, held } = fitToOpens(all, opensLeft(run.usage, counts));
            if (!rows.length) refuse(capFor('open_page', run.usage, counts) ?? 'No profile opens are left for now.');
            else {
              const jobId = typeof u.input.job_id === 'string' && u.input.job_id ? u.input.job_id : null;
              const target = jobId ? { kind: 'job', job_id: jobId, stage_id: typeof u.input.stage_id === 'string' && u.input.stage_id ? u.input.stage_id : null } : { kind: 'pool' };
              const label = jobId ? (names.jobs[jobId] ?? 'the job') : 'the talent pool';
              if (gate.permission) run.permissions = spendPermission(run.permissions, gate.permission.id, Math.max(0, Math.min(rows.length, SAVE_PER_CALL) - Math.max(0, FREE_ADDS - run.usage.adds)));
              const batch = rows.slice(0, SAVE_PER_CALL);
              const later = rows.slice(SAVE_PER_CALL).map((r) => r.key);
              browserCalls.push({ id: u.id, name: 'save_people', input: { rows: batch, target, label, later, limited: held.length, ...(leftOut.length ? { left_out: leftOut } : {}) } as unknown as Json });
              const opened = batch.filter(needsBrowse).length;
              counts.opensLastHour += opened;
              counts.opensToday += opened;
            }
          }
        }
        continue;
      }
      if (u.name === 'collect_search' && !approvedCriteria(run.context, criteriaKey(typeof u.input.job_id === 'string' && u.input.job_id ? u.input.job_id : null))) {
        results.push({ type: 'tool_result', tool_use_id: u.id, content: JSON.stringify({ error: 'First call propose_criteria for this search (job_id, or none for the talent pool): everyone collected is checked against what the recruiter approved, and the search should be built from it. Then collect_search again.' }), is_error: true });
        continue;
      }
      if (u.name === 'collect_search') {
        // A whole search in one step, read in Gio's background tab (1.3.5, 2026-12-19).
        const url = collectSearchUrl(u.input.url);
        if (!url) results.push({ type: 'tool_result', tool_use_id: u.id, content: JSON.stringify({ error: 'collect_search reads LinkedIn people searches (https://www.linkedin.com/search/results/people/...). Build one with linkedin_search. For LinkedIn Recruiter, read the page and use list_people.' }), is_error: true });
        else if (browserCalls.length) results.push({ type: 'tool_result', tool_use_id: u.id, content: JSON.stringify({ error: 'Not run: a collect goes on its own. Call it again once the other steps are answered.' }), is_error: true });
        else {
          const str = (v: unknown, n: number) => (typeof v === 'string' && v.trim() ? cutText(v.replace(/\s+/g, ' ').trim(), n) : null);
          browserCalls.push({ id: u.id, name: 'collect_search', input: { url, pages: collectPagesFrom(u.input.pages), title: str(u.input.title, 120), filters: str(u.input.filters, 160), job_id: str(u.input.job_id, 80) } as unknown as Json });
        }
        continue;
      }
      if (isBrowserTool(u.name)) {
        const cap = u.name === 'open_page' ? capFor('open_page', run.usage, counts) : null;
        const url = u.name === 'open_page' ? openableUrl(u.input.url) : null;
        if (cap) results.push({ type: 'tool_result', tool_use_id: u.id, content: JSON.stringify({ error: cap }), is_error: true });
        else if (u.name === 'open_page' && !url) results.push({ type: 'tool_result', tool_use_id: u.id, content: JSON.stringify({ error: 'Gio opens only https addresses on linkedin.com (Recruiter included) and app.gogio.io.' }), is_error: true });
        else if ((u.name === 'click' || u.name === 'type_text') && browserCalls.length) {
          // [ref]s belong to the page as last read; after another step in this round they may name something else.
          results.push({ type: 'tool_result', tool_use_id: u.id, content: JSON.stringify({ error: 'Not run: the [ref] numbers belong to the page as you last read it, and an earlier step in this round changes the page. Read that step\'s result, then click with the new numbers.' }), is_error: true });
        } else {
          const expect = u.name === 'click' || u.name === 'type_text' ? refLabel(names, u.input.ref) : null;
          browserCalls.push({ id: u.id, name: u.name, input: u.name === 'open_page' ? { url } : expect ? { ...u.input, expect } : u.input });
        }
        continue;
      }
      if (u.name === 'share_plan') {
        // The plan shows above the folded steps; nothing runs.
        const plan = typeof u.input.plan === 'string' ? cutText(u.input.plan.trim(), 400) : '';
        if (plan) pushStep(run, { kind: 'plan', label: plan, detail: null, state: 'done' });
        results.push({ type: 'tool_result', tool_use_id: u.id, content: JSON.stringify(plan ? { shown: true, next: 'Start the first step now.' } : { error: 'The plan is empty.' }), ...(plan ? {} : { is_error: true }) });
        continue;
      }
      const step = pushStep(run, { kind: 'tool', label: stepLabel(u.name, u.input, names), detail: null, state: 'running' });
      await saveRun(run);
      const outcome = await runTool(ctx, run, u.name, u.input, names);
      const detail = outcome.error
        ? (typeof outcome.data.error === 'string' ? outcome.data.error : 'Did not go through')
        : outcome.data.refused === 'permission_needed'
          ? 'Needs your OK'
          : stepDetail(u.name, u.input, outcome.data, names);
      setStep(run, step.id, { state: outcome.error ? 'failed' : 'done', detail, ...(outcome.list ? { kind: 'list', data: outcome.list } : {}), ...(outcome.added ? { added: outcome.added } : {}), ...(outcome.undo ? { undo: outcome.undo } : {}) });
      results.push({ type: 'tool_result', tool_use_id: u.id, content: toolResultText(outcome.data), ...(outcome.error ? { is_error: true } : {}) });
    }
    if (ask) {
      // A question comes first: browser steps and sends asked in the same breath wait for the next round.
      for (const c of [...browserCalls, ...(send ? [send] : [])]) {
        results.push({ type: 'tool_result', tool_use_id: c.id, content: JSON.stringify({ error: 'Not run: ask the question first, then call this once it is answered.' }), is_error: true });
      }
      if (reject) results.push({ type: 'tool_result', tool_use_id: reject.id, content: JSON.stringify({ error: 'Not run: ask the question first, then call this once it is answered.' }), is_error: true });
      if (crit) results.push({ type: 'tool_result', tool_use_id: crit.id, content: JSON.stringify({ error: 'Not run: ask the question first, then call this once it is answered.' }), is_error: true });
      const q = askFromInput(ask.input);
      pushStep(run, { id: ask.id, kind: 'ask', label: q.question, detail: q.detail, state: 'waiting' });
      run.pending = { kind: 'ask', id: ask.id, question: q.question, detail: q.detail, permission: q.permission, count: q.count, options: q.options, other_label: q.other_label, held: results };
      run.status = 'waiting';
      break;
    }
    if (crit) {
      // The criteria come before anything else in the round: a search waits for what it is checked against.
      for (const c of [...browserCalls, ...(send ? [send] : [])]) {
        results.push({ type: 'tool_result', tool_use_id: c.id, content: JSON.stringify({ error: 'Not run: the recruiter approves the criteria first; call this again once they have.' }), is_error: true });
      }
      if (reject) results.push({ type: 'tool_result', tool_use_id: reject.id, content: JSON.stringify({ error: 'Not run: one card at a time; call this again once the criteria are approved.' }), is_error: true });
      pushStep(run, { id: crit.id, kind: 'tool', label: 'What Gio will check', detail: 'Waiting for your OK', state: 'waiting' });
      run.pending = { kind: 'criteria', ...crit, held: results };
      run.status = 'waiting';
      break;
    }
    if (reject) {
      for (const c of [...browserCalls, ...(send ? [send] : [])]) {
        results.push({ type: 'tool_result', tool_use_id: c.id, content: JSON.stringify({ error: 'Not run: one thing at a time; the rejection card goes first.' }), is_error: true });
      }
      pushStep(run, { id: reject.id, kind: 'tool', label: stepLabel('reject_candidates', reject.input, names), detail: 'Waiting for your word', state: 'waiting' });
      run.pending = { kind: 'reject', id: reject.id, ...reject.card, held: results };
      run.status = 'waiting';
      break;
    }
    if (send) {
      for (const c of browserCalls) {
        results.push({ type: 'tool_result', tool_use_id: c.id, content: JSON.stringify({ error: 'Not run: one thing at a time; the send goes first.' }), is_error: true });
      }
      stageSend(run, send, results, sendPermission(send.input, run.permissions));
      if (run.status === 'running') counts[sendActionOf(send.name) === 'connect' ? 'connectsToday' : 'messagesToday'] += 1;
      break;
    }
    if (browserCalls.length) {
      // The extension runs these in the working tab and answers through `step`.
      for (const c of browserCalls) pushStep(run, { id: c.id, kind: 'browser', label: stepLabel(c.name, c.input, names), detail: null, state: 'running' });
      const opened = browserCalls.filter((c) => c.name === 'open_page').length;
      counts.opensLastHour += opened;
      counts.opensToday += opened;
      run.pending = { kind: 'browser', calls: browserCalls, held: results };
      run.status = 'running';
      break;
    }
    run.messages = [...run.messages, { role: 'user', content: results }];
    await saveRun(run);
  }

  await saveRun(run, true);
  return { run: viewOf(run), continue: shouldContinue(run.status, run.pending) };
}

// ---------- sourcing criteria (2026-12-22, phase 2) ----------
// What a search is checked against: Virgilio's standing criteria and the job's own, approved on a
// card once per job (or per conversation for the talent pool). Gio judges each person per
// criterion: from the row on a list card, and from the full profile before saving, where the
// time at the company is worked out from the dates (tenureFacts), never guessed.

async function criteriaRows(ctx: Ctx, jobId: string | null): Promise<CriteriaRow[]> {
  const { data, error } = await ctx.user.rpc('sourcing_criteria_for', { p_job: jobId });
  if (error) {
    console.warn('[helper-agent] criteria read failed:', error.message);
    return [];
  }
  return criteriaRowsFrom(data);
}

/** What a search on this job is checked against: what the recruiter approved here, else what applies in Gio. */
async function criteriaForSearch(ctx: Ctx, run: RunRecord, jobId: string | null): Promise<SearchCriterion[]> {
  const approved = approvedCriteria(run.context, criteriaKey(jobId));
  if (approved) return approved;
  return appliedFromRows(await criteriaRows(ctx, jobId));
}

function keepCriteria(run: RunRecord, jobId: string | null, items: SearchCriterion[], how: 'card' | 'before') {
  const all = run.context.criteria && typeof run.context.criteria === 'object' ? { ...(run.context.criteria as Json) } : {};
  all[criteriaKey(jobId)] = { items, how, at: nowIso() };
  run.context = { ...run.context, criteria: all as unknown as Json };
}

function jobTitleFor(run: RunRecord, names: Names, jobId: string | null): string | null {
  if (!jobId) return null;
  const known = ((Array.isArray(run.context.jobs) ? run.context.jobs : []) as Array<{ id: string; title: string }>).find((j) => j.id === jobId);
  return known?.title ?? names.jobs[jobId] ?? null;
}

function criteriaLine(n: number, jobTitle: string | null): string {
  return `Checking ${n === 1 ? '1 criterion' : `${n} criteria`}${jobTitle ? ` for ${jobTitle}` : ''}`;
}

/** One short judging call, answered as JSON in the given shape (structured output). */
async function judge(system: string, user: string, schema: Json, maxTokens: number): Promise<unknown> {
  // deno-lint-ignore no-explicit-any
  const params: any = {
    model: AGENT_MODEL,
    max_tokens: maxTokens,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    thinking: { type: 'adaptive' },
    output_config: { effort: 'low', format: { type: 'json_schema', schema } },
    system,
    messages: [{ role: 'user', content: wellFormed(user) }],
  };
  const res = await anthropic().beta.messages.create(params);
  if (res.stop_reason === 'refusal') return null;
  const text = (res.content as Array<{ type: string; text?: string }>).filter((b) => b.type === 'text').map((b) => b.text ?? '').join('');
  return jsonFromText(text);
}

/**
 * The list check: every row against the criteria, from what the row shows. A must the row shows
 * unmet (a current title that is another job) puts them under Didn't make it; what a row can't
 * show (time at the company) waits for the save. A batch that can't be checked stays in.
 */
async function checkList(list: ListData, criteria: SearchCriterion[], snippets?: Map<string, string | null>): Promise<ListData> {
  if (!criteria.length || !list.rows.length) return list;
  const block = criteriaBlock(criteria);
  const batches: ListData['rows'][] = [];
  for (let i = 0; i < list.rows.length; i += ROWS_PER_JUDGE) batches.push(list.rows.slice(i, i + ROWS_PER_JUDGE));
  const found = new Map<string, ReturnType<typeof checksFrom>>();
  await Promise.all(batches.map(async (rows) => {
    const text = `CRITERIA\n${block}\n\nPEOPLE (one a line)\n${rows.map((r) => rowText({ ...r, headline: r.linkedin_url ? snippets?.get(r.linkedin_url) ?? null : null })).join('\n')}`;
    try {
      for (const [k, v] of rowChecksFrom(await judge(ROWS_JUDGE_SYSTEM, text, ROWS_JUDGE_SCHEMA, 12_000), criteria)) found.set(k, v);
    } catch (err) {
      console.warn('[helper-agent] list check failed:', err instanceof Error ? err.message : err);
    }
  }));
  const rows = list.rows.map((r) => {
    const c = found.get(r.key);
    if (!c) return r;
    return { ...r, checks: c.map((x) => ({ body: x.body, level: x.level, verdict: x.verdict, evidence: x.evidence })), out: rowOut(c) };
  });
  const out = new Set(rows.filter((r) => r.out).map((r) => r.key));
  return { ...list, rows, picks: list.picks ? list.picks.filter((p) => !out.has(p.key)) : null };
}

type ProposeOutcome = { card: Omit<PendingCriteria, 'kind' | 'held'>; result?: undefined; error?: undefined } | { card?: undefined; result: Json; error: boolean };

/** propose_criteria: what was approved already, what a job approved before, or a card for the recruiter. */
async function proposeCriteria(ctx: Ctx, run: RunRecord, id: string, input: Json, names: Names, busy: boolean): Promise<ProposeOutcome> {
  if (busy) return { result: { error: 'One criteria card at a time; call this again once the first is answered.' }, error: true };
  const jobId = typeof input.job_id === 'string' && input.job_id ? input.job_id : null;
  const change = input.change === true;
  const jobTitle = jobTitleFor(run, names, jobId);
  const approved = approvedCriteria(run.context, criteriaKey(jobId));
  if (approved && !change) {
    return { result: { approved: approved.map((c) => ({ criterion: c.body, level: c.level })), note: 'Already approved in this conversation.', next: 'Build the search from them.' }, error: false };
  }
  const rows = await criteriaRows(ctx, jobId);
  if (!change && jobApprovedBefore(rows)) {
    const items = appliedFromRows(rows);
    keepCriteria(run, jobId, items, 'before');
    pushStep(run, { kind: 'tool', label: criteriaLine(items.length, jobTitle), detail: items.map((c) => c.body).join(' \u00b7 '), state: 'done' });
    return {
      result: { approved: items.map((c) => ({ criterion: c.body, level: c.level })), how: 'Approved for this job before. The recruiter can ask to change them.', next: 'Build the search from them.' },
      error: false,
    };
  }
  let canEdit = !jobId;
  if (jobId) {
    const { data } = await ctx.user.rpc('sourcing_criteria_can_edit', { p_tenant: ctx.tenantId, p_job: jobId });
    canEdit = data === true;
  }
  const items = cardCriteria(rows, input.suggestions, canEdit, !!jobId);
  return { card: { id, job_id: jobId, job_title: jobTitle, items, can_add: canEdit } };
}

/**
 * The recruiter pressed Use these on the card. A standing criterion set aside is set aside for
 * the job (or just this conversation, for the talent pool or someone who can't edit the job);
 * the job's own are changed or removed (soft, as everywhere); new ones are saved for the job
 * when the recruiter may edit it, else kept for this conversation only.
 */
async function answerCriteria(ctx: Ctx, run: RunRecord, pending: PendingCriteria, yes: boolean, raw: unknown): Promise<void> {
  const reply = (content: Json) => {
    run.messages = [...run.messages, { role: 'user', content: [...pending.held, { type: 'tool_result', tool_use_id: pending.id, content: JSON.stringify(content) }] }];
    run.pending = null;
    run.status = 'running';
  };
  if (!yes) {
    setStep(run, pending.id, { state: 'answered', detail: 'Not approved' });
    reply({ answer: 'not_approved', rule: 'The recruiter didn\u2019t approve the criteria. Ask what they want checked before you search.' });
    return;
  }
  const a = cardAnswerFrom(raw, pending.items);
  if (a.ok === false) {
    await saveRun(run, true);
    throw new Refusal(a.why, 400, 'BAD_ANSWER');
  }
  const jobId = pending.job_id;
  const items: SearchCriterion[] = [];
  const problems: string[] = [];
  let saved = 0;
  let own = 0;
  const call = async (fn: string, args: Json): Promise<unknown> => {
    const { data, error } = await ctx.user.rpc(fn, args);
    if (error) {
      problems.push(error.message);
      return null;
    }
    return data ?? true;
  };
  for (const line of a.lines) {
    const was = pending.items.find((o) => o.key === line.key) ?? null;
    if (was && was.scope === 'playbook' && was.id) {
      if (jobId && pending.can_add && line.on !== was.on) await call('sourcing_criterion_skip', { p_job: jobId, p_id: was.id, p_skip: !line.on });
      if (line.on) items.push({ id: was.id, body: was.body, level: was.level, scope: 'playbook' });
      continue;
    }
    if (was && was.scope === 'job' && was.id) {
      if (line.removed) await call('sourcing_criterion_remove', { p_id: was.id, p_removed: true });
      else if (was.editable && (line.body !== was.body || line.level !== was.level || line.on !== was.on)) {
        await call('sourcing_criterion_save', { p_id: was.id, p_job: jobId, p_body: line.body, p_level: line.level, p_active: line.on, p_position: null, p_origin: 'person' });
      }
      if (line.on && !line.removed) items.push({ id: was.id, body: line.body, level: line.level, scope: 'job' });
      continue;
    }
    // Gio's suggestion or the recruiter's own line.
    if (!line.on || line.removed) continue;
    if (jobId && pending.can_add) {
      const origin = was && was.scope === 'new' && line.body === was.body ? 'gio' : 'person';
      const newId = await call('sourcing_criterion_save', { p_id: null, p_job: jobId, p_body: line.body, p_level: line.level, p_active: true, p_position: null, p_origin: origin });
      if (typeof newId === 'string') {
        saved += 1;
        items.push({ id: newId, body: line.body, level: line.level, scope: 'job' });
        continue;
      }
    }
    items.push({ id: `s_${++own}`, body: line.body, level: line.level, scope: 'search' });
  }
  keepCriteria(run, jobId, items, 'card');
  setStep(run, pending.id, {
    state: 'done',
    label: criteriaLine(items.length, pending.job_title),
    detail: items.length ? items.map((c) => c.body).join(' \u00b7 ') : 'No criteria for this search',
  });
  reply({
    approved: items.map((c) => ({ criterion: c.body, level: c.level })),
    ...(jobId ? { saved_for_job: saved > 0 || items.some((c) => c.scope === 'job') } : { for: 'this conversation' }),
    ...(problems.length ? { not_saved_in_gio: [...new Set(problems)].slice(0, 3), note: 'Some changes were kept for this conversation only.' } : {}),
    next: 'Build the search from these criteria, then search.',
  });
}

/**
 * One person against the search's criteria, before they are saved (the extension asks for each).
 * From the profile Gio just read, or the Gio record (positions in candidate_work_experience). The
 * check is recorded in sourcing_checks; chrome-extension-api's add saves only with a passed check
 * or a Save anyway. Answers { check: null } when the search has no criteria.
 */
async function handleCheck(ctx: Ctx, body: Json) {
  const runId = typeof body.run_id === 'string' ? body.run_id : null;
  if (!runId) throw new Refusal('run_id is needed.', 400, 'BAD_REQUEST');
  const run = await loadRun(ctx, runId);
  const target = (body.target ?? {}) as { kind?: string; job_id?: string };
  const jobId = target.kind === 'job' && typeof target.job_id === 'string' ? target.job_id : null;
  const criteria = await criteriaForSearch(ctx, run, jobId);
  if (!criteria.length) return { check: null };

  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await admin.from('sourcing_checks').select('id', { count: 'exact', head: true }).eq('user_id', ctx.caller.userId).gte('created_at', since);
  if ((count ?? 0) >= CHECKS_PER_DAY) throw new Refusal(`Gio has checked ${CHECKS_PER_DAY} people for you today. It can check more tomorrow.`, 429, 'CHECK_CAP');

  let name = '';
  let linkedinUrl: string | null = null;
  let candidateId: string | null = null;
  let profile = '';
  let positions: Position[] = [];
  let hint: { title?: string | null; company?: string | null } = {};
  if (typeof body.candidate_id === 'string' && body.candidate_id) {
    const { data: c } = await ctx.user
      .from('candidates')
      .select('id, candidate_name, linkedin_url, role_current, current_job_title, company_current, location_city, location_country, bio, skills')
      .eq('id', body.candidate_id)
      .is('deleted_at', null)
      .maybeSingle();
    if (!c) throw new Refusal('This candidate is not one you can open.', 404, 'NOT_FOUND');
    const row = c as Json;
    const { data: exp } = await ctx.user
      .from('candidate_work_experience')
      .select('company_name, job_title, start_date, end_date, is_current, description')
      .eq('candidate_id', row.id as string)
      .order('start_date', { ascending: false, nullsFirst: false })
      .limit(25);
    positions = ((exp ?? []) as Json[])
      .filter((e) => typeof e.company_name === 'string' && typeof e.job_title === 'string')
      .map((e) => ({ title: e.job_title as string, company: e.company_name as string, start_date: (e.start_date as string | null) ?? null, end_date: (e.end_date as string | null) ?? null, is_current: e.is_current === true, description: (e.description as string | null) ?? null }));
    candidateId = row.id as string;
    name = (row.candidate_name as string | null) ?? '';
    linkedinUrl = normalizeLinkedinUrl((row.linkedin_url as string | null) ?? null);
    hint = { title: (row.role_current as string | null) ?? (row.current_job_title as string | null) ?? null, company: (row.company_current as string | null) ?? null };
    profile = profileText({
      name, current_title: hint.title, current_company: hint.company,
      location: [row.location_city, row.location_country].filter((x) => typeof x === 'string' && x).join(', ') || null,
      about: (row.bio as string | null) ?? null, skills: Array.isArray(row.skills) ? (row.skills as string[]) : null, experience: positions,
    });
  } else {
    const raw = (body.person ?? null) as Json | null;
    const person = raw ? shapePerson(raw, typeof raw.linkedin_url === 'string' ? raw.linkedin_url : null) : null;
    if (!person || !person.name) throw new Refusal('Gio needs the profile it read to check this person.', 400, 'BAD_REQUEST');
    name = person.name;
    linkedinUrl = person.linkedin_url;
    positions = person.experience;
    hint = { title: person.current_title, company: person.current_company };
    profile = profileText({
      name: person.name, headline: person.headline, current_title: person.current_title, current_company: person.current_company,
      location: [person.location_city, person.location_state, person.location_country].filter(Boolean).join(', ') || null,
      about: person.about, skills: person.skills, experience: person.experience,
    });
  }
  // Someone in Gio is checked by their record, anyone else by their LinkedIn address (the add step keys the same way).
  const key = candidateId ? personKey(null, candidateId) : personKey(linkedinUrl, null);
  if (!key) throw new Refusal('Gio needs a LinkedIn address or a Gio record to check this person.', 400, 'BAD_REQUEST');

  const facts = tenureFacts(positions, new Date(), hint);
  const text = `CRITERIA\n${criteriaBlock(criteria)}\n\n${factsText(facts)}\n\nPROFILE\n${profile}`;
  let raw: unknown = null;
  try {
    raw = await judge(PERSON_JUDGE_SYSTEM, text, PERSON_JUDGE_SCHEMA, 6000);
  } catch (err) {
    console.error('[helper-agent] check failed:', err instanceof Error ? err.message : err);
  }
  if (!raw) throw new Refusal(`Gio couldn\u2019t check ${name || 'this person'} against the criteria. Try again in a moment.`, 502, 'CHECK_FAILED');
  const checks = checksFrom(raw, criteria);
  const verdict = overallOf(checks);
  const reason = reasonOf(checks);
  const { data: row, error } = await admin
    .from('sourcing_checks')
    .insert({
      tenant_id: run.tenant_id, run_id: run.id, user_id: ctx.caller.userId, job_id: jobId, person_key: key, name: name || null,
      linkedin_url: linkedinUrl, candidate_id: candidateId, verdict, checks, facts,
    })
    .select('id')
    .single();
  if (error || !row) {
    console.error('[helper-agent] check insert failed:', error?.message);
    throw new Refusal('Gio couldn\u2019t keep the check. Try again in a moment.', 500, 'FAILED');
  }
  return {
    check: {
      id: (row as { id: string }).id,
      verdict,
      reason,
      checks: checks.map((c) => ({ body: c.body, level: c.level, verdict: c.verdict, evidence: c.evidence })),
      facts: { current_title: facts.current_title, current_company: facts.current_company, months_at_company: facts.months_at_company, months_in_role: facts.months_in_role },
    },
  };
}

// ---------- actions ----------

/**
 * Messages the recruiter wrote while Gio worked (2026-12-22): each is a turn of its own and
 * joins the transcript after Gio's last step (repairTranscript puts the step's results first),
 * so Gio reads it before its next move. Gio's instructions stay those of the turn it was on.
 * Answers how many it took; the rest stay queued in the panel.
 */
async function takeQueued(ctx: Ctx, run: RunRecord, items: QueuedMessage[], carrySystem = true): Promise<number> {
  let taken = 0;
  const names = namesFor(run);
  for (const item of items) {
    if (run.turns.length >= MESSAGES_PER_THREAD) break;
    const { briefs, jobs } = await taggedJobs(ctx, run, item.jobs, names);
    const tagged = await taggedSearches(ctx, run, item.searches, names);
    for (const id of tagged.ids) await linkProject(run, id, 'continued');
    const n = run.turns.length + 1;
    run.turns = [...run.turns, { n, text: item.text, jobs: [...jobs, ...tagged.chips], at: nowIso(), reply: null }];
    run.messages = [...run.messages, { role: 'user', content: [{ type: 'text', text: queuedMessageText(item.text, briefs, tagged.briefs) }] }];
    const kept = run.context.system as { turn?: number; text?: string } | null | undefined;
    if (carrySystem && kept && typeof kept.text === 'string') run.context = { ...run.context, system: { turn: n, text: kept.text } as unknown as Json };
    taken += 1;
  }
  return taken;
}

function messageText(body: Json): string {
  const raw = typeof body.message === 'string' ? body.message : typeof body.text === 'string' ? body.text : typeof body.goal === 'string' ? body.goal : '';
  const text = raw.trim().slice(0, GOAL_MAX);
  if (text.length < 2) throw new Refusal('Write something for Gio first.', 400, 'BAD_REQUEST');
  return text;
}

async function handleStart(ctx: Ctx, body: Json) {
  const text = messageText(body);
  const { data: today } = await admin.rpc('helper_runs_today', { _user: ctx.caller.userId });
  if (typeof today === 'number' && today >= RUNS_PER_DAY) {
    throw new Refusal(`You have started ${RUNS_PER_DAY} conversations today. Gio can take more tomorrow.`, 429, 'DAILY_CAP');
  }
  const at = nowIso();
  const draft: RunRecord = {
    id: '', tenant_id: ctx.tenantId, user_id: ctx.caller.userId, goal: text, status: 'running', context: {}, turns: [], messages: [], steps: [],
    pending: null, permissions: [], usage: { ...EMPTY_USAGE }, report: null, error: null, created_at: at, updated_at: at, finished_at: null,
  };
  await applyPage(ctx, draft, (body.context ?? null) as Json | null);
  const names = namesFor(draft);
  const { briefs, jobs } = await taggedJobs(ctx, draft, body.jobs, names);
  const tagged = await taggedSearches(ctx, draft, body.searches, names);
  draft.turns = [{ n: 1, text, jobs: [...jobs, ...tagged.chips], at, reply: null }];
  const { data, error } = await admin
    .from('helper_runs')
    .insert({
      tenant_id: ctx.tenantId,
      user_id: ctx.caller.userId,
      goal: text,
      context: { ...draft.context, turns: draft.turns },
      messages: [{ role: 'user', content: [{ type: 'text', text: userMessage(text, pageNow(draft), briefs, [], tagged.briefs) }] }],
      working_until: new Date(Date.now() + LEASE_MS).toISOString(),
    })
    .select(RUN_COLUMNS)
    .single();
  if (error || !data) {
    console.error('[helper-agent] insert failed:', error?.message);
    throw new Refusal('Gio could not start. Try again.', 500, 'FAILED');
  }
  const started = recordFrom(data as Json);
  for (const id of tagged.ids) await linkProject(started, id, 'continued');
  return await agentStep(ctx, started, null);
}

async function handleMessage(ctx: Ctx, body: Json) {
  const runId = typeof body.run_id === 'string' ? body.run_id : null;
  if (!runId) throw new Refusal('run_id is needed.', 400, 'BAD_REQUEST');
  const text = messageText(body);
  const run = await claimRun(ctx, runId, ALL_STATUSES);
  if (!run) {
    await loadRun(ctx, runId);
    throw new Refusal('Gio is still working on this conversation.', 409, 'BUSY');
  }
  if (run.turns.length >= MESSAGES_PER_THREAD) {
    await saveRun(run, true);
    throw new Refusal('This conversation is full. Start a new one to go on.', 409, 'THREAD_FULL');
  }
  const at = nowIso();
  const head: unknown[] = [];
  if (run.pending) {
    // The recruiter wrote instead of answering or running the steps: everything waiting closes without a yes.
    if (run.pending.kind === 'ask' || run.pending.kind === 'send' || run.pending.kind === 'reject' || run.pending.kind === 'criteria') {
      setStep(run, run.pending.id, { state: 'answered', detail: run.pending.kind === 'ask' ? `Replied: ${cutText(text, 200)}` : run.pending.kind === 'criteria' ? 'You wrote instead' : 'Skipped: you wrote instead' });
    } else {
      for (const c of run.pending.calls) setStep(run, c.id, { state: 'failed', detail: 'Not run: you wrote first' });
    }
    head.push(...closePendingBlocks(run.pending, text));
  }
  run.pending = null;
  await applyPage(ctx, run, (body.context ?? null) as Json | null);
  const names = namesFor(run);
  const { briefs, jobs } = await taggedJobs(ctx, run, body.jobs, names);
  const tagged = await taggedSearches(ctx, run, body.searches, names);
  for (const id of tagged.ids) await linkProject(run, id, 'continued');
  const notes = (Array.isArray(run.context.notes) ? run.context.notes : []).filter((n): n is string => typeof n === 'string');
  run.context = { ...run.context, notes: [] };
  run.turns = [...run.turns, { n: run.turns.length + 1, text, jobs: [...jobs, ...tagged.chips], at, reply: null }];
  run.messages = [...run.messages, { role: 'user', content: [...head, { type: 'text', text: userMessage(text, pageNow(run), briefs, notes, tagged.briefs) }] }];
  run.status = 'running';
  run.error = null;
  run.finished_at = null;
  // More messages queued behind this one (written while Gio worked, sent once it stopped or finished).
  const taken = await takeQueued(ctx, run, queuedFrom(body.queued), false);
  await saveRun(run, false, true);
  return { ...(await agentStep(ctx, run, null)), queued_taken: taken };
}

async function handleStep(ctx: Ctx, body: Json) {
  const runId = typeof body.run_id === 'string' ? body.run_id : null;
  if (!runId) throw new Refusal('run_id is needed.', 400, 'BAD_REQUEST');
  const raw = body.answer && typeof body.answer === 'object' ? (body.answer as Json) : null;
  const answer = raw && typeof raw.yes === 'boolean'
    ? { yes: raw.yes, text: typeof raw.text === 'string' ? raw.text : null, choice: typeof raw.choice === 'number' && Number.isInteger(raw.choice) ? raw.choice : null }
    : null;
  const run = await claimRun(ctx, runId, ['running', 'waiting']);
  if (!run) {
    const existing = await loadRun(ctx, runId);
    if (existing.status === 'running' || existing.status === 'waiting') throw new Refusal('Gio is still working on this conversation.', 409, 'BUSY');
    return { run: viewOf(existing), continue: false };
  }
  const waitingOnAnswer = run.pending && (run.pending.kind === 'ask' || run.pending.kind === 'send' || run.pending.kind === 'reject' || run.pending.kind === 'criteria');
  if (answer && (!waitingOnAnswer || (typeof raw?.id === 'string' && raw.id !== (run.pending as { id: string }).id))) {
    await saveRun(run, true);
    throw new Refusal('That question is not waiting any more.', 409, 'NOT_WAITING');
  }
  const browserResults = Array.isArray(body.browser_results) ? body.browser_results : null;
  if (browserResults && (!run.pending || run.pending.kind !== 'browser')) {
    await saveRun(run, true);
    throw new Refusal('No browser steps are waiting.', 409, 'NOT_WAITING');
  }
  // Messages written while Gio worked go in at this break, unless Gio is waiting on the recruiter.
  const queued = queuedFrom(body.queued);
  const between = !answer && run.status === 'running' && (!run.pending || (run.pending.kind === 'browser' && !!browserResults));
  const taken = queued.length && between ? await takeQueued(ctx, run, queued) : 0;
  return { ...(await agentStep(ctx, run, answer, browserResults, raw?.reject ?? null, raw?.criteria ?? null)), queued_taken: taken };
}

/** The panel did something itself (saved a list to a job): a step in the thread and a note for Gio's next message. */
/**
 * The list card's own Save (2026-12-18): it opens each new person's profile in the
 * conversation's tab, so it takes its opens from the same limits as Gio; it answers how
 * many it may open now and counts them on the conversation.
 */
async function handleSaveReserve(ctx: Ctx, body: Json) {
  const runId = typeof body.run_id === 'string' ? body.run_id : null;
  const want = typeof body.count === 'number' && Number.isInteger(body.count) ? Math.max(0, Math.min(body.count, 200)) : 0;
  if (!runId) throw new Refusal('run_id is needed.', 400, 'BAD_REQUEST');
  const run = await claimRun(ctx, runId, ALL_STATUSES);
  if (!run) {
    await loadRun(ctx, runId);
    throw new Refusal('Gio is working in this conversation. Wait for it, or press Stop, then save.', 409, 'BUSY');
  }
  const counts = await readCounts(ctx);
  const left = opensLeft(run.usage, counts);
  const allowed = Math.min(want, left);
  if (allowed) run.usage = { ...run.usage, opens: run.usage.opens + allowed };
  await saveRun(run, true);
  const after = { opensLastHour: counts.opensLastHour + allowed, opensToday: counts.opensToday + allowed };
  const reason = allowed < want ? opensCapText(run.usage, after) ?? 'No profile opens are left for now.' : null;
  return { allowed, reason };
}

async function handleNote(ctx: Ctx, body: Json) {
  const runId = typeof body.run_id === 'string' ? body.run_id : null;
  const text = typeof body.text === 'string' ? cutText(body.text.trim(), 300) : '';
  if (!runId || !text) throw new Refusal('run_id and text are needed.', 400, 'BAD_REQUEST');
  const run = await loadRun(ctx, runId);
  const notes = (Array.isArray(run.context.notes) ? run.context.notes : []).filter((n): n is string => typeof n === 'string');
  const step: Step = { id: newId(), kind: 'note', label: text, detail: null, state: 'done', at: nowIso(), turn: currentTurn(run) };
  const { error } = await admin
    .from('helper_runs')
    .update({ context: { ...run.context, turns: run.turns, notes: [...notes, text].slice(-NOTES_MAX) }, steps: [...run.steps, step] })
    .eq('id', run.id)
    .eq('user_id', ctx.caller.userId);
  if (error) console.error('[helper-agent] note failed:', error.message);
  return { run: viewOf({ ...run, steps: [...run.steps, step] }), continue: false };
}

/**
 * The panel's Undo on a step that changed Gio ATS (2026-12-21): it puts back only what that
 * step did (moves back with their stage dates, rejections restored with their emails
 * cancelled, Gio's comment taken back, the tag off the people it went on), once.
 */
async function handleUndo(ctx: Ctx, body: Json) {
  const runId = typeof body.run_id === 'string' ? body.run_id : null;
  const stepId = typeof body.step_id === 'string' ? body.step_id : null;
  if (!runId || !stepId) throw new Refusal('run_id and step_id are needed.', 400, 'BAD_REQUEST');
  const run = await claimRun(ctx, runId, ALL_STATUSES);
  if (!run) {
    await loadRun(ctx, runId);
    throw new Refusal('Gio is working in this conversation. Undo goes through as soon as it finishes this step.', 409, 'BUSY');
  }
  const step = run.steps.find((st) => st.id === stepId);
  const undo = step?.undo;
  if (!step || !undo || step.undone) {
    await saveRun(run, true);
    throw new Refusal('There is nothing to undo on that step.', 409, 'NOT_UNDOABLE');
  }
  let r: { ok: boolean; data: Json };
  let back = 0;
  let total = 0;
  let stuck: string[] = [];
  const rowsOf = (d: Json) => (Array.isArray(d.results) ? d.results : []) as Json[];
  if (undo.kind === 'move') {
    r = await callApi(ctx, 'pipe_undo_move', { job_id: undo.job_id, items: undo.items });
    const rows = rowsOf(r.data);
    total = undo.items.length;
    back = rows.filter((x) => !x.error).length;
    stuck = rows.filter((x) => x.error).map((x) => undo.items.find((i) => i.candidate_id === x.candidate_id)?.name ?? 'Someone');
  } else if (undo.kind === 'reject') {
    r = await callApi(ctx, 'pipe_restore', { job_id: undo.job_id, candidate_ids: undo.items.map((i) => i.candidate_id) });
    const rows = rowsOf(r.data);
    total = undo.items.length;
    back = rows.filter((x) => !x.error).length;
    stuck = rows.filter((x) => x.error).map((x) => undo.items.find((i) => i.candidate_id === x.candidate_id)?.name ?? 'Someone');
  } else if (undo.kind === 'comment') {
    r = await callApi(ctx, 'pipe_uncomment', { ids: undo.ids });
    total = undo.ids.length;
    back = typeof r.data.removed === 'number' ? r.data.removed : 0;
  } else {
    r = await callApi(ctx, 'pipe_untag', { tag_id: undo.tag_id, candidate_ids: undo.candidate_ids });
    total = undo.candidate_ids.length;
    back = typeof r.data.removed === 'number' ? r.data.removed : 0;
  }
  if (!r.ok || (r.data.error && !back)) {
    await saveRun(run, true);
    throw new Refusal('Couldn\u2019t undo that. Try again in a moment.', 502, 'UNDO_FAILED');
  }
  const what = undo.kind === 'move' ? 'moved back' : undo.kind === 'reject' ? 'restored' : undo.kind === 'comment' ? 'comment taken back' : `tag ${undo.tag} taken off`;
  let detail = undo.kind === 'comment' || undo.kind === 'tag' ? `Undone \u00b7 ${what}` : back === total ? `Undone \u00b7 ${back === 1 ? '1 person' : `${back} people`} ${what}` : `Undone for ${back} of ${total}`;
  if (stuck.length) detail += ` \u00b7 ${stuck.slice(0, 3).join(', ')}${stuck.length > 3 ? ` and ${stuck.length - 3} more` : ''} had changed since`;
  if (undo.kind === 'reject' && back) detail += ' \u00b7 interviews that were cancelled stay cancelled';
  setStep(run, step.id, { undone: true, detail });
  const notes = (Array.isArray(run.context.notes) ? run.context.notes : []).filter((n): n is string => typeof n === 'string');
  run.context = { ...run.context, notes: [...notes, cutText(`The recruiter pressed Undo on "${step.label}": ${detail}.`, 300)].slice(-NOTES_MAX) };
  await saveRun(run, true);
  return { run: viewOf(run), continue: false };
}

async function handleStop(ctx: Ctx, body: Json) {
  const runId = typeof body.run_id === 'string' ? body.run_id : null;
  if (!runId) throw new Refusal('run_id is needed.', 400, 'BAD_REQUEST');
  await admin
    .from('helper_runs')
    .update({ status: 'stopped', pending: null, finished_at: nowIso() })
    .eq('id', runId)
    .eq('user_id', ctx.caller.userId)
    .in('status', ['running', 'waiting']);
  const run = await loadRun(ctx, runId);
  if (run.status === 'stopped' && run.steps.some((s) => s.state === 'running' || s.state === 'waiting')) {
    // Nothing holds the run (or its stretch will see the stop itself): the steps left open read Stopped.
    markStopped(run);
    await admin.from('helper_runs').update({ steps: run.steps, working_until: null }).eq('id', run.id).eq('status', 'stopped');
  }
  return { run: viewOf(run), continue: false };
}

async function handleGet(ctx: Ctx, body: Json) {
  const runId = typeof body.run_id === 'string' ? body.run_id : null;
  if (!runId) throw new Refusal('run_id is needed.', 400, 'BAD_REQUEST');
  const run = await loadRun(ctx, runId);
  return { run: viewOf(run), continue: false };
}

async function handleList(ctx: Ctx) {
  const since = new Date(Date.now() - THREAD_LIST_DAYS * 86400000).toISOString();
  const [{ data }, { data: today }] = await Promise.all([
    admin
      .from('helper_runs')
      .select(RUN_COLUMNS)
      .eq('user_id', ctx.caller.userId)
      .is('removed_at', null)
      .gte('created_at', since)
      .order('updated_at', { ascending: false })
      .limit(30),
    admin.rpc('helper_runs_today', { _user: ctx.caller.userId }),
  ]);
  const threads = ((data ?? []) as Json[]).map((r) => recordFrom(r)).map((r) => threadSummary({ ...r, turns: r.turns }));
  const used = typeof today === 'number' ? today : 0;
  return { threads, left: Math.max(0, RUNS_PER_DAY - used) };
}

/**
 * Deletes a conversation from the panel (2026-12-19): hidden from the list and refused
 * from then on, with Undo (restore). Nothing is erased, and the searches it made or
 * continued stay in Gio Find. A conversation still working stops first.
 */
async function handleRemove(ctx: Ctx, body: Json) {
  const runId = typeof body.run_id === 'string' ? body.run_id : null;
  if (!runId) throw new Refusal('run_id is needed.', 400, 'BAD_REQUEST');
  await admin
    .from('helper_runs')
    .update({ status: 'stopped', pending: null, finished_at: nowIso() })
    .eq('id', runId)
    .eq('user_id', ctx.caller.userId)
    .in('status', ['running', 'waiting']);
  const { data, error } = await admin
    .from('helper_runs')
    .update({ removed_at: nowIso() })
    .eq('id', runId)
    .eq('user_id', ctx.caller.userId)
    .select('id')
    .maybeSingle();
  if (error) console.error('[helper-agent] remove failed:', error.message);
  if (!data) throw new Refusal('This conversation is not one of yours.', 404, 'NOT_FOUND');
  return { removed: true };
}

async function handleRestore(ctx: Ctx, body: Json) {
  const runId = typeof body.run_id === 'string' ? body.run_id : null;
  if (!runId) throw new Refusal('run_id is needed.', 400, 'BAD_REQUEST');
  const { data, error } = await admin
    .from('helper_runs')
    .update({ removed_at: null })
    .eq('id', runId)
    .eq('user_id', ctx.caller.userId)
    .select(RUN_COLUMNS)
    .maybeSingle();
  if (error) console.error('[helper-agent] restore failed:', error.message);
  if (!data) throw new Refusal('This conversation is not one of yours.', 404, 'NOT_FOUND');
  const run = recordFrom(data as Json);
  if (run.status === 'stopped' && run.steps.some((s) => s.state === 'running' || s.state === 'waiting')) {
    markStopped(run);
    await admin.from('helper_runs').update({ steps: run.steps, working_until: null }).eq('id', run.id).eq('status', 'stopped');
  }
  return { run: viewOf(run), thread: threadSummary({ ...run, turns: run.turns }) };
}

// ---------- router ----------

serve(async (req) => {
  const pre = handlePreflight(req);
  if (pre) return pre;
  const cors = corsHeadersFor(req.headers.get('Origin') ?? req.headers.get('origin') ?? undefined);
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

  if (req.method !== 'POST') return json({ error: 'Method not allowed', error_code: 'METHOD' }, 405);

  try {
    let body: Json = {};
    try {
      body = (await req.json()) as Json;
    } catch {
      body = {};
    }
    const action = typeof body.action === 'string' ? body.action : null;

    const caller = await callerFromRequest(req, admin);
    if (!caller) return json({ error: 'Sign in first.', error_code: 'SIGN_IN' }, 401);
    if (caller.memberships.length === 0) {
      return json({ error: 'This account is not an active member of a workspace.', error_code: 'NO_WORKSPACE' }, 403);
    }
    const membership = caller.memberships.find((m) => m.talent_pool) ?? null;
    if (!membership) return json({ error: TALENT_POOL_REFUSED, error_code: 'TALENT_POOL' }, 403);
    const ctx: Ctx = {
      caller,
      tenantId: membership.tenant_id,
      organizationId: membership.organization_id,
      user: userClient(req.headers.get('Authorization') ?? ''),
      authHeader: req.headers.get('Authorization') ?? '',
    };

    switch (action) {
      case 'start': return json(await handleStart(ctx, body));
      case 'message': return json(await handleMessage(ctx, body));
      case 'step': return json(await handleStep(ctx, body));
      case 'note': return json(await handleNote(ctx, body));
      case 'save_reserve': return json(await handleSaveReserve(ctx, body));
      case 'check': return json(await handleCheck(ctx, body));
      case 'undo': return json(await handleUndo(ctx, body));
      case 'stop': return json(await handleStop(ctx, body));
      case 'get': return json(await handleGet(ctx, body));
      case 'list': return json(await handleList(ctx));
      case 'remove': return json(await handleRemove(ctx, body));
      case 'restore': return json(await handleRestore(ctx, body));
      default:
        return json({ error: 'Unknown action', error_code: 'BAD_REQUEST' }, 400);
    }
  } catch (err) {
    if (err instanceof Refusal) return json({ error: err.message, error_code: err.code }, err.status);
    console.error('[helper-agent] failed:', err);
    return json({ error: 'Something went wrong on Gio\'s side.', error_code: 'FAILED' }, 500);
  }
});

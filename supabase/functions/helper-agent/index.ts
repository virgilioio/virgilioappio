// helper-agent (Gio Helper, phase 3a, 2026-12-18)
//
// "Let Gio work": the side panel hands Gio a goal ("Add them to the right job",
// "Find five people like this one and add the best to the Head of Design job")
// and Gio carries it out step by step with Claude and the panel's own tools.
//
// One request is one stretch of work (STEP_BUDGET_MS, ROUNDS_PER_STEP): the
// server appends what the panel answered, asks the model, runs the tools it
// called, and hands back at a question for the recruiter (ask_user), at the
// final report, or when the stretch's budget is spent (then the panel calls
// again while `continue` is true). The whole run lives in helper_runs: the
// transcript, the steps the panel shows, the permissions a yes gave, usage.
//
//   start   { goal, context: { person?, linkedin_url?, candidate_id? } }
//   step    { run_id, answer?: { id, yes, text? } }
//   stop    { run_id }
//   get     { run_id }
//   list    today's runs
//
// Who: the signed-in person, talent-pool rule (as chrome-extension-api). Every
// tool that touches Gio goes through chrome-extension-api in the caller's own
// name, so the rules and the words are the panel's own; the two reads that
// need more (open jobs with their ids, Gio Fit dossiers) run under RLS here.
// The gates (credits, the sixth add) are enforced here, never by the model.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
import Anthropic from 'npm:@anthropic-ai/sdk';
import { handlePreflight, corsHeadersFor } from "../_shared/cors.ts";
import { callerFromRequest, type Caller, TALENT_POOL_REFUSED } from "../_shared/caller.ts";
import { normalizeLinkedinUrl, shapePerson, type LinkedinPerson } from "../_shared/linkedinProfile.ts";
import { type AskDossier, dossierBlock } from "../_shared/helperGio.ts";
import {
  AGENT_EFFORT, AGENT_MAX_OUTPUT, AGENT_MODEL, AGENT_TOOLS, EMPTY_USAGE, GOAL_MAX, LEASE_MS, ROUNDS_PER_STEP, RUNS_PER_DAY, STEP_BUDGET_MS,
  addUsage, agentSystemPrompt, answerResult, askFromInput, gateFor, goalMessage, lookupErrorWords, overCap, reportFrom, runView, shouldContinue,
  spendPermission, stepDetail, stepLabel, toolResultText, toolUses,
  type AgentContext, type AgentJob, type HeldResult, type Names, type Pending, type Permission, type RunRow, type RunStatus, type Step, type Usage,
} from "../_shared/helperAgent.ts";

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ?? '';
const ANTHROPIC_API_KEY = Deno.env.get('ANTHROPIC_API_KEY');
const MODEL_TIMEOUT_MS = 100_000;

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
  messages: unknown[];
  steps: Step[];
  pending: Pending | null;
  permissions: Permission[];
  usage: Usage;
}

function recordFrom(row: Json): RunRecord {
  return {
    id: String(row.id),
    tenant_id: String(row.tenant_id),
    user_id: String(row.user_id),
    goal: String(row.goal ?? ''),
    status: (row.status as RunStatus) ?? 'running',
    context: (row.context && typeof row.context === 'object' ? row.context : {}) as Json,
    messages: Array.isArray(row.messages) ? row.messages : [],
    steps: Array.isArray(row.steps) ? (row.steps as Step[]) : [],
    pending: row.pending && typeof row.pending === 'object' ? (row.pending as Pending) : null,
    permissions: Array.isArray(row.permissions) ? (row.permissions as Permission[]) : [],
    usage: { ...EMPTY_USAGE, ...((row.usage && typeof row.usage === 'object' ? row.usage : {}) as Partial<Usage>) },
    report: (row.report as string | null) ?? null,
    error: (row.error as string | null) ?? null,
    created_at: String(row.created_at),
    finished_at: (row.finished_at as string | null) ?? null,
  };
}

const RUN_COLUMNS = 'id, tenant_id, user_id, goal, status, context, messages, steps, pending, permissions, usage, report, error, created_at, finished_at, working_until';

async function loadRun(ctx: Ctx, runId: string): Promise<RunRecord> {
  const { data } = await admin.from('helper_runs').select(RUN_COLUMNS).eq('id', runId).eq('user_id', ctx.caller.userId).maybeSingle();
  if (!data) throw new Refusal('This run is not one of yours.', 404, 'NOT_FOUND');
  return recordFrom(data as Json);
}

/** Takes the lease on a run so one server call at a time drives it. */
async function claimRun(ctx: Ctx, runId: string): Promise<RunRecord | null> {
  const { data } = await admin
    .from('helper_runs')
    .update({ working_until: new Date(Date.now() + LEASE_MS).toISOString() })
    .eq('id', runId)
    .eq('user_id', ctx.caller.userId)
    .in('status', ['running', 'waiting'])
    .or(`working_until.is.null,working_until.lt.${nowIso()}`)
    .select(RUN_COLUMNS)
    .maybeSingle();
  return data ? recordFrom(data as Json) : null;
}

function markStopped(run: RunRecord) {
  run.status = 'stopped';
  run.pending = null;
  run.steps = run.steps.map((s) => (s.state === 'running' || s.state === 'waiting' ? { ...s, state: 'failed', detail: 'Stopped' } : s));
}

async function saveRun(run: RunRecord, release = false) {
  const terminal = run.status === 'done' || run.status === 'stopped' || run.status === 'failed';
  // A Stop that landed meanwhile stands: a working stretch never writes over it.
  let q = admin
    .from('helper_runs')
    .update({
      status: run.status,
      messages: run.messages,
      steps: run.steps,
      pending: run.pending,
      permissions: run.permissions,
      usage: run.usage,
      report: run.report,
      error: run.error,
      finished_at: terminal ? (run.finished_at ?? nowIso()) : null,
      ...(release || terminal ? { working_until: null } : {}),
    })
    .eq('id', run.id);
  if (!terminal) q = q.neq('status', 'stopped');
  const { error } = await q;
  if (error) console.error('[helper-agent] save failed:', error.message);
}

function pushStep(run: RunRecord, step: Omit<Step, 'id' | 'at'> & { id?: string }): Step {
  const s: Step = { id: step.id ?? newId(), kind: step.kind, label: step.label, detail: step.detail, state: step.state, at: nowIso() };
  run.steps = [...run.steps, s];
  return s;
}

function setStep(run: RunRecord, id: string, patch: Partial<Step>) {
  run.steps = run.steps.map((s) => (s.id === id ? { ...s, ...patch } : s));
}

// ---------- tools ----------

interface ToolOutcome {
  data: Json;
  error: boolean;
}

function namesFor(run: RunRecord): Names {
  const person = (run.context.person as LinkedinPerson | null | undefined)?.name ?? null;
  const jobs: Record<string, string> = {};
  for (const j of (Array.isArray(run.context.jobs) ? run.context.jobs : []) as Array<{ id: string; title: string }>) jobs[j.id] = j.title;
  return { person, jobs };
}

/** The person on the page, as the panel read it, for an add. */
function profilePerson(run: RunRecord): Json | null {
  const p = run.context.person as LinkedinPerson | null | undefined;
  return p && p.name ? (p as unknown as Json) : null;
}

/** Someone already in Gio, as chrome-extension-api's add takes a person (it matches them back to their record). */
function candidatePerson(c: CandidateLite | null): Json | null {
  if (!c || !c.name) return null;
  return { name: c.name, email: c.email, phone: c.phone, linkedin_url: c.linkedin_url, current_title: c.title, current_company: c.company };
}

async function runTool(ctx: Ctx, run: RunRecord, name: string, input: Json, names: Names): Promise<ToolOutcome> {
  const gate = gateFor(name, input, { usage: run.usage, permissions: run.permissions });
  if (!gate.ok) return { data: { refused: 'permission_needed', permission: gate.permission, how: gate.why }, error: false };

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
      const person = input.who === 'profile' ? profilePerson(run) : candidatePerson(candidate);
      if (!person) return { data: { error: 'There is no profile on the page to add; look the person up or search for them first.' }, error: true };
      const target = input.target === 'job'
        ? { kind: 'job', job_id: input.job_id, stage_id: typeof input.stage_id === 'string' ? input.stage_id : null }
        : { kind: 'pool' };
      if (target.kind === 'job' && typeof target.job_id !== 'string') return { data: { error: 'job_id is needed for target "job".' }, error: true };
      const r = await callApi(ctx, 'add', { person, target });
      if (!r.ok) return { data: r.data, error: true };
      run.usage = { ...run.usage, adds: run.usage.adds + 1 };
      if (gate.permission) run.permissions = spendPermission(run.permissions, gate.permission.id);
      const c = liteCandidate(r.data.candidate as Json | undefined);
      return { data: { candidate_action: r.data.candidate_action, association: r.data.association ?? null, candidate: c }, error: false };
    }
    case 'find_people': {
      const body: Json = input.mode === 'prompt'
        ? { mode: 'prompt', prompt: input.prompt }
        : { mode: 'similar', ...(typeof input.candidate_id === 'string' ? { candidate_id: input.candidate_id } : { person: run.context.person ?? undefined }) };
      const created = await callApi(ctx, 'find_create', body);
      if (!created.ok) return { data: created.data, error: true };
      const ran = await callApi(ctx, 'find_run', { project_id: created.data.project_id }, 145_000);
      if (!ran.ok) return { data: { ...ran.data, url: created.data.url }, error: true };
      const rows = (Array.isArray(ran.data.rows) ? (ran.data.rows as Json[]) : []).slice(0, 10).map((r) => ({
        name: r.name, title: r.title, company: r.company, location: r.location, lane: r.lane,
        candidate_id: r.candidate_id ?? null, linkedin_url: r.linkedin_url ?? null, match_score: r.match_score ?? null,
      }));
      return { data: { name: created.data.name, url: created.data.url, criteria: created.data.criteria, counts: ran.data.counts, rows }, error: false };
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
    default:
      return { data: { error: `Unknown tool ${name}.` }, error: true };
  }
}

// ---------- the model ----------

function anthropic(): Anthropic {
  if (!ANTHROPIC_API_KEY) throw new Refusal('Let Gio work is not set up yet.', 500, 'NOT_CONFIGURED');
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
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: AGENT_EFFORT },
    system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
    tools,
    messages: withCacheMark(messages),
  };
  return await client.beta.messages.create(params);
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
    today: new Date().toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' }),
    userName: ((profile.data ?? {}) as { full_name?: string | null }).full_name ?? null,
  };
}

/** One stretch of work on a run; the run is saved as it goes and released at the end. */
async function agentStep(ctx: Ctx, run: RunRecord, answer: { yes: boolean; text: string | null } | null) {
  const names = namesFor(run);

  if (run.pending && run.pending.kind === 'ask') {
    if (!answer) {
      await saveRun(run, true);
      return { run: runView(run), continue: false };
    }
    const at = nowIso();
    const { content, permission } = answerResult(run.pending, answer, `perm_${newId().slice(0, 8)}`, at);
    if (permission) run.permissions = [...run.permissions, permission];
    setStep(run, run.pending.id, { state: 'answered', detail: answer.yes ? (answer.text ? `Yes: ${answer.text.slice(0, 200)}` : 'Yes') : answer.text ? `No: ${answer.text.slice(0, 200)}` : 'No' });
    run.messages = [...run.messages, { role: 'user', content: [...run.pending.held, { type: 'tool_result', tool_use_id: run.pending.id, content }] }];
    run.pending = null;
    run.status = 'running';
    await saveRun(run);
  } else if (run.pending) {
    // Browser steps arrive in phase 3b; until then nothing waits on the panel this way.
    run.pending = null;
    run.status = 'running';
  }

  const client = anthropic();
  const system = agentSystemPrompt(await buildContext(ctx, run));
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
      run.error = 'Gio reached this run\'s limit before finishing. The steps above are what it did.';
      break;
    }
    rounds += 1;

    // deno-lint-ignore no-explicit-any
    let response: any;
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
      run.error = 'Gio could not help with this goal.';
      break;
    }
    if (response.stop_reason === 'max_tokens') {
      run.status = 'failed';
      run.error = 'Gio\'s answer was cut off. Try a smaller goal.';
      break;
    }
    const uses = toolUses(response.content);
    if (!uses.length) {
      if (response.stop_reason === 'pause_turn') {
        await saveRun(run);
        continue;
      }
      run.report = reportFrom(response.content) || 'Done.';
      run.status = 'done';
      pushStep(run, { kind: 'report', label: 'Reported', detail: null, state: 'done' });
      break;
    }

    const results: HeldResult[] = [];
    let ask: { id: string; input: Json } | null = null;
    for (const u of uses) {
      if (u.name === 'ask_user') {
        ask = ask ?? { id: u.id, input: u.input };
        if (ask.id !== u.id) results.push({ type: 'tool_result', tool_use_id: u.id, content: JSON.stringify({ error: 'One question at a time; ask this after the first is answered.' }), is_error: true });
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
      setStep(run, step.id, { state: outcome.error ? 'failed' : 'done', detail });
      results.push({ type: 'tool_result', tool_use_id: u.id, content: toolResultText(outcome.data), ...(outcome.error ? { is_error: true } : {}) });
    }
    if (ask) {
      const q = askFromInput(ask.input);
      pushStep(run, { id: ask.id, kind: 'ask', label: q.question, detail: q.detail, state: 'waiting' });
      run.pending = { kind: 'ask', id: ask.id, question: q.question, detail: q.detail, permission: q.permission, count: q.count, held: results };
      run.status = 'waiting';
      break;
    }
    run.messages = [...run.messages, { role: 'user', content: results }];
    await saveRun(run);
  }

  await saveRun(run, true);
  return { run: runView(run), continue: shouldContinue(run.status, run.pending) };
}

// ---------- actions ----------

async function handleStart(ctx: Ctx, body: Json) {
  const goal = typeof body.goal === 'string' ? body.goal.trim().slice(0, GOAL_MAX) : '';
  if (goal.length < 3) throw new Refusal('Tell Gio what to do first.', 400, 'BAD_REQUEST');
  const { data: today } = await admin.rpc('helper_runs_today', { _user: ctx.caller.userId });
  if (typeof today === 'number' && today >= RUNS_PER_DAY) {
    throw new Refusal(`You have started ${RUNS_PER_DAY} runs today. Gio can take more tomorrow.`, 429, 'DAILY_CAP');
  }
  const raw = (body.context ?? {}) as Json;
  const person = raw.person ? shapePerson(raw.person, (raw.person as Json).linkedin_url as string | undefined) : null;
  const linkedin_url = normalizeLinkedinUrl(typeof raw.linkedin_url === 'string' ? raw.linkedin_url : person?.linkedin_url ?? null);
  let inGio: CandidateLite | null = null;
  if (typeof raw.candidate_id === 'string') {
    const r = await callApi(ctx, 'lookup', { candidate_id: raw.candidate_id });
    if (r.ok) inGio = liteCandidate(r.data.candidate as Json | undefined);
  } else if (linkedin_url || person?.email) {
    const r = await callApi(ctx, 'lookup', { linkedin_url, email: person?.email ?? null, name: person?.name ?? null, company: person?.current_company ?? null });
    if (r.ok && r.data.exists === true) inGio = liteCandidate(r.data.candidate as Json | undefined);
  }
  const context: Json = {
    person: person && person.name ? person : null,
    linkedin_url,
    in_gio: inGio,
    page: typeof raw.page === 'string' ? raw.page.slice(0, 40) : null,
  };
  const { data, error } = await admin
    .from('helper_runs')
    .insert({
      tenant_id: ctx.tenantId,
      user_id: ctx.caller.userId,
      goal,
      context,
      messages: [{ role: 'user', content: [{ type: 'text', text: goalMessage(goal) }] }],
      working_until: new Date(Date.now() + LEASE_MS).toISOString(),
    })
    .select(RUN_COLUMNS)
    .single();
  if (error || !data) {
    console.error('[helper-agent] insert failed:', error?.message);
    throw new Refusal('Gio could not start. Try again.', 500, 'FAILED');
  }
  return await agentStep(ctx, recordFrom(data as Json), null);
}

async function handleStep(ctx: Ctx, body: Json) {
  const runId = typeof body.run_id === 'string' ? body.run_id : null;
  if (!runId) throw new Refusal('run_id is needed.', 400, 'BAD_REQUEST');
  const raw = body.answer && typeof body.answer === 'object' ? (body.answer as Json) : null;
  const answer = raw && typeof raw.yes === 'boolean' ? { yes: raw.yes, text: typeof raw.text === 'string' ? raw.text : null } : null;
  const run = await claimRun(ctx, runId);
  if (!run) {
    const existing = await loadRun(ctx, runId);
    if (existing.status === 'running' || existing.status === 'waiting') throw new Refusal('Gio is still working on this run.', 409, 'BUSY');
    return { run: runView(existing), continue: false };
  }
  if (answer && (!run.pending || run.pending.kind !== 'ask' || (typeof raw?.id === 'string' && raw.id !== run.pending.id))) {
    await saveRun(run, true);
    throw new Refusal('That question is not waiting any more.', 409, 'NOT_WAITING');
  }
  return await agentStep(ctx, run, answer);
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
  return { run: runView(run), continue: false };
}

async function handleGet(ctx: Ctx, body: Json) {
  const runId = typeof body.run_id === 'string' ? body.run_id : null;
  if (!runId) throw new Refusal('run_id is needed.', 400, 'BAD_REQUEST');
  const run = await loadRun(ctx, runId);
  return { run: runView(run), continue: false };
}

async function handleList(ctx: Ctx) {
  const { data } = await admin
    .from('helper_runs')
    .select(RUN_COLUMNS)
    .eq('user_id', ctx.caller.userId)
    .order('created_at', { ascending: false })
    .limit(RUNS_PER_DAY);
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' });
  const runs = ((data ?? []) as Json[])
    .map((r) => recordFrom(r))
    .filter((r) => new Date(r.created_at).toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' }) === today)
    .map((r) => runView(r));
  return { runs, left: Math.max(0, RUNS_PER_DAY - runs.length) };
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
      case 'step': return json(await handleStep(ctx, body));
      case 'stop': return json(await handleStop(ctx, body));
      case 'get': return json(await handleGet(ctx, body));
      case 'list': return json(await handleList(ctx));
      default:
        return json({ error: 'Unknown action', error_code: 'BAD_REQUEST' }, 400);
    }
  } catch (err) {
    if (err instanceof Refusal) return json({ error: err.message, error_code: err.code }, err.status);
    console.error('[helper-agent] failed:', err);
    return json({ error: 'Something went wrong on Gio\'s side.', error_code: 'FAILED' }, 500);
  }
});

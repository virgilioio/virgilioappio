// chrome-extension-api (Gio for Chrome, phase 1, 2026-12-17)
//
// Everything the side panel asks Gio, in one function:
//   me               who is signed in and which workspace they work in
//   read_profile     the visible text of a LinkedIn profile -> a structured person
//   lookup           is this person already in Gio, in which jobs, with what Gio Fit
//   lookup_many      which people on a list are already in Gio, and already in its job (1.3.6)
//   jobs / stages    open jobs the caller can see, and a job's plan
//   add              put the person (or a candidate by id) in the talent pool or a job (and queue Gio Fit);
//                    with resume (LinkedIn's Save to PDF) the PDF becomes their resume when they have none
//   resume           save a PDF as the candidate's resume; Gio re-reads and re-scores
//   contact_details  find their email, title, history or phone for credits
//   ask              Gio answers about the person on screen (phase 2, 2026-12-18)
//   find_create      a Find search for a job (the job's own criteria), from the profile (people like this one) or a prompt
//   find_run         run it and hand the panel the first rows and the Find page link
//   find_link        file a search under a job afterwards (the job the recruiter chose)
//
// Who: the signed-in person (their own token, callerFromRequest), with the talent
// pool rule (talentPoolFor). Reads that should follow what they can see in Gio
// (jobs, stages, associations, candidates) go through a client in their name
// under RLS; writes go through the service role after those checks, as the
// app's own paths do (find_candidate_matches, apply_candidate_update,
// job_entry_stage, fit_analysis_queue, enrich-candidate-profile, enrich-by-linkedin).
//
// The older chrome-api-gateway stays for the retired LinkedIn Companion.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
import { handlePreflight, corsHeadersFor } from "../_shared/cors.ts";
import { callerFromRequest, type Caller, TALENT_POOL_REFUSED } from "../_shared/caller.ts";
import { findExistingCandidate } from "../_shared/matchCandidate.ts";
import { applyCandidateUpdate } from "../_shared/candidateUpdate.ts";
import { openaiFetch } from "../_shared/openaiFetch.ts";
import { AI_MODELS } from "../_shared/aiModels.ts";
import { appliedFromRows, approvedCriteria, criteriaKey, criteriaRowsFrom, personKey, reasonOf, type CriterionCheck } from "../_shared/sourcingChecks.ts";
import {
  PERSON_SYSTEM_PROMPT, PERSON_TOOL, candidateFieldsFrom, normalizeLinkedinUrl,
  shapePerson, trimPageText, workRowsFrom, type LinkedinPerson,
} from "../_shared/linkedinProfile.ts";
import {
  ASK_HISTORY_TURNS, askContext, askSystemPrompt, criteriaFromSpec, placesOf, similarSeed, summarizeFind,
  type AskDossier, type AskJob,
} from "../_shared/helperGio.ts";

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ?? '';
const OPENAI_API_KEY = Deno.env.get('OPENAI_API_KEY');
const RESUME_MAX_BYTES = 15 * 1024 * 1024;
const APP_URL = (Deno.env.get('APP_URL') || 'https://app.gogio.io').replace(/\/+$/, '');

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
  /** Reads in the caller's own name, under RLS. */
  user: SupabaseClient;
  authHeader: string;
}

function userClient(authHeader: string): SupabaseClient {
  return createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

// ---------- me ----------

// The panel's account menu reads the same things the ATS's own menu does:
// who you are, the workspace and your role in it, your booking link and the
// credits left this cycle (apollo_credit_status, as useSourcingCredits).
async function handleMe(ctx: Ctx) {
  const [{ data: tenant }, { data: profile }, { data: { user } }, { data: member }, { data: booking }, { data: credits }] = await Promise.all([
    admin.from('tenants').select('id, name').eq('id', ctx.tenantId).maybeSingle(),
    admin.from('profiles').select('full_name, avatar_url').eq('id', ctx.caller.userId).maybeSingle(),
    admin.auth.admin.getUserById(ctx.caller.userId),
    admin.from('members').select('system_role, user_type').eq('user_id', ctx.caller.userId).eq('tenant_id', ctx.tenantId).eq('user_status', 'active').limit(1).maybeSingle(),
    admin.from('booking_configurations').select('short_code').eq('user_id', ctx.caller.userId).order('created_at', { ascending: true }).limit(1).maybeSingle(),
    admin.rpc('apollo_credit_status', { p_tenant: ctx.tenantId }),
  ]);
  const m = (member ?? {}) as { system_role?: string | null; user_type?: string | null };
  const role = ctx.caller.platformAdmin || m.user_type === 'platform_admin'
    ? 'Platform admin'
    : m.user_type === 'workspace_owner'
      ? 'Owner'
      : m.system_role === 'admin'
        ? 'Admin'
        : m.user_type === 'external'
          ? 'External'
          : 'Member';
  const code = (booking as { short_code?: string | null } | null)?.short_code ?? null;
  const st = (Array.isArray(credits) ? credits[0] : credits) as { configured?: boolean; monthly_credits?: number; used?: number } | null;
  const creditsLeft = st?.configured ? Math.max(0, (st.monthly_credits ?? 0) - (st.used ?? 0)) : null;
  const p = (profile ?? {}) as { full_name?: string | null; avatar_url?: string | null };
  return {
    user_id: ctx.caller.userId,
    email: user?.email ?? null,
    full_name: p.full_name ?? null,
    avatar_url: p.avatar_url ?? null,
    role,
    tenant_id: ctx.tenantId,
    tenant_name: (tenant as { name?: string } | null)?.name ?? null,
    booking_url: code ? `${APP_URL}/schedule/${code}` : null,
    credits_left: creditsLeft,
  };
}

// ---------- read_profile ----------

async function handleReadProfile(body: Json) {
  const url = normalizeLinkedinUrl(typeof body.url === 'string' ? body.url : null);
  const text = trimPageText(typeof body.text === 'string' ? body.text : '');
  if (!url) throw new Refusal('This is not a LinkedIn profile page.', 400, 'NOT_A_PROFILE');
  if (text.length < 40) throw new Refusal('The page has no text to read yet. Scroll to the top of the profile and try again.', 400, 'NO_TEXT');
  if (!OPENAI_API_KEY) throw new Refusal('Reading profiles is not set up.', 500, 'NOT_CONFIGURED');

  const title = typeof body.title === 'string' ? body.title.slice(0, 200) : '';
  const resp = await openaiFetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: AI_MODELS.extraction,
      temperature: 0,
      messages: [
        { role: 'system', content: PERSON_SYSTEM_PROMPT },
        { role: 'user', content: `Profile address: ${url}\nPage title: ${title}\n\nVisible text:\n${text}` },
      ],
      tools: [PERSON_TOOL],
      tool_choice: { type: 'function', function: { name: 'read_linkedin_profile' } },
      max_tokens: 3000,
    }),
  }, 'chrome-extension-api/read_profile', { timeoutMs: 40_000 });
  if (!resp.ok) {
    console.error('[chrome-extension-api] read_profile model error:', resp.status, (await resp.text()).slice(0, 300));
    throw new Refusal('Gio could not read this profile. Try again.', 502, 'READ_FAILED');
  }
  const data = await resp.json();
  const args = data?.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments;
  let raw: unknown = null;
  try {
    raw = typeof args === 'string' ? JSON.parse(args) : args;
  } catch {
    raw = null;
  }
  if (!raw) throw new Refusal('Gio could not read this profile. Try again.', 502, 'READ_FAILED');
  const person = shapePerson(raw, url);
  if (!person.name) throw new Refusal('Gio could not find a name on this page. Open the profile itself and try again.', 422, 'NO_NAME');
  return { person };
}

// ---------- lookup ----------

interface JobLine {
  association_id: string;
  job_id: string;
  job_title: string;
  job_code: string | null;
  job_status: string | null;
  stage_name: string | null;
  status: string | null;
  fit_score: number | null;
  fit_at: string | null;
  fit_state: 'queued' | 'scored' | 'none';
}

async function jobLines(ctx: Ctx, candidateId: string): Promise<JobLine[]> {
  // The caller's own view: jobs they can't see don't show.
  const { data: rows } = await ctx.user
    .from('job_candidate_associations')
    .select(`
      id, job_id, status, current_stage_id, ai_fit_score, ai_fit_generated_at,
      jobs!inner ( id, title, job_code, status ),
      job_hiring_stages ( id, custom_stage_name, job_stages ( stage_name ) )
    `)
    .eq('candidate_id', candidateId);
  // deno-lint-ignore no-explicit-any
  const list = (rows ?? []) as any[];
  if (!list.length) return [];
  const { data: queued } = await admin
    .from('fit_analysis_queue')
    .select('association_id, status')
    .in('association_id', list.map((a) => a.id))
    .in('status', ['pending', 'processing', 'waiting']);
  const queuedIds = new Set(((queued ?? []) as Array<{ association_id: string }>).map((q) => q.association_id));
  const order = (s: string | null) => (s === 'active' ? 0 : s === 'offer' ? 1 : s === 'hired' ? 2 : 3);
  return list
    .map((a): JobLine => ({
      association_id: a.id,
      job_id: a.job_id,
      job_title: a.jobs?.title ?? 'Untitled job',
      job_code: a.jobs?.job_code ?? null,
      job_status: a.jobs?.status ?? null,
      stage_name: a.job_hiring_stages?.custom_stage_name || a.job_hiring_stages?.job_stages?.stage_name || null,
      status: a.status ?? null,
      fit_score: typeof a.ai_fit_score === 'number' ? Math.round(a.ai_fit_score) : null,
      fit_at: a.ai_fit_generated_at ?? null,
      fit_state: queuedIds.has(a.id) ? 'queued' : typeof a.ai_fit_score === 'number' ? 'scored' : 'none',
    }))
    .sort((x, y) => order(x.status) - order(y.status));
}

async function candidateView(ctx: Ctx, candidateId: string) {
  const { data: c } = await ctx.user
    .from('candidates')
    .select('id, candidate_name, email, phone, linkedin_url, role_current, current_job_title, company_current, location_city, location_country, apollo_id, apollo_collected_at, enrichment_status')
    .eq('id', candidateId)
    .is('deleted_at', null)
    .maybeSingle();
  if (!c) return null;
  const [{ data: resume }, { data: allowed }, jobs] = await Promise.all([
    admin.from('candidate_attachments').select('id, file_name, created_at').eq('candidate_id', candidateId).eq('is_resume', true)
      .order('created_at', { ascending: false }).limit(1).maybeSingle(),
    admin.rpc('contact_lookup_allowed', { _user: ctx.caller.userId, _candidate: candidateId }),
    jobLines(ctx, candidateId),
  ]);
  // deno-lint-ignore no-explicit-any
  const row = c as any;
  return {
    id: row.id,
    name: row.candidate_name,
    email: row.email,
    phone: row.phone,
    linkedin_url: row.linkedin_url,
    title: row.current_job_title ?? row.role_current ?? null,
    company: row.company_current ?? null,
    location: [row.location_city, row.location_country].filter(Boolean).join(', ') || null,
    apollo_collected_at: row.apollo_collected_at ?? null,
    has_provider_id: !!row.apollo_id,
    enrichment_status: row.enrichment_status ?? null,
    resume: resume ? { id: (resume as { id: string }).id, file_name: (resume as { file_name: string }).file_name, at: (resume as { created_at: string }).created_at } : null,
    can_find_contact_details: allowed === true,
    jobs,
    url: jobs.length ? `/jobs/${jobs[0].job_id}/candidates/${row.id}` : `/candidates/${row.id}`,
  };
}

async function handleLookup(ctx: Ctx, body: Json) {
  const candidateId = typeof body.candidate_id === 'string' ? body.candidate_id : null;
  if (candidateId) {
    const candidate = await candidateView(ctx, candidateId);
    return candidate ? { exists: true, candidate } : { exists: false };
  }
  const linkedin_url = normalizeLinkedinUrl(typeof body.linkedin_url === 'string' ? body.linkedin_url : null);
  const email = typeof body.email === 'string' && body.email ? body.email : null;
  const name = typeof body.name === 'string' && body.name ? body.name : null;
  const company = typeof body.company === 'string' && body.company ? body.company : null;
  if (!linkedin_url && !email) throw new Refusal('A LinkedIn address or an email is needed.', 400, 'BAD_REQUEST');
  const match = await findExistingCandidate(admin, ctx.tenantId, {
    candidate_name: name, email, linkedin_url, company_current: company,
  });
  if (!match) return { exists: false };
  const candidate = await candidateView(ctx, match.id);
  // A match the caller can't see in Gio reads as not in Gio for them: nothing to open.
  return candidate ? { exists: true, candidate, reasons: match.reasons } : { exists: false };
}

/** At most this many people in one lookup_many (a list card holds 50). */
const LOOKUP_MANY_MAX = 50;

/**
 * lookup_many (1.3.6, 2026-12-19): which people on a list Gio read off LinkedIn are already in
 * Gio, by the same strong match as lookup, and whether they are already in the list's job.
 * A match the caller can't see in Gio reads as not in Gio for them, as in lookup.
 */
async function handleLookupMany(ctx: Ctx, body: Json) {
  const raw = Array.isArray(body.people) ? (body.people as Json[]).slice(0, LOOKUP_MANY_MAX) : [];
  const jobId = typeof body.job_id === 'string' && body.job_id ? body.job_id : null;
  const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
  const people = raw.map((p) => ({
    key: str(p?.key),
    linkedin_url: normalizeLinkedinUrl(str(p?.linkedin_url)),
    email: str(p?.email),
    name: str(p?.name),
    company: str(p?.company),
  }));
  const matched: Array<string | null> = new Array(people.length).fill(null);
  let next = 0;
  const worker = async () => {
    while (next < people.length) {
      const i = next++;
      const p = people[i];
      if (!p.key || (!p.linkedin_url && !p.email)) continue;
      const match = await findExistingCandidate(admin, ctx.tenantId, {
        candidate_name: p.name, email: p.email, linkedin_url: p.linkedin_url, company_current: p.company,
      });
      matched[i] = match?.id ?? null;
    }
  };
  await Promise.all(Array.from({ length: Math.min(8, people.length) }, worker));
  const ids = [...new Set(matched.filter((x): x is string => !!x))];
  if (!ids.length) return { people: [] };
  const [{ data: seen }, inJob] = await Promise.all([
    ctx.user.from('candidates').select('id').in('id', ids).is('deleted_at', null),
    jobId
      ? ctx.user.from('job_candidate_associations').select('candidate_id, status').eq('job_id', jobId).in('candidate_id', ids)
      : Promise.resolve({ data: [] as Array<{ candidate_id: string; status: string | null }> }),
  ]);
  const visible = new Set(((seen ?? []) as Array<{ id: string }>).map((c) => c.id));
  const inThisJob = new Map(((inJob.data ?? []) as Array<{ candidate_id: string; status: string | null }>).map((a) => [a.candidate_id, a.status ?? null]));
  const out: Array<{ key: string; candidate_id: string; in_job: boolean; job_status: string | null }> = [];
  people.forEach((p, i) => {
    const id = matched[i];
    if (!p.key || !id || !visible.has(id)) return;
    out.push({ key: p.key, candidate_id: id, in_job: inThisJob.has(id), job_status: inThisJob.get(id) ?? null });
  });
  return { people: out };
}

// ---------- jobs / stages ----------

async function handleJobs(ctx: Ctx) {
  const { data, error } = await ctx.user
    .from('jobs')
    .select('id, title, job_code, status, updated_at, organizations ( name )')
    .eq('status', 'open')
    .is('deleted_at', null)
    .order('updated_at', { ascending: false })
    .limit(300);
  if (error) throw new Refusal('Gio could not list your jobs.', 500, 'FAILED');
  // deno-lint-ignore no-explicit-any
  const rows = (data ?? []) as any[];
  const ids = rows.map((j) => j.id);
  const { data: settings } = ids.length
    ? await admin.from('job_settings').select('job_id, auto_score').in('job_id', ids)
    : { data: [] };
  const scoring = new Map(((settings ?? []) as Array<{ job_id: string; auto_score: boolean }>).map((s) => [s.job_id, s.auto_score !== false]));
  return {
    jobs: rows.map((j) => ({
      id: j.id,
      title: j.title,
      job_code: j.job_code ?? null,
      client: j.organizations?.name ?? null,
      scoring: scoring.get(j.id) ?? true,
    })),
  };
}

async function visibleJob(ctx: Ctx, jobId: string) {
  const { data: job } = await ctx.user.from('jobs').select('id, title, status, tenant_id').eq('id', jobId).is('deleted_at', null).maybeSingle();
  if (!job) throw new Refusal('This job is not one you can open.', 404, 'NOT_FOUND');
  const { data: ok } = await ctx.user.rpc('can_access_job_pipeline', { p_job_id: jobId });
  if (ok !== true) throw new Refusal('You can see this job but not its pipeline, so you cannot add people to it.', 403, 'NOT_ALLOWED');
  return job as { id: string; title: string; status: string; tenant_id: string | null };
}

async function handleStages(ctx: Ctx, body: Json) {
  const jobId = typeof body.job_id === 'string' ? body.job_id : null;
  if (!jobId) throw new Refusal('job_id is needed.', 400, 'BAD_REQUEST');
  await visibleJob(ctx, jobId);
  const [{ data: rows }, { data: entry }] = await Promise.all([
    admin.from('job_hiring_stages')
      .select('id, position, custom_stage_name, job_stages!job_hiring_stages_stage_id_fkey ( stage_name, stage_type )')
      .eq('job_id', jobId).is('removed_at', null).order('position'),
    admin.rpc('job_entry_stage', { p_job: jobId }),
  ]);
  // deno-lint-ignore no-explicit-any
  const stages = ((rows ?? []) as any[]).map((s) => ({
    id: s.id,
    name: s.custom_stage_name || s.job_stages?.stage_name || 'Stage',
    type: s.job_stages?.stage_type ?? null,
    position: s.position,
  }));
  return { stages, entry_stage_id: (entry as string | null) ?? stages[0]?.id ?? null };
}

// ---------- add ----------

async function queueGioFit(jobId: string, associationId: string, jobStatus: string): Promise<'queued' | 'off' | 'closed'> {
  if (jobStatus !== 'open') return 'closed';
  const { data: settings } = await admin.from('job_settings').select('auto_score').eq('job_id', jobId).maybeSingle();
  if ((settings as { auto_score?: boolean } | null)?.auto_score === false) return 'off';
  const { error } = await admin.from('fit_analysis_queue').upsert(
    { association_id: associationId, reason: 'initial', priority: 1, status: 'pending', attempts: 0, next_attempt_at: new Date().toISOString(), last_error: null },
    { onConflict: 'association_id' },
  );
  if (error) {
    console.error('[chrome-extension-api] fit queue insert failed:', error.message);
    return 'off';
  }
  const { error: wakeError } = await admin.rpc('fit_queue_wake');
  if (wakeError) console.warn('[chrome-extension-api] fit_queue_wake:', wakeError.message);
  return 'queued';
}

async function handleAdd(ctx: Ctx, body: Json) {
  // Someone already in Gio can be named by id (a list card's Save, 2026-12-18); anyone else comes as a person.
  const fromId = typeof body.candidate_id === 'string' && body.candidate_id ? body.candidate_id : null;
  const person = shapePerson(body.person ?? {}, (body.person as Json | undefined)?.linkedin_url as string | undefined);
  if (!fromId && !person.name) throw new Refusal('Gio needs at least a name to add someone.', 400, 'BAD_REQUEST');
  const target = (body.target ?? {}) as { kind?: string; job_id?: string; stage_id?: string | null };
  const toJob = target.kind === 'job';
  if (toJob && typeof target.job_id !== 'string') throw new Refusal('Pick a job.', 400, 'BAD_REQUEST');
  const job = toJob ? await visibleJob(ctx, target.job_id as string) : null;
  if (job && job.tenant_id && job.tenant_id !== ctx.tenantId) throw new Refusal('This job belongs to another workspace.', 403, 'NOT_ALLOWED');
  // Gio's saves pass the search's criteria first (2026-12-22).
  const checkId = await criteriaGate(ctx, body, job ? job.id : null, fromId ? personKey(null, fromId) : personKey(person.linkedin_url, null));

  // Same person already in Gio? (find_candidate_matches, the one rule.)
  const match = fromId
    ? null
    : await findExistingCandidate(admin, ctx.tenantId, {
      candidate_name: person.name, email: person.email, phone: person.phone,
      linkedin_url: person.linkedin_url, company_current: person.current_company,
    });
  let candidateId: string;
  let candidateAction: 'created' | 'updated';
  if (fromId) {
    const { data: known } = await ctx.user.from('candidates').select('id').eq('id', fromId).is('deleted_at', null).maybeSingle();
    if (!known) throw new Refusal('This candidate is not one you can open.', 404, 'NOT_FOUND');
    candidateId = fromId;
    candidateAction = 'updated';
  } else if (match) {
    candidateId = match.id;
    candidateAction = 'updated';
    // What their profile shows now, through the one path for outside data.
    await applyCandidateUpdate(admin, candidateId, 'extension', candidateFieldsFrom(person), { mode: 'refresh', actor: ctx.caller.userId });
  } else {
    const { data: created, error } = await admin
      .from('candidates')
      .insert({
        candidate_name: person.name,
        email: person.email,
        phone: person.phone,
        linkedin_url: person.linkedin_url,
        company_current: person.current_company,
        role_current: person.current_title,
        current_job_title: person.current_title,
        location_city: person.location_city,
        location_state: person.location_state,
        location_country: person.location_country,
        bio: person.about,
        profile_summary: person.about,
        skills: person.skills.length ? person.skills : null,
        // Gio Helper brought them in (2026-12-19, Allan); the old LinkedIn Companion keeps 'linkedin_extension'.
        source: 'gio_helper',
        organization_id: ctx.organizationId,
        tenant_id: ctx.tenantId,
        created_by: ctx.caller.userId,
        status: 'available',
      })
      .select('id')
      .single();
    if (error || !created) {
      console.error('[chrome-extension-api] candidate insert failed:', error?.message);
      throw new Refusal('Gio could not save this person. Try again.', 500, 'FAILED');
    }
    candidateId = (created as { id: string }).id;
    candidateAction = 'created';
    // Where each value came from, for the profile's provenance (fill mode: nothing to overwrite).
    await applyCandidateUpdate(admin, candidateId, 'extension', candidateFieldsFrom(person), { mode: 'fill', actor: ctx.caller.userId });
  }

  // Their positions, only when Gio has none yet (a resume's history wins).
  const rows = person.name ? workRowsFrom(candidateId, person) : [];
  if (rows.length) {
    const { count } = await admin.from('candidate_work_experience').select('id', { count: 'exact', head: true }).eq('candidate_id', candidateId);
    if ((count ?? 0) === 0) {
      const { error } = await admin.from('candidate_work_experience').insert(rows);
      if (error) console.warn('[chrome-extension-api] work history insert failed:', error.message);
    }
  }
  if (person.skills.length && candidateAction === 'updated') {
    const { data: row } = await admin.from('candidates').select('skills').eq('id', candidateId).maybeSingle();
    const have = (row as { skills?: string[] | null } | null)?.skills ?? [];
    if (!have.length) await admin.from('candidates').update({ skills: person.skills }).eq('id', candidateId);
  }

  // LinkedIn's Save to PDF, when Gio caught it (2026-12-18): the resume only when they have
  // none (a CV someone uploaded is better than LinkedIn's PDF), and then the re-read scores
  // Gio Fit for every job, once, instead of a score on the thin profile first.
  let resume: 'stored' | 'kept' | 'none' = 'none';
  const resumeIn = (body.resume ?? null) as { filename?: unknown; file_base64?: unknown } | null;
  if (resumeIn && typeof resumeIn.file_base64 === 'string' && resumeIn.file_base64) {
    const { count } = await admin.from('candidate_attachments').select('id', { count: 'exact', head: true }).eq('candidate_id', candidateId).eq('is_resume', true);
    if ((count ?? 0) > 0) resume = 'kept';
    else {
      const name = typeof resumeIn.filename === 'string' && resumeIn.filename.trim() ? resumeIn.filename.trim().slice(0, 160) : 'LinkedIn profile.pdf';
      try {
        await storeResume(ctx, candidateId, name, pdfBytes(resumeIn.file_base64), false);
        resume = 'stored';
      } catch (err) {
        // The person is saved either way; the panel says the resume didn't come.
        console.warn('[chrome-extension-api] resume with add failed:', err instanceof Error ? err.message : err);
      }
    }
  }

  let association: { id: string; action: 'added' | 'already_in_job'; fit: 'queued' | 'off' | 'closed' | 'has_score' | 'resume' } | null = null;
  if (job) {
    const { data: existing } = await admin
      .from('job_candidate_associations')
      .select('id, ai_fit_score')
      .eq('job_id', job.id)
      .eq('candidate_id', candidateId)
      .maybeSingle();
    if (existing) {
      association = { id: (existing as { id: string }).id, action: 'already_in_job', fit: typeof (existing as { ai_fit_score?: number | null }).ai_fit_score === 'number' ? 'has_score' : 'off' };
    } else {
      let stageId: string | null = typeof target.stage_id === 'string' ? target.stage_id : null;
      if (stageId) {
        const { data: stage } = await admin.from('job_hiring_stages').select('id').eq('id', stageId).eq('job_id', job.id).is('removed_at', null).maybeSingle();
        if (!stage) throw new Refusal('That stage is not in this job any more.', 400, 'BAD_REQUEST');
      } else {
        const { data: entry } = await admin.rpc('job_entry_stage', { p_job: job.id });
        stageId = (entry as string | null) ?? null;
      }
      const { data: created, error } = await admin
        .from('job_candidate_associations')
        .insert({
          job_id: job.id,
          candidate_id: candidateId,
          current_stage_id: stageId,
          status: 'active',
          added_by: ctx.caller.userId,
          entered_stage_at: new Date().toISOString(),
        })
        .select('id')
        .single();
      if (error || !created) {
        console.error('[chrome-extension-api] association insert failed:', error?.message);
        throw new Refusal('Gio saved the person but could not add them to the job. Open the job and add them there.', 500, 'FAILED');
      }
      const id = (created as { id: string }).id;
      association = { id, action: 'added', fit: resume === 'stored' ? 'resume' : await queueGioFit(job.id, id, job.status) };
    }
  }

  if (resume === 'stored') startReread(candidateId);
  if (checkId) {
    const { error } = await admin.from('sourcing_checks').update({ candidate_id: candidateId }).eq('id', checkId);
    if (error) console.warn('[chrome-extension-api] check candidate link failed:', error.message);
  }
  const candidate = await candidateView(ctx, candidateId);
  return { candidate_id: candidateId, candidate_action: candidateAction, association, candidate, resume };
}

/**
 * Gio's saves (criteria phase 2, 2026-12-22): a save from a Gio Helper conversation (run_id) to a
 * search that has criteria needs a check of this person that passed, or the recruiter's Save
 * anyway (override, stamped here). The criteria are the ones approved in the conversation, else
 * what applies to the job in Gio. An Add without a conversation (the profile panel's own button)
 * is a person deciding and has no gate. Answers the check's id, or null when none was needed.
 */
async function criteriaGate(ctx: Ctx, body: Json, jobId: string | null, key: string | null): Promise<string | null> {
  const runId = typeof body.run_id === 'string' && body.run_id ? body.run_id : null;
  if (!runId) return null;
  const { data: run } = await admin.from('helper_runs').select('id, user_id, context').eq('id', runId).maybeSingle();
  if (!run || (run as Json).user_id !== ctx.caller.userId) throw new Refusal('This conversation is not one of yours.', 404, 'NOT_FOUND');
  let criteria = approvedCriteria(((run as Json).context ?? {}) as Json, criteriaKey(jobId));
  if (!criteria) {
    const { data, error } = await ctx.user.rpc('sourcing_criteria_for', { p_job: jobId });
    criteria = error ? [] : appliedFromRows(criteriaRowsFrom(data));
  }
  if (!criteria.length) return null;
  const checkId = typeof body.check_id === 'string' && body.check_id ? body.check_id : null;
  if (!checkId || !key) throw new Refusal('Gio checks everyone against the search\u2019s criteria before saving them. Save from Gio\u2019s list again.', 409, 'NOT_CHECKED');
  const { data: found } = await admin.from('sourcing_checks').select('id, run_id, user_id, person_key, verdict, checks, override').eq('id', checkId).maybeSingle();
  const check = found as { id: string; run_id: string; user_id: string; person_key: string; verdict: string; checks: CriterionCheck[]; override: boolean } | null;
  if (!check || check.run_id !== runId || check.user_id !== ctx.caller.userId || check.person_key !== key) {
    throw new Refusal('That check was for someone else. Save from Gio\u2019s list again.', 409, 'NOT_CHECKED');
  }
  if (check.verdict === 'passed' || check.override) return check.id;
  if (body.override === true) {
    const { error } = await admin.from('sourcing_checks').update({ override: true, overridden_by: ctx.caller.userId, overridden_at: new Date().toISOString() }).eq('id', check.id);
    if (error) throw new Refusal('Gio couldn\u2019t record the Save anyway. Try again.', 500, 'FAILED');
    return check.id;
  }
  throw new Refusal(reasonOf(Array.isArray(check.checks) ? check.checks : []) ?? 'Didn\u2019t make it on the search\u2019s criteria.', 409, 'DIDNT_MAKE_IT');
}

// ---------- resume ----------

function decodeBase64(data: string): Uint8Array {
  const clean = data.includes(',') ? data.slice(data.indexOf(',') + 1) : data;
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

/** A PDF from base64, or the reason it isn't one. */
function pdfBytes(data: string): Uint8Array {
  let bytes: Uint8Array;
  try {
    bytes = decodeBase64(data);
  } catch {
    throw new Refusal('The file could not be read.', 400, 'BAD_REQUEST');
  }
  if (bytes.length < 100) throw new Refusal('The file is empty.', 400, 'BAD_REQUEST');
  if (bytes.length > RESUME_MAX_BYTES) throw new Refusal('The file is over 15 MB.', 400, 'TOO_LARGE');
  const isPdf = bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
  if (!isPdf) throw new Refusal('Only PDF resumes can be added from here.', 400, 'NOT_PDF');
  return bytes;
}

/** Stores a PDF as the candidate's resume; with replace, the resumes before it go (the profile's Replace). */
async function storeResume(ctx: Ctx, candidateId: string, filename: string, bytes: Uint8Array, replace: boolean): Promise<{ attachment_id: string; file_name: string; replaced: boolean }> {
  const safeName = filename.toLowerCase().endsWith('.pdf') ? filename : `${filename}.pdf`;
  const path = `${candidateId}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.pdf`;
  const { error: upErr } = await admin.storage.from('candidate-attachments').upload(path, bytes, { contentType: 'application/pdf', upsert: false });
  if (upErr) {
    console.error('[chrome-extension-api] resume upload failed:', upErr.message);
    throw new Refusal('Gio could not save the file. Try again.', 500, 'FAILED');
  }
  const { data: previous } = replace ? await admin.from('candidate_attachments').select('id, file_url').eq('candidate_id', candidateId).eq('is_resume', true) : { data: [] };
  const { data: attachment, error: insErr } = await admin
    .from('candidate_attachments')
    .insert({
      candidate_id: candidateId, file_name: safeName, file_url: path, file_size_bytes: bytes.length,
      file_type: 'application/pdf', uploaded_by: ctx.caller.userId, is_resume: true,
    })
    .select('id')
    .single();
  if (insErr || !attachment) {
    await admin.storage.from('candidate-attachments').remove([path]);
    console.error('[chrome-extension-api] attachment insert failed:', insErr?.message);
    throw new Refusal('Gio could not save the file. Try again.', 500, 'FAILED');
  }
  // A new resume is the new truth, as the profile's Replace does.
  const old = (previous ?? []) as Array<{ id: string; file_url: string | null }>;
  if (old.length) {
    await admin.from('candidate_attachments').delete().in('id', old.map((o) => o.id));
    const paths = old.map((o) => o.file_url).filter((p): p is string => !!p);
    if (paths.length) await admin.storage.from('candidate-attachments').remove(paths);
  }
  return { attachment_id: (attachment as { id: string }).id, file_name: safeName, replaced: old.length > 0 };
}

/** Gio re-reads the resume and re-scores every active job; the panel follows enrichment_status. */
function startReread(candidateId: string) {
  fetch(`${SUPABASE_URL}/functions/v1/enrich-candidate-profile`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${SERVICE_KEY}` },
    body: JSON.stringify({ candidateId, rescoreAllJobs: true }),
  }).catch((e) => console.error('[chrome-extension-api] enrich start failed:', e));
}

async function handleResume(ctx: Ctx, body: Json) {
  const candidateId = typeof body.candidate_id === 'string' ? body.candidate_id : null;
  const filename = typeof body.filename === 'string' && body.filename.trim() ? body.filename.trim().slice(0, 160) : 'resume.pdf';
  const data = typeof body.file_base64 === 'string' ? body.file_base64 : '';
  if (!candidateId || !data) throw new Refusal('candidate_id and the file are needed.', 400, 'BAD_REQUEST');
  const { data: visible } = await ctx.user.from('candidates').select('id, candidate_name').eq('id', candidateId).is('deleted_at', null).maybeSingle();
  if (!visible) throw new Refusal('This candidate is not one you can open.', 404, 'NOT_FOUND');
  const stored = await storeResume(ctx, candidateId, filename, pdfBytes(data), true);
  startReread(candidateId);
  return stored;
}

// ---------- contact_details ----------

async function handleContactDetails(ctx: Ctx, body: Json) {
  const candidateId = typeof body.candidate_id === 'string' ? body.candidate_id : null;
  if (!candidateId) throw new Refusal('candidate_id is needed.', 400, 'BAD_REQUEST');
  const phone = body.phone === true;
  // The caller's own token: enrich-by-linkedin decides who may spend credits on whom.
  const res = await fetch(`${SUPABASE_URL}/functions/v1/enrich-by-linkedin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: ANON_KEY, Authorization: ctx.authHeader },
    body: JSON.stringify({ candidate_ids: [candidateId], ...(phone ? { with_phone: true, phone_only: true } : {}) }),
  });
  const text = await res.text();
  let payload: Json = {};
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    payload = {};
  }
  const candidate = await candidateView(ctx, candidateId);
  return { status: res.status, result: payload, candidate };
}

// ---------- ask ----------

/** Forwards a call to another Edge Function in the caller's own name. */
async function callAsCaller(ctx: Ctx, fn: string, body: Json, timeoutMs = 120_000): Promise<{ status: number; data: Json }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/${fn}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: ANON_KEY, Authorization: ctx.authHeader },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await res.text();
    let data: Json = {};
    try {
      data = text ? (JSON.parse(text) as Json) : {};
    } catch {
      data = {};
    }
    return { status: res.status, data };
  } finally {
    clearTimeout(timer);
  }
}

/** The open jobs the caller can see, as Ask Gio reads them. */
async function openJobsForAsk(ctx: Ctx): Promise<AskJob[]> {
  const { data } = await ctx.user
    .from('jobs')
    .select('id, title, job_code, skills, skill_priorities, location, additional_locations, work_mode, min_years_experience, max_years_experience, salary_min, salary_max, currency, salary_period, updated_at, organizations ( name )')
    .eq('status', 'open')
    .is('deleted_at', null)
    .order('updated_at', { ascending: false })
    .limit(25);
  // deno-lint-ignore no-explicit-any
  return ((data ?? []) as any[]).map((j) => ({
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

/** The Gio Fit dossiers the caller can see for this candidate (RLS does the hiding). */
async function dossiersForAsk(ctx: Ctx, candidateId: string): Promise<AskDossier[]> {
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

async function handleAsk(ctx: Ctx, body: Json) {
  const question = typeof body.question === 'string' ? body.question.trim().slice(0, 2000) : '';
  if (!question) throw new Refusal('Ask something first.', 400, 'BAD_REQUEST');
  if (!OPENAI_API_KEY) throw new Refusal('Ask Gio is not set up.', 500, 'NOT_CONFIGURED');
  const person = body.person ? shapePerson(body.person, (body.person as Json).linkedin_url as string | undefined) : null;
  const candidateId = typeof body.candidate_id === 'string' ? body.candidate_id : null;

  const [candidate, dossiers, jobs] = await Promise.all([
    candidateId ? candidateView(ctx, candidateId) : Promise.resolve(null),
    candidateId ? dossiersForAsk(ctx, candidateId) : Promise.resolve([] as AskDossier[]),
    openJobsForAsk(ctx),
  ]);
  const context = askContext({
    person,
    inGio: candidate ? { name: candidate.name, email: candidate.email, url: candidate.url } : null,
    dossiers,
    jobs,
  });
  const historyRaw = Array.isArray(body.history) ? (body.history as Array<{ role?: unknown; content?: unknown }>) : [];
  const history = historyRaw
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .slice(-ASK_HISTORY_TURNS)
    .map((m) => ({ role: m.role as 'user' | 'assistant', content: (m.content as string).slice(0, 4000) }));

  const resp = await openaiFetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: AI_MODELS.reasoning,
      messages: [{ role: 'system', content: askSystemPrompt(context) }, ...history, { role: 'user', content: question }],
      reasoning_effort: 'low',
      max_completion_tokens: 2500,
    }),
  }, 'chrome-extension-api/ask', { timeoutMs: 90_000 });
  if (!resp.ok) {
    console.error('[chrome-extension-api] ask model error:', resp.status, (await resp.text()).slice(0, 300));
    throw new Refusal('Gio could not answer. Try again.', 502, 'ASK_FAILED');
  }
  const data = await resp.json();
  const answer = String(data?.choices?.[0]?.message?.content ?? '').trim();
  if (!answer) throw new Refusal('Gio could not answer. Try again.', 502, 'ASK_FAILED');
  return {
    answer,
    read: { profile: !!person, in_gio: !!candidate, dossiers: dossiers.filter((d) => d.score != null).length, open_jobs: jobs.length },
  };
}

// ---------- find ----------

/** A search for a job is the Find page's own: the job's title, places, skills with their tiers, seniority and years (2026-12-18). */
async function handleFindCreateForJob(ctx: Ctx, jobId: string) {
  const job = await visibleJob(ctx, jobId);
  const { data: jobRow } = await ctx.user.from('jobs').select('job_code').eq('id', jobId).maybeSingle();
  // create-sourcing-project-from-job reuses the job's active search and starts a run on a new one.
  const created = await callAsCaller(ctx, 'create-sourcing-project-from-job', { job_id: jobId });
  const id = (created.data as { id?: string }).id;
  if (created.status >= 400 || !id) {
    console.error('[chrome-extension-api] create-sourcing-project-from-job:', created.status, JSON.stringify(created.data).slice(0, 300));
    if (created.status === 403) throw new Refusal(TALENT_POOL_REFUSED, 403, 'TALENT_POOL');
    throw new Refusal('Gio could not start the search for this job. Try again.', 502, 'FIND_FAILED');
  }
  const { data: project } = await admin.from('sourcing_projects').select('name, search_criteria').eq('id', id).maybeSingle();
  const criteria = ((project as { search_criteria?: Json } | null)?.search_criteria ?? {}) as Json;
  return {
    project_id: id,
    name: (project as { name?: string } | null)?.name ?? `Sourcing - ${job.title}`,
    criteria,
    url: `/find/${id}`,
    job: { id: job.id, title: job.title, job_code: (jobRow as { job_code?: string | null } | null)?.job_code ?? null },
    places: placesOf(criteria),
  };
}

async function handleFindCreate(ctx: Ctx, body: Json) {
  let name: string;
  let description: string;
  let criteria: Record<string, unknown>;
  let specData: Json | undefined;
  const mode = body.mode === 'prompt' ? 'prompt' : body.mode === 'job' ? 'job' : 'similar';

  if (mode === 'job') {
    if (typeof body.job_id !== 'string') throw new Refusal('job_id is needed for a search for a job.', 400, 'BAD_REQUEST');
    return await handleFindCreateForJob(ctx, body.job_id);
  }
  if (mode === 'prompt') {
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 1500) : '';
    if (prompt.length < 4) throw new Refusal('Describe who you are looking for.', 400, 'BAD_REQUEST');
    // The Find page's own writer: the prompt -> a job spec (titles, skills, place, level, pay).
    const spec = await callAsCaller(ctx, 'generate-job-spec', { prompt });
    const jobSpec = (spec.data as { jobSpec?: Json }).jobSpec;
    if (spec.status >= 400 || !jobSpec) {
      console.error('[chrome-extension-api] generate-job-spec:', spec.status, JSON.stringify(spec.data).slice(0, 300));
      throw new Refusal('Gio could not write this search. Try other words.', 502, 'FIND_FAILED');
    }
    const built = criteriaFromSpec(jobSpec as Parameters<typeof criteriaFromSpec>[0], prompt);
    if (!built) throw new Refusal('Gio could not tell what role you mean. Name the role.', 422, 'FIND_FAILED');
    name = built.name;
    description = prompt;
    criteria = built.criteria;
    specData = {
      job_title: jobSpec.job_title, alt_titles: jobSpec.alt_titles, job_description: jobSpec.job_description, level: jobSpec.level,
      department: jobSpec.department, location: jobSpec.location, location_details: jobSpec.location_details,
      salary_range: jobSpec.salary_range, skills: jobSpec.skills, recommendations: jobSpec.recommendations, research_metadata: jobSpec.research_metadata,
    };
  } else {
    const candidateId = typeof body.candidate_id === 'string' ? body.candidate_id : null;
    let seed: ReturnType<typeof similarSeed> = null;
    if (candidateId) {
      const { data: c } = await ctx.user
        .from('candidates')
        .select('candidate_name, role_current, current_job_title, location_country, seniority_level, skills')
        .eq('id', candidateId)
        .is('deleted_at', null)
        .maybeSingle();
      if (!c) throw new Refusal('This candidate is not one you can open.', 404, 'NOT_FOUND');
      // deno-lint-ignore no-explicit-any
      const row = c as any;
      seed = similarSeed({
        name: row.candidate_name ?? null,
        title: row.role_current || row.current_job_title || null,
        country: row.location_country ?? null,
        seniority_level: row.seniority_level ?? null,
        skills: Array.isArray(row.skills) ? row.skills : [],
      });
    } else if (body.person) {
      const p = shapePerson(body.person, (body.person as Json).linkedin_url as string | undefined);
      seed = similarSeed({ name: p.name, title: p.current_title ?? p.headline, country: p.location_country, skills: p.skills });
    }
    if (!seed) throw new Refusal('This person has no current title to search by.', 422, 'NO_TITLE');
    name = seed.name;
    description = seed.description;
    criteria = seed.criteria;
  }

  // The Find page's own path makes the project (talent pool rule, organization, name).
  const created = await callAsCaller(ctx, 'create-sourcing-project', {
    name, description, job_id: null, organization_id: ctx.organizationId, search_criteria: criteria, ...(specData ? { job_spec_data: specData } : {}),
  });
  const id = (created.data as { id?: string }).id;
  if (created.status >= 400 || !id) {
    console.error('[chrome-extension-api] create-sourcing-project:', created.status, JSON.stringify(created.data).slice(0, 300));
    if (created.status === 403) throw new Refusal(TALENT_POOL_REFUSED, 403, 'TALENT_POOL');
    throw new Refusal('Gio could not start the search. Try again.', 502, 'FIND_FAILED');
  }
  return { project_id: id, name, criteria, url: `/find/${id}`, job: null, places: placesOf(criteria) };
}

async function handleFindRun(ctx: Ctx, body: Json) {
  const projectId = typeof body.project_id === 'string' ? body.project_id : null;
  if (!projectId) throw new Refusal('project_id is needed.', 400, 'BAD_REQUEST');
  // The same call the Find page makes, so the page shows the same results.
  const ran = await callAsCaller(ctx, 'sourcing-search', { sourcing_project_id: projectId, limit: 2000, pdl_limit: 5 }, 140_000);
  if (ran.status >= 400) {
    console.error('[chrome-extension-api] sourcing-search:', ran.status, JSON.stringify(ran.data).slice(0, 300));
    throw new Refusal('The search did not finish. Open it in Gio to see what came in.', 502, 'FIND_FAILED');
  }
  // The search's places (a job's countries): people outside them go last and are counted.
  const { data: project } = await admin.from('sourcing_projects').select('search_criteria').eq('id', projectId).maybeSingle();
  const places = placesOf((project as { search_criteria?: unknown } | null)?.search_criteria);
  const summary = summarizeFind(ran.data.candidates, 10, places);
  return { project_id: projectId, url: `/find/${projectId}`, places, ...summary };
}

/**
 * Files a search under a job afterwards (2026-12-18): the job the recruiter chose after
 * a search Gio ran without one. The caller's own rights: the job must be one whose
 * pipeline they open, and the search one they may change (sourcing_projects' rules).
 */
async function handleFindLink(ctx: Ctx, body: Json) {
  const projectId = typeof body.project_id === 'string' ? body.project_id : null;
  const jobId = typeof body.job_id === 'string' ? body.job_id : null;
  if (!projectId || !jobId) throw new Refusal('project_id and job_id are needed.', 400, 'BAD_REQUEST');
  const job = await visibleJob(ctx, jobId);
  const { data: jobRow } = await ctx.user.from('jobs').select('job_code').eq('id', jobId).maybeSingle();
  const { data: updated, error } = await ctx.user
    .from('sourcing_projects')
    .update({ job_id: jobId })
    .eq('id', projectId)
    .select('id, name')
    .maybeSingle();
  if (error) console.error('[chrome-extension-api] find_link:', error.message);
  if (!updated) throw new Refusal('This search is not one you can change.', 404, 'NOT_FOUND');
  return {
    project_id: projectId,
    name: (updated as { name?: string }).name ?? null,
    url: `/find/${projectId}`,
    job: { id: job.id, title: job.title, job_code: (jobRow as { job_code?: string | null } | null)?.job_code ?? null },
  };
}

/**
 * The Find searches the caller may open, newest first (2026-12-19): the side panel's "@"
 * picker lists them so a conversation can continue one. Read under the caller's rights,
 * so the Find page's own rules decide (their own, shared ones, the talent pool).
 */
async function handleSearches(ctx: Ctx) {
  const { data, error } = await ctx.user
    .from('sourcing_projects')
    .select('id, name, job_id, created_by, updated_at, jobs ( title, job_code )')
    .eq('status', 'active')
    .order('updated_at', { ascending: false })
    .limit(30);
  if (error) {
    console.error('[chrome-extension-api] searches:', error.message);
    throw new Refusal('Gio could not list your searches.', 500, 'FAILED');
  }
  // deno-lint-ignore no-explicit-any
  const rows = (data ?? []) as any[];
  return {
    searches: rows.map((p) => ({
      id: p.id,
      name: typeof p.name === 'string' && p.name.trim() ? p.name.trim() : 'Find search',
      job: p.job_id ? { id: p.job_id, title: p.jobs?.title ?? null, job_code: p.jobs?.job_code ?? null } : null,
      mine: p.created_by === ctx.caller.userId,
      updated_at: p.updated_at,
    })),
  };
}

/** One Find search the caller may open, to continue it from a conversation (2026-12-19). */
async function handleFindOpen(ctx: Ctx, body: Json) {
  const projectId = typeof body.project_id === 'string' ? body.project_id : null;
  if (!projectId) throw new Refusal('project_id is needed.', 400, 'BAD_REQUEST');
  const { data } = await ctx.user
    .from('sourcing_projects')
    .select('id, name, job_id, status, search_criteria, jobs ( title, job_code )')
    .eq('id', projectId)
    .maybeSingle();
  // deno-lint-ignore no-explicit-any
  const p = data as any;
  if (!p || p.status !== 'active') throw new Refusal('This search is not one you can open. It may have been archived or removed on the Find page.', 404, 'NOT_FOUND');
  return {
    project_id: p.id,
    name: typeof p.name === 'string' && p.name.trim() ? p.name.trim() : 'Find search',
    url: `/find/${p.id}`,
    criteria: p.search_criteria ?? null,
    job: p.job_id ? { id: p.job_id, title: p.jobs?.title ?? 'the job', job_code: p.jobs?.job_code ?? null } : null,
    places: placesOf(p.search_criteria),
  };
}

// ---------- router ----------

// ---------- acting in Gio ATS (2026-12-21) ----------
//
// Gio Helper moves, rejects, restores, comments and tags through these, in the caller's own
// name: the helper_* database functions and the comment and tag tables' own row rules decide
// what they may do, as in the app. Nothing here removes a record, except Undo taking back a
// comment or tag Gio Helper just made, which the recruiter presses.

const PIPE_IDS_MAX = 50;
const uuidOk = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const idsFrom = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter(uuidOk).map((x) => x.toLowerCase()))].slice(0, PIPE_IDS_MAX) : []);

/** A refusal from a helper_* function, in its own words (they are written for people), with its code. */
function rpcRefusal(error: { message?: string; code?: string } | null): { error: string; code: string } {
  const code = error?.code ?? 'FAILED';
  const known = /^GHA0\d$/.test(code) || code === '28000';
  return { error: known && error?.message ? error.message : 'Gio ATS didn\'t take that. Try again in a moment.', code };
}

async function handlePipeMove(ctx: Ctx, body: Json) {
  const jobId = body.job_id;
  const stageId = body.stage_id;
  const ids = idsFrom(body.candidate_ids);
  if (!uuidOk(jobId) || !uuidOk(stageId) || !ids.length) throw new Refusal('Name the job, the stage and who moves.', 400, 'BAD_REQUEST');
  const results: Json[] = [];
  for (const id of ids) {
    const { data, error } = await ctx.user.rpc('helper_move_stage', { p_job: jobId, p_candidate: id, p_stage: stageId });
    if (error) {
      if (!/^GHA0\d$/.test(error.code ?? '')) console.error('[chrome-extension-api] move failed:', error.code, error.message);
      results.push({ candidate_id: id, ...rpcRefusal(error) });
    } else results.push({ candidate_id: id, ...((data ?? {}) as Json) });
  }
  return { results };
}

async function handlePipeUndoMove(ctx: Ctx, body: Json) {
  const jobId = body.job_id;
  if (!uuidOk(jobId) || !Array.isArray(body.items)) throw new Refusal('Name the job and the moves to put back.', 400, 'BAD_REQUEST');
  const results: Json[] = [];
  for (const raw of (body.items as Json[]).slice(0, PIPE_IDS_MAX)) {
    const it = (raw ?? {}) as Json;
    if (!uuidOk(it.candidate_id) || !uuidOk(it.moved_to) || !uuidOk(it.back_to)) continue;
    const { data, error } = await ctx.user.rpc('helper_undo_move', {
      p_job: jobId, p_candidate: it.candidate_id, p_moved_to: it.moved_to, p_back_to: it.back_to,
      p_entered_at: typeof it.entered_at === 'string' ? it.entered_at : null,
    });
    results.push(error ? { candidate_id: it.candidate_id, ...rpcRefusal(error) } : { candidate_id: it.candidate_id, ...((data ?? {}) as Json) });
  }
  return { results };
}

async function handlePipeRejectPreview(ctx: Ctx, body: Json) {
  const ids = idsFrom(body.candidate_ids);
  if (!uuidOk(body.job_id) || !ids.length) throw new Refusal('Name the job and who.', 400, 'BAD_REQUEST');
  const { data, error } = await ctx.user.rpc('helper_reject_preview', { p_job: body.job_id, p_candidates: ids });
  if (error) return rpcRefusal(error);
  return { preview: data };
}

async function handlePipeReject(ctx: Ctx, body: Json) {
  const ids = idsFrom(body.candidate_ids);
  const email = body.email === 'soon' || body.email === 'morning' ? body.email : 'none';
  if (!uuidOk(body.job_id) || !ids.length || !uuidOk(body.reason_id)) throw new Refusal('Name the job, who and the reason.', 400, 'BAD_REQUEST');
  const note = typeof body.note === 'string' ? body.note.slice(0, 1000) : null;
  const template = uuidOk(body.template_id) ? body.template_id : null;
  const results: Json[] = [];
  const interviews: string[] = [];
  for (const id of ids) {
    const { data, error } = await ctx.user.rpc('helper_reject', {
      p_job: body.job_id, p_candidate: id, p_reason: body.reason_id, p_notes: note, p_email: email, p_template: template,
    });
    if (error) {
      if (!/^GHA0\d$/.test(error.code ?? '')) console.error('[chrome-extension-api] reject failed:', error.code, error.message);
      results.push({ candidate_id: id, ...rpcRefusal(error) });
      continue;
    }
    const r = (data ?? {}) as Json;
    results.push({ candidate_id: id, ...r });
    for (const b of Array.isArray(r.interviews_to_cancel) ? r.interviews_to_cancel : []) if (uuidOk(b)) interviews.push(b);
  }
  // As the Reject dialog does: upcoming interviews are cancelled through cancel-booking, best effort.
  let cancelled = 0;
  for (const bookingId of interviews) {
    try {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/cancel-booking`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: ANON_KEY, Authorization: ctx.authHeader },
        body: JSON.stringify({ booking_id: bookingId, reason: 'Candidate rejected' }),
      });
      if (res.ok) cancelled += 1;
      else console.error('[chrome-extension-api] cancel-booking answered', res.status);
      await res.body?.cancel();
    } catch (err) {
      console.error('[chrome-extension-api] cancel-booking failed:', err instanceof Error ? err.message : err);
    }
  }
  return { results, interviews_cancelled: cancelled, interviews_to_cancel: interviews.length };
}

async function handlePipeRestore(ctx: Ctx, body: Json) {
  const ids = body.candidate_ids !== undefined ? idsFrom(body.candidate_ids) : uuidOk(body.candidate_id) ? [body.candidate_id.toLowerCase()] : [];
  if (!uuidOk(body.job_id) || !ids.length) throw new Refusal('Name the job and who.', 400, 'BAD_REQUEST');
  const results: Json[] = [];
  for (const id of ids) {
    const { data, error } = await ctx.user.rpc('helper_restore', { p_job: body.job_id, p_candidate: id });
    results.push(error ? { candidate_id: id, ...rpcRefusal(error) } : { candidate_id: id, ...((data ?? {}) as Json) });
  }
  return { results };
}

async function handlePipeComment(ctx: Ctx, body: Json) {
  const content = typeof body.content === 'string' ? body.content.trim().slice(0, 5000) : '';
  if (!uuidOk(body.candidate_id) || !content) throw new Refusal('Name the candidate and what to say.', 400, 'BAD_REQUEST');
  const jobId = uuidOk(body.job_id) ? body.job_id : null;
  let org = ctx.organizationId;
  if (jobId) {
    const { data: job } = await ctx.user.from('jobs').select('organization_id').eq('id', jobId).maybeSingle();
    if (!job) return { error: 'That job isn\'t one you can open.', code: 'GHA01' };
    org = (job as { organization_id?: string }).organization_id ?? org;
  }
  const tagged = /@\[[^\]\n]+\]\(user:[0-9a-f-]{36}\)/i.test(content);
  const { data: who } = await admin.auth.admin.getUserById(ctx.caller.userId);
  const { data, error } = await ctx.user
    .from('candidate_comments')
    .insert({
      candidate_id: body.candidate_id,
      job_id: jobId,
      organization_id: org,
      content,
      is_private: body.private === true && !tagged,
      author_id: ctx.caller.userId,
      author_email: who?.user?.email ?? '',
    })
    .select('id')
    .single();
  if (error || !data) {
    console.error('[chrome-extension-api] comment failed:', error?.code, error?.message);
    return { error: 'Couldn\'t post the comment on that candidate.', code: error?.code ?? 'FAILED' };
  }
  return { comment_id: (data as { id: string }).id };
}

async function handlePipeUncomment(ctx: Ctx, body: Json) {
  const ids = idsFrom(body.ids);
  if (!ids.length) throw new Refusal('Name the comments.', 400, 'BAD_REQUEST');
  // The row rule lets only the author take a comment back.
  const { data, error } = await ctx.user.from('candidate_comments').delete().in('id', ids).eq('author_id', ctx.caller.userId).select('id');
  if (error) return { error: 'Couldn\'t take the comment back.', code: error.code ?? 'FAILED' };
  return { removed: (data ?? []).length };
}

async function handlePipeTag(ctx: Ctx, body: Json) {
  const name = typeof body.tag === 'string' ? body.tag.replace(/\s+/g, ' ').trim().slice(0, 60) : '';
  const ids = idsFrom(body.candidate_ids);
  if (!name || !ids.length) throw new Refusal('Name the tag and who.', 400, 'BAD_REQUEST');
  const { data: existing } = await ctx.user.from('tags').select('id, name').eq('tenant_id', ctx.tenantId).ilike('name', name.replace(/[%_\\]/g, (c) => `\\${c}`)).limit(1);
  let tag = ((existing ?? []) as Array<{ id: string; name: string }>)[0] ?? null;
  let made = false;
  if (!tag) {
    const { data, error } = await ctx.user.from('tags').insert({ tenant_id: ctx.tenantId, name, color: '#6F3FF5', created_by: ctx.caller.userId }).select('id, name').single();
    if (error || !data) return { error: 'Couldn\'t make that tag.', code: error?.code ?? 'FAILED' };
    tag = data as { id: string; name: string };
    made = true;
  }
  // Only people Gio Helper tags now go in Undo: someone who had the tag keeps it.
  const { data: had } = await ctx.user.from('candidate_tags').select('candidate_id').eq('tag_id', tag.id).in('candidate_id', ids);
  const already = new Set(((had ?? []) as Array<{ candidate_id: string }>).map((r) => r.candidate_id));
  const fresh = ids.filter((id) => !already.has(id));
  if (fresh.length) {
    const { error } = await ctx.user.from('candidate_tags').upsert(
      fresh.map((id) => ({ candidate_id: id, tag_id: tag!.id, tenant_id: ctx.tenantId, tagged_by: ctx.caller.userId })),
      { onConflict: 'candidate_id,tag_id', ignoreDuplicates: true },
    );
    if (error) return { error: 'Couldn\'t tag them.', code: error.code ?? 'FAILED' };
  }
  return { tag_id: tag.id, tag: tag.name, made, added: fresh, already: [...already] };
}

async function handlePipeUntag(ctx: Ctx, body: Json) {
  const ids = idsFrom(body.candidate_ids);
  if (!uuidOk(body.tag_id) || !ids.length) throw new Refusal('Name the tag and who.', 400, 'BAD_REQUEST');
  const { data, error } = await ctx.user.from('candidate_tags').delete().eq('tag_id', body.tag_id).in('candidate_id', ids).select('candidate_id');
  if (error) return { error: 'Couldn\'t take the tag off.', code: error.code ?? 'FAILED' };
  return { removed: (data ?? []).length };
}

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
    const action = typeof body.action === 'string' ? body.action : new URL(req.url).searchParams.get('action');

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
      case 'me': return json(await handleMe(ctx));
      case 'read_profile': return json(await handleReadProfile(body));
      case 'lookup': return json(await handleLookup(ctx, body));
      case 'lookup_many': return json(await handleLookupMany(ctx, body));
      case 'jobs': return json(await handleJobs(ctx));
      case 'stages': return json(await handleStages(ctx, body));
      case 'add': return json(await handleAdd(ctx, body));
      case 'resume': return json(await handleResume(ctx, body));
      case 'contact_details': return json(await handleContactDetails(ctx, body));
      case 'ask': return json(await handleAsk(ctx, body));
      case 'find_create': return json(await handleFindCreate(ctx, body));
      case 'find_run': return json(await handleFindRun(ctx, body));
      case 'find_link': return json(await handleFindLink(ctx, body));
      case 'find_open': return json(await handleFindOpen(ctx, body));
      case 'searches': return json(await handleSearches(ctx));
      case 'pipe_move': return json(await handlePipeMove(ctx, body));
      case 'pipe_undo_move': return json(await handlePipeUndoMove(ctx, body));
      case 'pipe_reject_preview': return json(await handlePipeRejectPreview(ctx, body));
      case 'pipe_reject': return json(await handlePipeReject(ctx, body));
      case 'pipe_restore': return json(await handlePipeRestore(ctx, body));
      case 'pipe_comment': return json(await handlePipeComment(ctx, body));
      case 'pipe_uncomment': return json(await handlePipeUncomment(ctx, body));
      case 'pipe_tag': return json(await handlePipeTag(ctx, body));
      case 'pipe_untag': return json(await handlePipeUntag(ctx, body));
      default:
        return json({ error: 'Unknown action', error_code: 'BAD_REQUEST' }, 400);
    }
  } catch (err) {
    if (err instanceof Refusal) return json({ error: err.message, error_code: err.code }, err.status);
    console.error('[chrome-extension-api] failed:', err);
    return json({ error: 'Something went wrong on Gio\'s side.', error_code: 'FAILED' }, 500);
  }
});

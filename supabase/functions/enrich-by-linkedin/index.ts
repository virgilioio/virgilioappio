/**
 * Find contact details (2026-12-09): looks existing candidates up by their
 * LinkedIn link with the workspace's enrichment provider (Apollo today) and
 * saves what it finds through the one path for outside data.
 *
 * - Server calls (applications, the Chrome extension) use the service key.
 *   A signed-in person may look up only candidates they may spend credits on:
 *   admins, and the Recruiter or Sourcer of a job the candidate is in
 *   (`contact_lookup_allowed`, Allan 2026-12-09). Never ids from the body.
 * - `with_phone` also asks for the mobile (8 credits more, delivered later by
 *   apollo-phone-webhook). With `phone_only`, people already looked up who
 *   still have no phone are asked again for the phone alone.
 * - The provider takes 10 people per request, so bulk lookups go in batches.
 * - What was found re-scores the candidate's Gio Fit on open jobs
 *   (`contact_details_rescore`): title, work history and place are what it reads.
 * - The answer says what came back per candidate, never the provider's text.
 */
import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
import { corsHeadersFor, handlePreflight } from "../_shared/cors.ts";
import { callerFromRequest, isServiceCall } from "../_shared/caller.ts";
import {
  creditStatus, creditsFromResponse, recordCredits, phoneWebhookUrl,
  PERSON_CREDITS, PHONE_CREDITS,
} from "../_shared/apolloCredits.ts";
import { applyCandidateUpdate, apolloPersonFields, addHistoryIfEmpty } from "../_shared/candidateUpdate.ts";

const APOLLO_API_KEY = Deno.env.get('APOLLO_API_KEY');
const APOLLO_BULK_MATCH_URL = 'https://api.apollo.io/api/v1/people/bulk_match';
const BATCH = 10;        // the provider's limit per request
const MAX_PER_CALL = 100; // a bulk lookup asks again for the rest

const supabase = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
);

interface CandidateRow {
  id: string
  linkedin_url: string | null
  apollo_id: string | null
  phone: string | null
  tenant_id: string | null
  apollo_collected_at: string | null
}

function chunk<T>(list: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

const norm = (url: string | null | undefined) =>
  (url ?? '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/+$/, '');

serve(async (req) => {
  const pre = handlePreflight(req);
  if (pre) return pre;
  const origin = req.headers.get('Origin') ?? req.headers.get('origin') ?? undefined;
  const cors = corsHeadersFor(origin);
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
    status, headers: { 'Content-Type': 'application/json', ...cors },
  });

  try {
    const requestBody = await req.json();
    const candidateIds: string[] = (requestBody.candidate_ids || (requestBody.candidate_id ? [requestBody.candidate_id] : []))
      .filter((x: unknown): x is string => typeof x === 'string' && x.length > 0);

    const serviceCall = isServiceCall(req);
    const caller = serviceCall ? null : await callerFromRequest(req, supabase);
    if (!serviceCall && !caller) return json({ error: 'Sign in to find contact details', error_code: 'SIGN_IN' }, 401);
    const user_id = caller?.userId ?? null;

    // Automatic lookups (applications, the extension) never ask for the phone.
    const withPhone = requestBody.with_phone === true;
    const phoneOnly = withPhone && requestBody.phone_only === true;
    const ids = Array.from(new Set(candidateIds));
    if (!ids.length) return json({ error: 'candidate_ids is required', error_code: 'BAD_REQUEST' }, 400);
    if (ids.length > MAX_PER_CALL) {
      return json({ error: `At most ${MAX_PER_CALL} candidates at a time`, error_code: 'TOO_MANY' }, 400);
    }
    if (!APOLLO_API_KEY) return json({ error: 'Contact lookups are not set up', error_code: 'NOT_CONFIGURED' }, 500);

    const { data: rows, error: fetchError } = await supabase
      .from('candidates')
      .select('id, linkedin_url, apollo_id, phone, tenant_id, apollo_collected_at')
      .in('id', ids)
      .is('deleted_at', null);
    if (fetchError) throw new Error(`Failed to fetch candidates: ${fetchError.message}`);
    const candidates = (rows ?? []) as CandidateRow[];
    if (candidates.length === 0) return json({ error: 'No candidates found', error_code: 'NOT_FOUND' }, 404);

    // Who may spend credits on whom.
    let allowed = candidates;
    if (!serviceCall) {
      const checks = await Promise.all(candidates.map(async (c) => {
        const { data, error } = await supabase.rpc('contact_lookup_allowed', { _user: user_id, _candidate: c.id });
        if (error) console.error('contact_lookup_allowed failed:', error.message);
        return data === true;
      }));
      allowed = candidates.filter((_, i) => checks[i]);
    }
    const notAllowed = candidates.length - allowed.length;
    if (allowed.length === 0) {
      return json({ error: 'Only admins and the job’s Recruiter or Sourcer can find contact details', error_code: 'NOT_ALLOWED', not_allowed: notAllowed }, 403);
    }

    const canLookUp = (c: CandidateRow) => phoneOnly
      ? !c.phone && (!!c.linkedin_url || !!c.apollo_id)
      : !!c.linkedin_url && !c.apollo_collected_at;
    const eligible = allowed.filter(canLookUp);
    const alreadyEnriched = phoneOnly
      ? allowed.filter((c) => !!c.phone).length
      : allowed.filter((c) => !!c.apollo_collected_at).length;
    const noLinkedIn = allowed.filter((c) => !c.linkedin_url && !(phoneOnly && c.apollo_id)).length;

    const summary = (extra: Record<string, unknown>) => ({
      results: [], enriched_count: 0, no_match: 0, credits_used: 0, phone_requested: 0,
      already_enriched: alreadyEnriched, missing_linkedin: noLinkedIn, not_allowed: notAllowed,
      ...extra,
    });
    if (eligible.length === 0) return json(summary({}));

    // One workspace per call: the credits are the workspace's.
    const tenantId = eligible[0].tenant_id;
    if (!tenantId) throw new Error('Candidate has no tenant_id');
    const sameTenant = eligible.filter((c) => c.tenant_id === tenantId);

    const status = await creditStatus(supabase, tenantId);
    const perPerson = withPhone ? PERSON_CREDITS + PHONE_CREDITS : PERSON_CREDITS;
    const fits = status.configured ? Math.floor(status.remaining / perPerson) : 0;
    if (fits <= 0) {
      return json({
        error: 'No credits left', error_code: 'CREDITS_EXHAUSTED',
        credits_remaining: status.remaining, cycle_end: status.cycle_end,
      }, 429);
    }
    const toProcess = sameTenant.slice(0, fits);
    const leftForCredits = sameTenant.length - toProcess.length;

    const webhookUrl = withPhone ? await phoneWebhookUrl(tenantId, user_id) : null;
    // deno-lint-ignore no-explicit-any
    const results: any[] = [];
    const found: string[] = [];
    let creditsUsed = 0;
    let noMatch = 0;
    let phoneRequested = 0;

    for (const batch of chunk(toProcess, BATCH)) {
      const res = await fetch(APOLLO_BULK_MATCH_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache', 'X-Api-Key': APOLLO_API_KEY },
        body: JSON.stringify({
          details: batch.map((c) => (phoneOnly && c.apollo_id ? { id: c.apollo_id } : { linkedin_url: c.linkedin_url })),
          ...(withPhone ? { reveal_phone_number: true, webhook_url: webhookUrl } : {}),
        }),
      });
      if (!res.ok) {
        console.error('Provider error:', res.status, (await res.text()).slice(0, 300));
        for (const c of batch) results.push({ candidate_id: c.id, success: false, error: 'lookup_failed' });
        continue;
      }
      const body = await res.json();
      // deno-lint-ignore no-explicit-any
      const matches: any[] = Array.isArray(body.matches) ? body.matches : [];
      const matched = matches.filter(Boolean).length;
      const cost = creditsFromResponse(body, matched * PERSON_CREDITS);
      creditsUsed += cost.credits;
      await recordCredits(supabase, {
        tenantId, kind: phoneOnly ? 'phone' : 'enrich', people: matched,
        credits: cost.credits, estimated: cost.estimated, userId: user_id,
        candidateId: batch.length === 1 ? batch[0].id : null,
        note: phoneOnly ? 'Find phone; 8 more per phone when it arrives'
          : requestBody.trigger_source ? `Find contact details (${String(requestBody.trigger_source).slice(0, 40)})`
          : withPhone ? 'Find contact details with phone' : 'Find contact details',
      });

      // Matches come back in the order asked; check by link or id when they say.
      for (let i = 0; i < batch.length; i++) {
        const c = batch[i];
        const person = matches.find((p) => p && ((c.apollo_id && p.id === c.apollo_id) || (c.linkedin_url && norm(p.linkedin_url) === norm(c.linkedin_url))))
          ?? (matches[i] && !batch.some((o) => o !== c && o.linkedin_url && norm(matches[i]?.linkedin_url) === norm(o.linkedin_url)) ? matches[i] : null);
        if (!person) {
          noMatch++;
          // Nothing is charged and nothing is saved: asking again costs nothing.
          results.push({ candidate_id: c.id, success: false, error: 'no_match' });
          continue;
        }
        const fields = apolloPersonFields(person);
        const applied = await applyCandidateUpdate(supabase, c.id, 'apollo', {
          ...fields, apollo_collected_at: true,
        }, { mode: 'refresh', actor: user_id });
        if (!applied) {
          results.push({ candidate_id: c.id, success: false, error: 'save_failed' });
          continue;
        }
        await addHistoryIfEmpty(supabase, c.id, person);
        if (withPhone) phoneRequested++;
        found.push(c.id);
        results.push({
          candidate_id: c.id,
          success: true,
          found: {
            email: !!person.email,
            phone: !!fields.phone,
            title: !!person.title,
            work_history: Array.isArray(person.employment_history) && person.employment_history.length > 0,
            location: !!(person.city || person.country),
          },
          phone_requested: withPhone && !fields.phone,
        });
      }
    }

    // What was found is what Gio Fit reads: re-score their open jobs.
    let rescored = 0;
    if (found.length && !phoneOnly) {
      const { data, error } = await supabase.rpc('contact_details_rescore', { _candidates: found });
      if (error) console.error('contact_details_rescore failed:', error.message);
      else rescored = Number(data) || 0;
    }

    return json({
      results,
      enriched_count: found.length,
      no_match: noMatch,
      credits_used: creditsUsed,
      credits_remaining: Math.max(0, status.remaining - creditsUsed),
      cycle_end: status.cycle_end,
      phone_requested: phoneRequested,
      already_enriched: alreadyEnriched,
      missing_linkedin: noLinkedIn,
      not_allowed: notAllowed,
      skipped_for_credits: leftForCredits,
      other_workspace: eligible.length - sameTenant.length,
      rescored,
    });
  } catch (error) {
    console.error('Find contact details error:', (error as Error).message);
    return json({ error: 'Couldn’t find contact details', error_code: 'FAILED' }, 500);
  }
});

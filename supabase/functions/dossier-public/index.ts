// Public candidate dossier, resolved by share token.
//
// Two actions, both anonymous:
//   resolve  — returns a CLIENT-READY payload only. Weights, contributions,
//              nulled dimensions, the weighted-mean total, rubric mechanics,
//              validation priorities, salary dimensions and salary validation
//              points are stripped HERE, server-side, so they never reach the
//              browser at all. There is no mode switch on the wire.
//   feedback — records the client's decision and tells the owning recruiter.
//
// A token that exists but is off/deactivated resolves to { state: 'deactivated' }
// so the page can render the canonical empty state. A token that never existed
// 404s — we do not confirm the existence of tokens that were never issued.

import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "npm:@supabase/supabase-js@2";
import { Resend } from "npm:resend@2.0.0";
import { atsLayout, esc, gioContent } from "../_shared/atsEmail.ts";
import { marked } from "npm:marked@12.0.2";

const FROM = "Gio <noreply@app.gogio.io>";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
const NOT_FOUND = () => json(404, { error: "not_found" });

function admin() {
  return createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    { auth: { persistSession: false } },
  );
}

const SALARY = /salary|compensation|remuneration|\bpay\b/i;
const MECHANICS = /points?|weight\w*|scor\w*|calculation|rubric/i;

/** Strips every internal-only field out of the stored analysis. */
function clientReadyAnalysis(raw: Record<string, unknown>) {
  const dimensions = (Array.isArray(raw.dimensions) ? raw.dimensions : [])
    .filter((d: any) => d && typeof d === "object")
    .filter((d: any) => d.score !== null && d.score !== undefined)
    .filter((d: any) => !SALARY.test(String(d.name ?? "")))
    .map((d: any) => ({
      // Deliberately absent: weight, contribution, verdict mechanics.
      name: String(d.name ?? ""),
      score: Number(d.score),
      insight: typeof d.insight === "string" ? d.insight : null,
      matches: Array.isArray(d.matches) ? d.matches.map(String) : [],
      gaps: Array.isArray(d.gaps) ? d.gaps.map(String) : [],
    }));

  const validation_points = (Array.isArray(raw.validation_points) ? raw.validation_points : [])
    .filter((p: any) => p && typeof p === "object")
    .filter((p: any) => !SALARY.test(`${p.question ?? ""} ${p.reason ?? ""}`))
    .map((p: any) => ({
      // No priority — the client has no use for our triage order.
      question: String(p.question ?? ""),
      reason: typeof p.reason === "string" && p.reason.trim() && !MECHANICS.test(p.reason)
        ? p.reason.trim()
        : "The written record does not settle this either way.",
      suggested_stage: typeof p.suggested_stage === "string" ? p.suggested_stage : "",
    }))
    .filter((p: any) => p.question);

  const skill_evidence = Array.isArray(raw.skill_evidence)
    ? raw.skill_evidence.map((entry: any) => ({
      skill: String(entry?.skill ?? ""),
      status: entry?.status,
      evidence: typeof entry?.evidence === "string" ? entry.evidence : null,
      source: typeof entry?.source === "string" ? entry.source : null,
      // The job's priority for the skill (must / nice / bonus), so the client sees the same colours.
      priority: ["must", "nice", "bonus"].includes(entry?.priority) ? entry.priority : undefined,
    })).filter((entry: any) => entry.skill)
    : undefined;

  // Source languages only — the client cannot hover a provenance chip, so the
  // names of the languages the CV was written in travel with the payload.
  const detected = raw.detected_languages as any;
  const detected_languages = detected && Array.isArray(detected.sources)
    ? {
      sources: detected.sources
        .filter((s: any) => s && typeof s === "object")
        .map((s: any) => ({
          label: String(s.label ?? ""),
          code: String(s.code ?? ""),
          name: String(s.name ?? ""),
        }))
        .filter((s: any) => s.name),
    }
    : undefined;

  return {
    overall_score: Number(raw.overall_score ?? 0),
    confidence: raw.confidence ?? "medium",
    profile_summary: typeof raw.profile_summary === "string" ? raw.profile_summary : undefined,
    executive_summary: typeof raw.executive_summary === "string" ? raw.executive_summary : "",
    dimensions,
    validation_points,
    ...(skill_evidence ? { skill_evidence } : {}),
    ...(detected_languages ? { detected_languages } : {}),
  };
}

async function recruiterRecipients(supabase: any, jobId: string, createdBy: string | null) {
  const ids = new Set<string>();
  if (createdBy) ids.add(createdBy);
  const { data } = await supabase
    .from("job_assignments")
    .select("user_id, role")
    .eq("job_id", jobId)
    .is("deleted_at", null);
  for (const row of data ?? []) {
    if (row.role === "recruiter" && row.user_id) ids.add(row.user_id);
  }
  return [...ids];
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return NOT_FOUND();

  const supabase = admin();

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NOT_FOUND();
  }

  // Internal call from the client pipeline function: resolves the same
  // client-ready payload by association, independent of this link's switch.
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const internal = body?.action === "internal_resolve" &&
    typeof body?.association_id === "string" &&
    req.headers.get("x-internal-key") === serviceKey && serviceKey.length > 0;
    const pipelineSection = internal && ["application", "recruiting", "offers", "hired", "rejected"].includes(String(body?.pipeline_section))
      ? String(body.pipeline_section)
      : "recruiting";

  const token = typeof body?.token === "string" ? body.token.trim() : "";
  const action = internal ? "resolve" : String(body?.action ?? "resolve");
  if (!internal && (!token || !/^[a-f0-9]{8,64}$/i.test(token))) return NOT_FOUND();

  try {
    const shareQuery = supabase
      .from("dossier_shares")
      .select("id, association_id, is_public, deactivated_at, deactivated_reason, view_count, last_viewed_at");
    const { data: share } = internal
      ? await shareQuery.eq("association_id", body.association_id).maybeSingle()
      : await shareQuery.eq("token", token).maybeSingle();

    // Never issued → a genuine 404.
    if (!share) return NOT_FOUND();

    const { data: assoc } = await supabase
      .from("job_candidate_associations")
      .select("id, job_id, candidate_id, status, current_stage_id, entered_stage_at, rejected_at, offered_at, hired_at")
      .eq("id", share.association_id)
      .maybeSingle();
    if (!assoc) return NOT_FOUND();

    const { data: job } = await supabase
      .from("jobs")
      .select("id, title, status, tenant_id, created_by, organization_id, must_have_skills, skills, skill_priorities")
      .eq("id", assoc.job_id)
      .maybeSingle();
    if (!job) return NOT_FOUND();

    const { data: tenant } = await supabase
      .from("tenants")
      .select("name")
      .eq("id", job.tenant_id)
      .maybeSingle();
    const { data: careers } = await supabase
      .from("careers_page_settings")
      .select("logo_url")
      .eq("tenant_id", job.tenant_id)
      .maybeSingle();

    const workspaceName = tenant?.name || "This agency";

    const terminalAssociation = ["rejected", "withdrawn"].includes(String(assoc.status ?? "").toLowerCase());
    const progressedAssociation = ["offer", "offered", "hired"].includes(String(assoc.status ?? "").toLowerCase());
    const live = internal
      ? job.status === "open" && (pipelineSection === "rejected" ? terminalAssociation : !terminalAssociation)
      : share.is_public &&
        !share.deactivated_at &&
        !assoc.rejected_at &&
        !terminalAssociation &&
        (job.status === "open" || progressedAssociation);

    if (!live) {
      const { data: owner } = job.created_by
        ? await supabase.from("profiles").select("email").eq("user_id", job.created_by).maybeSingle()
        : { data: null };
      return json(200, {
        state: "deactivated",
        workspace_name: workspaceName,
        contact_email: owner?.email ?? null,
        brand: { agency_name: workspaceName, logo_url: careers?.logo_url ?? null },
      });
    }

    /* -------------------------------------------------------------- FEEDBACK */
    if (action === "feedback") {
      const decision = String(body?.decision ?? "");
      if (decision !== "interview_requested" && decision !== "not_a_fit") return NOT_FOUND();
      const note = typeof body?.note === "string" ? body.note.slice(0, 2000) : null;
      const reasons = Array.isArray(body?.reasons)
        ? body.reasons.filter((r: unknown) => typeof r === "string").slice(0, 12).map((r: string) => r.slice(0, 80))
        : [];
      const userAgent = req.headers.get("user-agent") ?? null;

      // The write itself happens inside a security definer routine: it re-checks the
      // token, refuses a second answer, writes the activity entry and notifies the
      // recruiters. Anonymous callers never touch the table directly.
      const { data: recorded, error } = await supabase.rpc("record_dossier_decision", {
        _token: token,
        _decision: decision,
        _reasons: reasons,
        _note: note,
        _user_agent: userAgent,
      });
      if (error) throw error;
      const result = (recorded ?? {}) as Record<string, unknown>;
      if (result.error === "decision_already_recorded") return json(409, { error: "decision_already_recorded" });
      if (result.error) return NOT_FOUND();
      const row = result as { id: string; decision: string; created_at: string };

      const { data: candidate } = await supabase
        .from("candidates")
        .select("candidate_name")
        .eq("id", assoc.candidate_id)
        .maybeSingle();
      const candidateName = candidate?.candidate_name || "A candidate";
      const headline = decision === "interview_requested"
        ? `Interview requested for ${candidateName}`
        : `${candidateName} marked not a fit`;

      // In-app notification and the activity entry are already written by the
      // routine above; the email is the one thing it cannot send.
      const recipients = await recruiterRecipients(supabase, assoc.job_id, job.created_by);


      const key = Deno.env.get("RESEND_API_KEY");
      if (key && recipients.length > 0) {
        const { data: profiles } = await supabase
          .from("profiles")
          .select("email")
          .in("user_id", recipients);
        const to = (profiles ?? []).map((p: any) => p.email).filter(Boolean);
        if (to.length > 0) {
          try {
            await new Resend(key).emails.send({
              from: FROM,
              to,
              subject: headline,
              html: atsLayout({
                preheader: `${headline}${job.title ? ` (${job.title})` : ""}, from the dossier link you shared.`,
                product: "Dossiers",
                eyebrow: decision === "interview_requested" ? "Interview requested" : "Not a fit",
                title: headline,
                lead: `The client answered on the dossier link you shared${job.title ? ` for <strong style="color:#1F2230;font-weight:600">${esc(job.title)}</strong>` : ""}.`,
                body: gioContent(
                  (reasons.length
                    ? `<p><strong>Reasons:</strong> ${reasons.map((r: string) => esc(r)).join(" &middot; ")}</p>`
                    : "") + (note ? `<p><strong>Their note:</strong> &ldquo;${esc(note)}&rdquo;</p>` : ""),
                ),
                note: "Recorded on the link we shared. We don't know which person at the client answered.",
                why: "You're getting this because you're a recruiter on this job.",
              }),
            } as never);
          } catch (mailError) {
            console.error("[dossier-public] email", mailError);
          }
        }
      }

      return json(200, {
        state: "recorded",
        decision: row.decision,
        created_at: row.created_at,
        reasons,
        note,
      });

    }

    /* --------------------------------------------------------------- RESOLVE */
    const [{ data: candidate }, { data: experience }, { data: education }, { data: feedback }, { data: currentStage }, { data: offer }, { data: bookings }] =
      await Promise.all([
        supabase
          .from("candidates")
          .select("candidate_name, linkedin_url, role_current, current_job_title, company_current, location_city, location_state, location_country, profile_summary, skills, salary_amount, salary_currency, salary_period")
          .eq("id", assoc.candidate_id)
          .maybeSingle(),
        supabase
          .from("candidate_work_experience")
          .select("id, job_title, company_name, location, start_date, end_date, is_current, description, standardized_title")
          .eq("candidate_id", assoc.candidate_id)
          .order("is_current", { ascending: false })
          .order("start_date", { ascending: false }),
        supabase
          .from("candidate_education")
          .select("id, institution_name, degree_type, field_of_study, start_date, end_date")
          .eq("candidate_id", assoc.candidate_id)
          .order("end_date", { ascending: false }),
        supabase
          .from("dossier_feedback")
          .select("decision, created_at, reasons, note")
          .eq("share_id", share.id)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
        assoc.current_stage_id
          ? supabase
            .from("job_hiring_stages")
            .select("custom_stage_name, job_stages(stage_name, stage_type)")
            .eq("id", assoc.current_stage_id)
            .maybeSingle()
          : Promise.resolve({ data: null }),
        supabase
          .from("offer_letters")
          .select("sent_at, updated_at, field_values")
          .eq("candidate_id", assoc.candidate_id)
          .eq("job_id", assoc.job_id)
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from("scheduled_bookings")
          .select("scheduled_start, status, job_hiring_stage_id")
          .eq("job_candidate_association_id", assoc.id)
          .eq("status", "confirmed")
          .gte("scheduled_start", new Date().toISOString())
          .order("scheduled_start", { ascending: true })
          .limit(1),
      ]);

    const stageType = String((currentStage as any)?.job_stages?.stage_type ?? "");
    const latestFeedback = feedback as { decision?: string; created_at?: string } | null;
    let clientStage: "awaiting" | "requested" | "declined" | "interviewing" | "offer" | "hired" | "closed" = "awaiting";
    let occurredAt: string | null = null;
    if (pipelineSection === "rejected") {
      clientStage = "closed";
      occurredAt = assoc.rejected_at;
    } else if (assoc.status === "hired" || assoc.hired_at) {
      clientStage = "hired";
      occurredAt = assoc.hired_at;
    } else if (["offer", "offered"].includes(String(assoc.status)) || stageType === "offer" || assoc.offered_at) {
      clientStage = "offer";
      occurredAt = (offer as any)?.sent_at || assoc.offered_at || (offer as any)?.updated_at || assoc.entered_stage_at;
    } else if (stageType === "interview") {
      clientStage = "interviewing";
      occurredAt = assoc.entered_stage_at;
    } else if (latestFeedback?.decision === "interview_requested") {
      clientStage = "requested";
      occurredAt = latestFeedback.created_at ?? null;
    } else if (latestFeedback?.decision === "not_a_fit") {
      clientStage = "declined";
      occurredAt = latestFeedback.created_at ?? null;
    }
    const nextBooking = (bookings ?? [])[0] as any;
    const startDate = typeof (offer as any)?.field_values?.start_date === "string"
      ? (offer as any).field_values.start_date
      : null;

    const { data: assocFit } = await supabase
      .from("job_candidate_associations")
      .select("ai_fit_score, ai_fit_analysis, ai_fit_generated_at, ai_fit_output_language")
      .eq("id", assoc.id)
      .maybeSingle();

    const { data: scorecardRows } = await supabase
      .from("job_stage_scorecards")
      .select("id, stage_instance_id, created_by, rating, general_overview, created_at, updated_at, is_ai_draft")
      .eq("association_id", assoc.id)
      .eq("is_ai_draft", false)
      .not("rating", "is", null)
      .not("general_overview", "is", null)
      .order("created_at", { ascending: false });

    const submittedScorecards = (scorecardRows ?? []).filter((row: any) =>
      typeof row.general_overview === "string" && row.general_overview.trim().length > 0
    );
    const authorIds = [...new Set(submittedScorecards.map((row: any) => row.created_by).filter(Boolean))];
    const stageIds = [...new Set(submittedScorecards.map((row: any) => row.stage_instance_id).filter(Boolean))];
    const [{ data: authorProfiles }, { data: hiringStages }] = await Promise.all([
      authorIds.length
        ? supabase.from("profiles").select("user_id, first_name, last_name, title").in("user_id", authorIds)
        : Promise.resolve({ data: [] }),
      stageIds.length
        ? supabase.from("job_hiring_stages").select("id, custom_stage_name, stage_id").in("id", stageIds)
        : Promise.resolve({ data: [] }),
    ]);
    const baseStageIds = [...new Set((hiringStages ?? []).map((stage: any) => stage.stage_id).filter(Boolean))];
    const { data: baseStages } = baseStageIds.length
      ? await supabase.from("job_stages").select("id, stage_name").in("id", baseStageIds)
      : { data: [] };
    const authorById = new Map((authorProfiles ?? []).map((profile: any) => [profile.user_id, profile]));
    const baseStageById = new Map((baseStages ?? []).map((stage: any) => [stage.id, stage.stage_name]));
    const stageById = new Map((hiringStages ?? []).map((stage: any) => [
      stage.id,
      stage.custom_stage_name || baseStageById.get(stage.stage_id) || "Interview",
    ]));
    const sanitizeScorecardHtml = (value: string) => {
      const hasHtmlTags = /<\/?[a-z][\s\S]*>/i.test(value);
      const rendered = hasHtmlTags ? value : marked.parse(value, { gfm: true, breaks: true });
      const html = typeof rendered === "string" ? rendered : value;
      return html
      .replace(/<!--([\s\S]*?)-->/g, "")
      .replace(/<(script|style|iframe|object|embed|svg|form)[^>]*>[\s\S]*?<\/\1\s*>/gi, "")
      .replace(/<(?!\/?(?:p|br|strong|b|em|i|u|h[1-6]|ul|ol|li|blockquote|div)\b)[^>]*>/gi, "")
      .replace(/<(p|br|strong|b|em|i|u|h[1-6]|ul|ol|li|blockquote|div)\b[^>]*>/gi, "<$1>")
      .replace(/<\/(p|strong|b|em|i|u|h[1-6]|ul|ol|li|blockquote|div)\s*>/gi, "</$1>");
    };

    const scorecards = submittedScorecards.map((row: any) => {
      const author = authorById.get(row.created_by) as any;
      const takeawayHtml = sanitizeScorecardHtml(String(row.general_overview));
      return {
        id: row.id,
        interviewerName: [author?.first_name, author?.last_name].filter(Boolean).join(" ") || "Interviewer",
        interviewerRole: author?.title || null,
        submittedAt: row.updated_at || row.created_at,
        stage: stageById.get(row.stage_instance_id) || "Interview",
        rating: row.rating,
        takeawayHtml,
        takeawayParagraphs: takeawayHtml
          .replace(/<\/(?:p|div|li|blockquote|h[1-6])>|<br\s*\/?>/gi, "\n")
          .replace(/<[^>]*>/g, "")
          .replace(/&nbsp;/gi, " ")
          .replace(/&amp;/gi, "&")
          .replace(/&lt;/gi, "<")
          .replace(/&gt;/gi, ">")
          .split(/\n+/)
          .map((paragraph: string) => paragraph.replace(/\s+/g, " ").trim())
          .filter(Boolean),
      };
    });

    if (!assocFit?.ai_fit_analysis || assocFit.ai_fit_score === null) {
      // Pipeline view: the candidate is valid, their assessment just isn't ready.
      if (internal) {
        return json(200, {
          state: "preparing",
          workspace_name: workspaceName,
          brand: { agency_name: workspaceName, logo_url: careers?.logo_url ?? null },
        });
      }
      return json(200, {
        state: "deactivated",
        workspace_name: workspaceName,
        contact_email: null,
        brand: { agency_name: workspaceName, logo_url: careers?.logo_url ?? null },
      });
    }

    // Read receipt, debounced by the caller (one per browser session).
    if (body?.count_view === true) {
      await supabase.rpc("record_dossier_view", { _token: token });
    }

    let preparedBy = workspaceName;
    if (job.created_by) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("first_name, last_name")
        .eq("user_id", job.created_by)
        .maybeSingle();
      const full = [profile?.first_name, profile?.last_name].filter(Boolean).join(" ").trim();
      if (full) preparedBy = full;
    }

    // Every job skill, coloured by its priority on the client's page (2026-10-14).
    const requiredSkills = (Array.isArray(job.skills) ? job.skills : []).map(String);
    const skillPriorities = job.skill_priorities && typeof job.skill_priorities === "object" ? job.skill_priorities : {};

    const roleLine = [
      candidate?.role_current || candidate?.current_job_title,
      candidate?.company_current,
    ].filter(Boolean).join(" at ");
    const salaryAmount = Number(candidate?.salary_amount);
    const salaryExpectation = Number.isFinite(salaryAmount) && salaryAmount > 0
      ? `${candidate?.salary_currency || "USD"} ${salaryAmount.toLocaleString("en-GB")} / ${candidate?.salary_period || "year"}`
      : null;

    const { data: allFiles } = await supabase
      .from("candidate_attachments")
      .select("id, file_name, file_url, file_type, file_size_bytes, created_at, is_resume, superseded_by")
      .eq("candidate_id", assoc.candidate_id)
      .order("created_at", { ascending: false })
      .limit(100);
    // Resumes are never shown to clients — current, superseded, or same-named copies.
    const resumeNames = new Set((allFiles ?? []).filter((f) => f.is_resume).map((f) => String(f.file_name).toLowerCase()));
    const supersededTargets = new Set((allFiles ?? []).map((f) => f.superseded_by).filter(Boolean));
    // Home tasks (2026-12-17): what the candidate handed in for a home-task stage
    // on this job, in its own section and only when the team left "Shown to the
    // client" on. Home-task files never sit in the general Files list.
    const { data: taskRows } = await supabase
      .from("home_tasks")
      .select("id, jhs_id, submitted_at, updated_submission_at, submitted_late, note, shown_to_client, job_hiring_stages(custom_stage_name, job_stages(stage_name)), home_task_items(id, kind, url, label, removed_at, attachment_id, candidate_attachments(id, file_name, file_url, file_type, file_size_bytes, created_at))")
      .eq("association_id", assoc.id)
      .not("submitted_at", "is", null);
    const isHomeTaskFile = (url: string) => /^[^/]+\/home-task\//.test(String(url));
    const rawFiles = (allFiles ?? []).filter((f) =>
      !f.is_resume && !f.superseded_by && !supersededTargets.has(f.id) &&
      !resumeNames.has(String(f.file_name).toLowerCase()) && !isHomeTaskFile(f.file_url)
    ).slice(0, 50);
    type TaskRow = {
      id: string;
      submitted_at: string;
      updated_submission_at: string | null;
      submitted_late: boolean;
      note: string | null;
      shown_to_client: boolean;
      job_hiring_stages: { custom_stage_name: string | null; job_stages: { stage_name: string } | null } | null;
      home_task_items: Array<{
        id: string;
        kind: "file" | "link";
        url: string | null;
        label: string | null;
        removed_at: string | null;
        candidate_attachments: { id: string; file_name: string; file_url: string; file_type: string | null; file_size_bytes: number | null; created_at: string } | null;
      }>;
    };
    const homeTasks = (await Promise.all(((taskRows ?? []) as unknown as TaskRow[])
      .filter((t) => t.shown_to_client)
      .map(async (t) => {
        const live = (t.home_task_items ?? []).filter((i) => !i.removed_at);
        const taskFiles = (await Promise.all(live.filter((i) => i.kind === "file" && i.candidate_attachments).map(async (i) => {
          const a = i.candidate_attachments!;
          const { data: signed } = await supabase.storage.from("candidate-attachments").createSignedUrl(a.file_url, 3600);
          if (!signed?.signedUrl) return null;
          return { id: a.id, name: a.file_name, type: a.file_type, size: a.file_size_bytes, created_at: a.created_at, url: signed.signedUrl };
        }))).filter(Boolean);
        const links = live.filter((i) => i.kind === "link" && i.url).map((i) => ({ id: i.id, url: i.url, label: i.label }));
        if (!taskFiles.length && !links.length) return null;
        return {
          id: t.id,
          stage_name: t.job_hiring_stages?.custom_stage_name || t.job_hiring_stages?.job_stages?.stage_name || "Home task",
          handed_in_at: t.updated_submission_at || t.submitted_at,
          late: t.submitted_late,
          note: t.note,
          files: taskFiles,
          links,
        };
      }))).filter(Boolean);
    const files = (await Promise.all((rawFiles ?? []).map(async (f) => {
      const { data: signed } = await supabase.storage.from("candidate-attachments").createSignedUrl(f.file_url, 3600);
      if (!signed?.signedUrl) return null;
      return { id: f.id, name: f.file_name, type: f.file_type, size: f.file_size_bytes, created_at: f.created_at, url: signed.signedUrl };
    }))).filter(Boolean);

    return json(200, {
      state: "live",
      brand: { agency_name: workspaceName, logo_url: careers?.logo_url ?? null },
      workspace_name: workspaceName,
      prepared_by: preparedBy,
      prepared_on: assocFit.ai_fit_generated_at ?? new Date().toISOString(),
      job_title: job.title ?? "",
      candidate: {
        name: candidate?.candidate_name ?? "Candidate",
        linkedin_url: candidate?.linkedin_url ?? null,
        role_line: roleLine || null,
        location: [candidate?.location_city, candidate?.location_state, candidate?.location_country]
          .filter(Boolean).join(", ") || null,
        profile_summary: candidate?.profile_summary ?? null,
        skills: Array.isArray(candidate?.skills) ? candidate!.skills.map(String) : [],
      },
      required_skills: requiredSkills,
      skill_priorities: skillPriorities,
      salary_expectation: salaryExpectation,
      files,
      home_tasks: homeTasks,
      score: Number(assocFit.ai_fit_score),
      output_language: assocFit.ai_fit_output_language ?? null,
      analysis: clientReadyAnalysis(assocFit.ai_fit_analysis as Record<string, unknown>),
      work_experience: experience ?? [],
      education: education ?? [],
      scorecards,
      feedback: feedback ?? null,
      client_stage: {
        key: clientStage,
        occurred_at: occurredAt,
        next_interview_at: nextBooking?.scheduled_start ?? null,
        next_interview_label: (currentStage as any)?.custom_stage_name || (currentStage as any)?.job_stages?.stage_name || null,
        start_date: startDate,
      },
    });
  } catch (error) {
    console.error("[dossier-public]", error);
    return json(500, { error: "server_error" });
  }
});

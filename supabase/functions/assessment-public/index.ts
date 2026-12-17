// The candidate's home task page (/task/<code>), 2026-12-17. No sign-in: the
// code is the key. Everything goes through the database's home_task_public_*
// functions (service role only), which decide what the code may do.
//
// POST { action: 'view', code }
//   -> the page: brief, brief files (one-hour links), deadline, state and what
//      the candidate already handed in (their own files with one-hour links).
//      The first view is recorded as opened.
// POST { action: 'upload', code, file_name, content_type, size }
//   -> { path, token, signed_url }: a one-time upload into the candidate's own
//      folder for this task, while the task takes files.
// POST { action: 'submit', code, files: [{ path, name, size, type } | { item_id }], links: [{ url, label }], note }
//   -> the page as above after handing in. Refusals come back as { error }
//      in the candidate's words, never the database's codes.
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { createSecureCorsHeaders, handleSecureCorsPreFlight, withRequestCors } from "../_shared/cors.ts";
import {
  BRIEF_BUCKET,
  extOf,
  HOME_TASK_BUCKET,
  homeTaskFileProblem,
  normalCode,
  submitErrorText,
} from "../_shared/homeTask.ts";

const corsHeaders = createSecureCorsHeaders();
type Admin = ReturnType<typeof createClient>;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function clientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for") ?? "";
  return xff.split(",")[0]?.trim() || req.headers.get("cf-connecting-ip") || "unknown";
}

async function allowed(supabase: Admin, scope: string, key: string, max: number): Promise<boolean> {
  try {
    const { data } = await supabase.rpc("chat_bump_rate_limit", {
      p_scope: scope,
      p_scope_key: key,
      p_window_seconds: 3600,
      p_max: max,
    });
    const row = Array.isArray(data) ? data[0] : data;
    return row?.allowed !== false;
  } catch {
    return true; // the limiter fails open
  }
}

interface View {
  id: string;
  candidate_id: string;
  tenant_id: string;
  state: string;
  closed_reason: string | null;
  due_at: string | null;
  submitted_at: string | null;
  updated_submission_at: string | null;
  submitted_late: boolean;
  note: string | null;
  candidate_first_name: string;
  job_title: string;
  stage_name: string;
  brief: string | null;
  accepts: "files" | "links" | "both";
  brief_files: Array<{ id: string; name: string; path: string; type: string | null; size: number | null }>;
  items: Array<{ id: string; kind: "file" | "link"; url: string | null; label: string | null; name: string | null; size: number | null; type: string | null }>;
}

/** What the page gets: no internal ids beyond the items', links signed for an hour. */
async function pageFor(supabase: Admin, v: View) {
  const briefFiles = await Promise.all(
    (v.brief_files ?? []).map(async (f) => {
      const { data } = await supabase.storage.from(BRIEF_BUCKET).createSignedUrl(f.path, 3600);
      return { id: f.id, name: f.name, type: f.type, size: f.size, url: data?.signedUrl ?? null };
    }),
  );

  const fileIds = (v.items ?? []).filter((i) => i.kind === "file").map((i) => i.id);
  const paths = new Map<string, string>();
  if (fileIds.length) {
    const { data } = await supabase
      .from("home_task_items")
      .select("id, candidate_attachments(file_url)")
      .in("id", fileIds);
    for (const row of (data ?? []) as Array<{ id: string; candidate_attachments: { file_url: string } | null }>) {
      if (row.candidate_attachments?.file_url) paths.set(row.id, row.candidate_attachments.file_url);
    }
  }
  const items = await Promise.all(
    (v.items ?? []).map(async (i) => {
      if (i.kind === "link") return { id: i.id, kind: i.kind, url: i.url, label: i.label };
      const path = paths.get(i.id);
      const { data } = path
        ? await supabase.storage.from(HOME_TASK_BUCKET).createSignedUrl(path, 3600)
        : { data: null };
      return { id: i.id, kind: i.kind, name: i.name, size: i.size, type: i.type, url: data?.signedUrl ?? null };
    }),
  );

  const [{ data: tenant }, { data: careers }] = await Promise.all([
    supabase.from("tenants").select("name").eq("id", v.tenant_id).maybeSingle(),
    supabase.from("careers_page_settings").select("logo_url").eq("tenant_id", v.tenant_id).maybeSingle(),
  ]);

  return {
    brand: { agency_name: (tenant as { name?: string } | null)?.name || "Virgilio", logo_url: (careers as { logo_url?: string } | null)?.logo_url ?? null },
    state: v.state,
    closed_reason: v.closed_reason,
    due_at: v.due_at,
    submitted_at: v.submitted_at,
    updated_submission_at: v.updated_submission_at,
    submitted_late: v.submitted_late,
    note: v.note,
    first_name: v.candidate_first_name,
    job_title: v.job_title,
    stage_name: v.stage_name,
    brief: v.brief,
    accepts: v.accepts,
    brief_files: briefFiles,
    items,
  };
}

serve(withRequestCors(async (req) => {
  const preflight = handleSecureCorsPreFlight(req, corsHeaders);
  if (preflight) return preflight;
  if (req.method !== "POST") return json(405, { error: "Use POST." });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  );

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json(400, { error: "That request couldn't be read." });
  }

  const code = normalCode(body.code);
  if (!code) return json(404, { error: "This link doesn't open a home task." });
  const ip = clientIp(req);
  const action = String(body.action ?? "view");

  if (action === "view") {
    if (!(await allowed(supabase, "home_task_view", ip, 300))) {
      return json(429, { error: "Too many requests from here. Try again in a little while." });
    }
    const { data, error } = await supabase.rpc("home_task_public_view", { _code: code, _record_open: true });
    if (error) {
      console.error("[assessment-public] view failed", error.code);
      return json(500, { error: "This page couldn't load. Try again." });
    }
    if (!data) return json(404, { error: "This link doesn't open a home task." });
    return json(200, await pageFor(supabase, data as View));
  }

  if (action === "upload") {
    if (!(await allowed(supabase, "home_task_upload", ip, 60))) {
      return json(429, { error: "Too many uploads from here. Try again in a little while." });
    }
    const fileName = String(body.file_name ?? "").slice(0, 240);
    const size = Number(body.size);
    const problem = homeTaskFileProblem(fileName, size);
    if (problem) return json(400, { error: problem });

    const { data, error } = await supabase.rpc("home_task_public_view", { _code: code, _record_open: false });
    if (error) return json(500, { error: "The upload couldn't start. Try again." });
    const v = data as View | null;
    if (!v) return json(404, { error: "This link doesn't open a home task." });
    if (v.state === "closed") return json(409, { error: submitErrorText("GHT02", undefined) });
    if (v.state === "locked") return json(409, { error: submitErrorText("GHT03", undefined) });
    if (v.accepts === "links") return json(400, { error: "This home task takes links only." });

    const path = `${v.candidate_id}/home-task/${v.id}/${crypto.randomUUID()}.${extOf(fileName)}`;
    const { data: signed, error: signError } = await supabase.storage.from(HOME_TASK_BUCKET).createSignedUploadUrl(path);
    if (signError || !signed) {
      console.error("[assessment-public] couldn't sign an upload", signError?.message);
      return json(500, { error: "The upload couldn't start. Try again." });
    }
    return json(200, { path, token: signed.token, signed_url: signed.signedUrl });
  }

  if (action === "submit") {
    if (!(await allowed(supabase, "home_task_submit", ip, 30))) {
      return json(429, { error: "Too many requests from here. Try again in a little while." });
    }
    const files = Array.isArray(body.files) ? body.files.slice(0, 21) : [];
    const links = Array.isArray(body.links) ? body.links.slice(0, 11) : [];
    const note = typeof body.note === "string" ? body.note.slice(0, 2000) : null;
    const clean = files.map((f) => {
      const o = (f ?? {}) as Record<string, unknown>;
      if (typeof o.item_id === "string") return { item_id: o.item_id };
      return {
        path: String(o.path ?? ""),
        name: String(o.name ?? "").slice(0, 240),
        size: Number(o.size) || null,
        type: typeof o.type === "string" ? o.type.slice(0, 120) : null,
      };
    });
    const cleanLinks = links.map((l) => {
      const o = (l ?? {}) as Record<string, unknown>;
      return { url: String(o.url ?? "").trim().slice(0, 2000), label: typeof o.label === "string" ? o.label.slice(0, 200) : null };
    });
    const { data, error } = await supabase.rpc("home_task_public_submit", {
      _code: code,
      _files: clean,
      _links: cleanLinks,
      _note: note,
    });
    if (error) {
      const known = error.code && /^GHT0[2-5]$/.test(error.code);
      if (!known) console.error("[assessment-public] submit failed", error.code, error.message);
      return json(known ? 409 : 500, { error: submitErrorText(error.code, error.message) });
    }
    return json(200, await pageFor(supabase, data as View));
  }

  return json(400, { error: "That request couldn't be read." });
}));

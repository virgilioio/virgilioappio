// Candidate replies (2026-11-30): the email that shows a candidate's reply. The
// minute job calls this (x-internal-secret) only when one is due; it claims each
// (candidate_reply_claim: the database decided who hears about it and when, the
// bell has already rung), sends it unless the person turned these emails off,
// and marks it sent. A failure is released and retried, up to five times.
// ASCII only.
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { adminClient, appBase } from "../_shared/referenceTokens.ts";
import { replyMessage, type Alert } from "./email.ts";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

async function sendEmail(to: string, subject: string, html: string, text: string) {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) throw new Error("RESEND_API_KEY missing");
  const address = Deno.env.get("EMAIL_DEFAULT_FROM_ADDRESS") || "noreply@app.gogio.io";
  const { Resend } = await import("npm:resend@2.0.0");
  const res = await new Resend(key).emails.send({ from: `Gio <${address}>`, to: [to], subject: subject.slice(0, 200), html, text });
  // deno-lint-ignore no-explicit-any
  const err = (res as any)?.error;
  if (err) throw new Error(JSON.stringify(err).slice(0, 400));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const expected = Deno.env.get("INTERNAL_FUNCTION_SECRET");
  if (!expected || req.headers.get("x-internal-secret") !== expected) return json(401, { error: "unauthorized" });
  const supabase = adminClient();
  const { data, error } = await supabase.rpc("candidate_reply_claim", { _limit: 50 });
  if (error) {
    console.error("candidate-reply-notify claim", error.message);
    return json(500, { error: "claim failed" });
  }
  let sent = 0;
  let skipped = 0;
  let failed = 0;
  for (const a of (data ?? []) as Alert[]) {
    try {
      if (!a.wants_email || !a.to_email) {
        skipped++;
      } else {
        const m = replyMessage(a, appBase());
        await sendEmail(a.to_email, m.subject, m.html, m.text);
        sent++;
      }
      await supabase.rpc("candidate_reply_finish", { _id: a.alert_id, _ok: true });
    } catch (err) {
      failed++;
      const msg = err instanceof Error ? err.message : String(err);
      console.error("candidate-reply-notify", a.alert_id, msg);
      await supabase.rpc("candidate_reply_finish", { _id: a.alert_id, _ok: false, _error: msg });
    }
  }
  return json(200, { sent, skipped, failed });
});

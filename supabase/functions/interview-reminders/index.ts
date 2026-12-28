// The reminder the day before an interview (2026-12-28). The ten-minute job calls
// this (x-internal-secret) only when someone is owed one; interview_reminder_claim
// decides who, from the booking as it is now. The candidate's comes from the lead
// interviewer's own mailbox, like the invite did, so a reply reaches them; when that
// mailbox can't send it goes from Gio with their address to reply to. Interviewers'
// come from Gio. A failure is retried, up to five times. ASCII only.
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { adminClient, appBase } from "../_shared/referenceTokens.ts";
import { reminderMessage, type ReminderRow } from "./message.ts";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

async function sendFromGio(to: string, subject: string, html: string, replyTo?: string | null) {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) throw new Error("RESEND_API_KEY missing");
  const address = Deno.env.get("EMAIL_DEFAULT_FROM_ADDRESS") || "noreply@app.gogio.io";
  const { Resend } = await import("npm:resend@2.0.0");
  const res = await new Resend(key).emails.send({
    from: `Gio <${address}>`, to: [to], subject, html, ...(replyTo ? { reply_to: replyTo } : {}),
  });
  // deno-lint-ignore no-explicit-any
  const err = (res as any)?.error;
  if (err) throw new Error(JSON.stringify(err).slice(0, 400));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const expected = Deno.env.get("INTERNAL_FUNCTION_SECRET");
  if (!expected || req.headers.get("x-internal-secret") !== expected) return json(401, { error: "unauthorized" });
  const supabase = adminClient();
  const { data, error } = await supabase.rpc("interview_reminder_claim", { _limit: 50 });
  if (error) {
    console.error("interview-reminders claim", error.message);
    return json(500, { error: "claim failed" });
  }
  let sent = 0;
  let failed = 0;
  for (const r of (data ?? []) as ReminderRow[]) {
    try {
      if (!r.to_email) throw new Error("no email address");
      const m = reminderMessage(r, appBase());
      let gone = false;
      if (r.recipient === "candidate" && r.lead_email) {
        const { error: mailError } = await supabase.functions.invoke("send-user-email", {
          body: { from_email: r.lead_email, to: [r.to_email], subject: m.subject, body_html: m.html },
        });
        gone = !mailError;
      }
      if (!gone) await sendFromGio(r.to_email, m.subject, m.html, r.recipient === "candidate" ? r.lead_email : null);
      sent++;
      await supabase.rpc("interview_reminder_finish", { _booking: r.booking_id, _recipient: r.recipient, _ok: true });
    } catch (err) {
      failed++;
      const msg = err instanceof Error ? err.message : String(err);
      console.error("interview-reminders", r.booking_id, msg);
      await supabase.rpc("interview_reminder_finish", { _booking: r.booking_id, _recipient: r.recipient, _ok: false, _error: msg });
    }
  }
  return json(200, { sent, failed });
});

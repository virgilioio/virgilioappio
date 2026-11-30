// The "{Candidate} replied" email (2026-11-30): who wrote, the job, when, the
// reply without the history it quotes, the files, and Reply in Gio. Gio ATS
// design (_shared/atsEmail.ts). Pure; tested from
// _shared/__tests__/replyText.test.ts. ASCII only in this file.
import { atsLayout, esc, personCard } from "../_shared/atsEmail.ts";
import { realFiles, replyText, textToHtml } from "../_shared/replyText.ts";

export type Alert = {
  alert_id: string;
  to_email: string | null;
  to_name: string | null;
  wants_email: boolean;
  time_zone: string | null;
  candidate_name: string;
  candidate_email: string | null;
  job_title: string | null;
  subject: string | null;
  body_text: string | null;
  body_html: string | null;
  received_at: string;
  attachments: { filename?: string; name?: string }[] | null;
  action_url: string;
  in_inbox: boolean;
};

const DOT = " &middot; ";

export function formatReceived(iso: string, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short",
    }).format(new Date(iso));
  } catch {
    return new Date(iso).toUTCString();
  }
}

export function replyMessage(a: Alert, base: string): { subject: string; html: string; text: string } {
  const name = a.candidate_name || "A candidate";
  const title = `${name} replied`;
  const subject = (a.subject ?? "").trim();
  const when = formatReceived(a.received_at, a.time_zone || "America/Mexico_City");
  const reply = replyText(a.body_text, a.body_html);
  const files = realFiles((a.attachments ?? []).map((f) => String(f?.filename ?? f?.name ?? "")).filter(Boolean));
  const url = base.replace(/\/+$/, "") + a.action_url;

  const message = reply.text
    ? `<div style="border-top:1px solid #F1F0EC;margin-top:16px;padding-top:16px;font-family:Inter,-apple-system,'Segoe UI',Arial,sans-serif;font-size:14px;line-height:1.6;color:#1F2230;word-break:break-word">${textToHtml(reply.text, esc)}</div>`
    : "";
  const more = reply.cut
    ? `<p style="margin:12px 0 0;font-family:Inter,Arial,sans-serif;font-size:12px;color:#6B7080">This is the start of a longer email. Read the rest in Gio.</p>`
    : "";
  const fileLine = files.length
    ? `<p style="margin:12px 0 0;font-family:Inter,Arial,sans-serif;font-size:12px;color:#6B7080">${esc(`${files.length} ${files.length === 1 ? "file" : "files"}: ${files.join(", ")}`)}</p>`
    : "";

  const html = atsLayout({
    preheader: reply.text ? reply.text.replace(/\s+/g, " ").slice(0, 140) : subject || title,
    product: "Candidate replies",
    eyebrow: "Reply",
    title,
    lead: [subject ? `<strong style="color:#1F2230;font-weight:600">${esc(subject)}</strong>` : "", esc(when) + (a.job_title ? DOT + esc(a.job_title) : "")]
      .filter(Boolean)
      .join("<br>"),
    card: personCard({ name, sub: a.candidate_email ?? "" }) + message + more + fileLine,
    cta: { label: a.in_inbox ? "Reply in Gio" : "Open in Gio", url },
    why: a.in_inbox
      ? `You're getting this because ${name} wrote to your mailbox. You can turn these emails off in Settings > Notifications.`
      : `You're getting this because ${name} replied to an email you sent from Gio. You can turn these emails off in Settings > Notifications.`,
  });

  const text = [
    title,
    subject,
    `${when}${a.job_title ? ` - ${a.job_title}` : ""}`,
    "",
    reply.text,
    reply.cut ? "\n(This is the start of a longer email. Read the rest in Gio.)" : "",
    files.length ? `\nFiles: ${files.join(", ")}` : "",
    "",
    `${a.in_inbox ? "Reply in Gio" : "Open in Gio"}: ${url}`,
  ]
    .filter((l, i) => l !== "" || i > 2)
    .join("\n");

  return { subject: subject ? `${title}: ${subject}` : title, html, text };
}

// What a candidate gets when an interview is booked (2026-12-28): the confirmation
// email, its subject, the calendar invite, and the reminder the day before.
// create-booking and interview-reminders send exactly this, and the Schedule
// Interview sheet's Preview draws exactly this (src/lib/interviewInvite.ts), so the
// preview can't drift from the email. Pure: no Deno, no network. ASCII only.
import { createEmailTemplate, formatEmailList } from "./emailTemplate.ts";
import { esc } from "./atsEmail.ts";

export type InvitePlace =
  /** `url` is missing in the preview: Google makes the link when the interview is booked. */
  | { kind: "meet"; url?: string | null }
  | { kind: "text"; text: string }
  | null;

export interface CandidateInvite {
  candidateName: string;
  /** What the emails call it: "Screening - Product Designer", or a meeting's title. */
  headline: string;
  isMeeting?: boolean;
  /** The people the candidate meets, lead first. */
  hosts: string[];
  start: string;
  timeZone: string;
  minutes: number;
  place: InvitePlace;
  /** The message (a teammate's) or the notes (the booker's own, on a booking page). */
  note?: string | null;
  /** Who wrote the note. Without it the note is the candidate's own. */
  noteFrom?: string | null;
  /** True when Google sends its own invite; otherwise a calendar file is attached. */
  googleInvite: boolean;
}

export const SUBJECT_MAX = 200;
export const NOTE_MAX = 4000;

/** One line, no control characters: it goes into an email header. */
export function cleanSubject(raw: unknown): string {
  // deno-lint-ignore no-control-regex
  // eslint-disable-next-line no-control-regex
  return String(raw ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, SUBJECT_MAX);
}

/** "Ana", "Ana & Bo", "Ana, Bo & Cy" */
export function namesList(names: string[]): string {
  const n = names.map((x) => String(x ?? "").trim()).filter(Boolean);
  return n.length < 2 ? n[0] ?? "" : `${n.slice(0, -1).join(", ")} & ${n[n.length - 1]}`;
}

/** Typed text as HTML: escaped, with its line breaks. */
export function noteHtml(text: string): string {
  return esc(text.trim()).replace(/\r\n?|\n/g, "<br/>");
}

export function inviteWhen(start: string, timeZone: string): string {
  return new Date(start).toLocaleString("en-US", {
    weekday: "long", year: "numeric", month: "long", day: "numeric", hour: "numeric", minute: "2-digit",
    timeZone,
    // Name the zone: the candidate may be scheduled from another country.
    timeZoneName: "short",
  });
}

const kindOf = (i: { isMeeting?: boolean }) => (i.isMeeting ? "meeting" : "interview");
const Kind = (i: { isMeeting?: boolean }) => (i.isMeeting ? "Meeting" : "Interview");

export function inviteSubject(i: Pick<CandidateInvite, "headline" | "isMeeting">, custom?: unknown): string {
  return cleanSubject(custom) || `Your ${Kind(i)} is Confirmed: ${i.headline}`;
}

function detailRows(i: CandidateInvite): string[] {
  const many = i.hosts.filter(Boolean).length > 1;
  const who = i.isMeeting ? (many ? "Hosts" : "Host") : many ? "Interviewers" : "Interviewer";
  const rows = [
    `<strong>Date & Time:</strong> ${esc(inviteWhen(i.start, i.timeZone))}`,
    `<strong>Duration:</strong> ${i.minutes} minutes`,
    `<strong>${who}:</strong> ${esc(namesList(i.hosts))}`,
  ];
  if (i.place?.kind === "meet") rows.push(`<strong>Join via:</strong> <a href="${esc(i.place.url || "#")}">Google Meet</a>`);
  else if (i.place?.kind === "text" && i.place.text.trim()) rows.push(`<strong>Location:</strong> ${esc(i.place.text)}`);
  return rows;
}

export function candidateInviteHtml(i: CandidateInvite): string {
  const kind = kindOf(i);
  const note = i.note?.trim()
    ? `<p style="margin-top: 16px;"><strong>${i.noteFrom ? `A note from ${esc(i.noteFrom)}` : "Your notes"}:</strong><br/>${noteHtml(i.note)}</p>`
    : "";
  return createEmailTemplate({
    recipientName: i.candidateName,
    preheaderText: `Your ${kind} is confirmed for ${inviteWhen(i.start, i.timeZone)}`,
    title: `Your ${kind} is confirmed`,
    eyebrow: i.headline,
    product: "Scheduling",
    content: `
      <p>Your ${kind} with <strong>${esc(namesList(i.hosts))}</strong> has been confirmed.</p>
      <div class="divider"></div>
      <p><strong>${Kind(i)} Details:</strong></p>
      ${formatEmailList(detailRows(i))}
      ${note}
      <p style="margin-top: 24px;">${i.googleInvite
        ? `You've also received a separate calendar invitation for this ${kind} &mdash; please accept it so it lands on your calendar.`
        : `A calendar invite is attached to this email. We recommend adding it to your calendar so you don't miss the ${kind}.`}</p>`,
    footerNote: "If you need to reschedule, please contact us as soon as possible.",
  });
}

/** The text inside the candidate's own calendar event. */
export function candidateEventText(i: Pick<CandidateInvite, "hosts" | "isMeeting" | "place" | "note">): string {
  const join = i.place?.kind === "meet"
    ? i.place.url ? `Join via Google Meet: ${i.place.url}` : "Join via Google Meet"
    : i.place?.kind === "text" && i.place.text.trim() ? `Location: ${i.place.text}` : "";
  return `You have ${i.isMeeting ? "a meeting" : "an interview"} scheduled with ${i.hosts.filter(Boolean).join(" & ")}.\n\n${join}${
    i.note?.trim() ? `\n\nAdditional information:\n${i.note.trim()}` : ""}`;
}

// ---------------------------------------------------------------- the reminder

/** Closer than this, a reminder would land on top of the invite, so there isn't one. */
export const REMINDER_MIN_LEAD_HOURS = 26;

export function reminderApplies(start: string | null | undefined, now = Date.now()): boolean {
  const at = start ? Date.parse(start) : NaN;
  return Number.isFinite(at) && at - now >= REMINDER_MIN_LEAD_HOURS * 3_600_000;
}

export function candidateReminder(i: CandidateInvite): { subject: string; html: string } {
  const kind = kindOf(i);
  return {
    subject: cleanSubject(`Reminder: ${i.headline}, ${inviteWhen(i.start, i.timeZone)}`),
    html: createEmailTemplate({
      recipientName: i.candidateName,
      preheaderText: `Your ${kind} is on ${inviteWhen(i.start, i.timeZone)}`,
      title: `Your ${kind} is coming up`,
      eyebrow: i.headline,
      product: "Scheduling",
      content: `
        <p>A reminder of your ${kind} with <strong>${esc(namesList(i.hosts))}</strong>.</p>
        ${formatEmailList(detailRows(i))}`,
      footerNote: "If you need to reschedule, please contact us as soon as possible.",
    }),
  };
}

export function interviewerReminder(i: CandidateInvite & { recipientName: string; others: string[]; url?: string | null }): { subject: string; html: string } {
  const rows = [
    `<strong>Candidate:</strong> ${esc(i.candidateName)}`,
    `<strong>Date & Time:</strong> ${esc(inviteWhen(i.start, i.timeZone))}`,
    `<strong>Duration:</strong> ${i.minutes} minutes`,
  ];
  if (i.others.length) rows.push(`<strong>With:</strong> ${esc(namesList(i.others))}`);
  if (i.place?.kind === "meet") rows.push(`<strong>Join via:</strong> <a href="${esc(i.place.url || "#")}">Google Meet</a>`);
  else if (i.place?.kind === "text" && i.place.text.trim()) rows.push(`<strong>Location:</strong> ${esc(i.place.text)}`);
  return {
    subject: cleanSubject(`Reminder: interview with ${i.candidateName}, ${inviteWhen(i.start, i.timeZone)}`),
    html: createEmailTemplate({
      recipientName: i.recipientName,
      preheaderText: `${i.candidateName}, ${inviteWhen(i.start, i.timeZone)}`,
      title: `You're interviewing ${i.candidateName}`,
      eyebrow: i.headline,
      product: "Scheduling",
      content: `<p>A reminder of your interview.</p>${formatEmailList(rows)}`,
      ctaText: i.url ? "View the candidate" : undefined,
      ctaUrl: i.url ?? undefined,
    }),
  };
}

// ------------------------------------------------- what a teammate can add to it

export const MAX_FILES = 10;
export const MAX_FILES_BYTES = 10 * 1024 * 1024;

export interface InviteFile { filename: string; content: string; content_type: string }

/** The files as send-user-email takes them: safe names, real base64, within the limits. */
export function cleanFiles(raw: unknown): InviteFile[] {
  if (!Array.isArray(raw)) return [];
  const out: InviteFile[] = [];
  let bytes = 0;
  for (const f of raw.slice(0, MAX_FILES)) {
    const content = typeof f?.content === "string" ? f.content : "";
    if (!content || !/^[A-Za-z0-9+/]+={0,2}$/.test(content)) continue;
    bytes += (content.length * 3) / 4;
    if (bytes > MAX_FILES_BYTES) break;
    // deno-lint-ignore no-control-regex
    // eslint-disable-next-line no-control-regex
    const filename = String(f.filename ?? "").replace(/[\u0000-\u001f\u007f"\\/]+/g, " ").trim().slice(0, 150) || "file";
    const type = String(f.content_type ?? "");
    out.push({ filename, content, content_type: /^[\w.+-]+\/[\w.+-]+$/.test(type) ? type : "application/octet-stream" });
  }
  return out;
}

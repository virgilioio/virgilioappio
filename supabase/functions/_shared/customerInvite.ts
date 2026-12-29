// What a customer gets when they're on an interview (2026-12-28): the invite in their
// own time zone, and a calendar event that never carries the candidate's email or phone,
// our scorecard link or the note-taker's address. create-booking, cancel-booking and
// repair-booking-calendar-events all read this. Pure: no Deno, no network. ASCII only.
import { createEmailTemplate, formatEmailList } from "./emailTemplate.ts";
import { esc } from "./atsEmail.ts";
import { cleanSubject, inviteWhen, namesList, noteHtml, type InvitePlace } from "./interviewInvite.ts";

export type CustomerRole = "interviewer" | "guest";

/** Someone from the customer on an interview (scheduled_booking_contacts). */
export interface BookingCustomer {
  contact_id: string | null;
  email: string;
  name: string;
  company: string | null;
  time_zone: string | null;
  role: CustomerRole;
}

export const CUSTOMERS_MAX = 10;

/** Their own zone when it's one we can use, else the one the interview was booked in. */
export function customerZone(zone: string | null | undefined, fallback: string): string {
  for (const z of [zone, fallback]) {
    if (!z) continue;
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: z });
      return z;
    } catch { /* the next one */ }
  }
  return "UTC";
}

/** "Dana Whitfield (Northwind)": how our own people read a customer's name. */
export const customerLabel = (c: Pick<BookingCustomer, "name" | "company">) =>
  c.company ? `${c.name} (${c.company})` : c.name;

export interface CustomerInvite {
  recipientName: string;
  role: CustomerRole;
  candidateName: string;
  /** "Hiring Manager Interview - Account Executive" */
  headline: string;
  /** Everyone interviewing, themselves left out. */
  others: string[];
  start: string;
  timeZone: string;
  minutes: number;
  place: InvitePlace;
  note?: string | null;
  /** Who wrote the note to the candidate; without it it's the candidate's own. */
  noteFrom?: string | null;
}

export function customerInvite(i: CustomerInvite): { subject: string; html: string } {
  const when = inviteWhen(i.start, i.timeZone);
  const rows = [
    `<strong>Candidate:</strong> ${esc(i.candidateName)}`,
    `<strong>Date & Time:</strong> ${esc(when)}`,
    `<strong>Duration:</strong> ${i.minutes} minutes`,
  ];
  if (i.others.length) {
    rows.push(`<strong>${i.role === "interviewer" ? "With" : i.others.length > 1 ? "Interviewers" : "Interviewer"}:</strong> ${esc(namesList(i.others))}`);
  }
  if (i.place?.kind === "meet") rows.push(`<strong>Join via:</strong> <a href="${esc(i.place.url || "#")}">Google Meet</a>`);
  else if (i.place?.kind === "text" && i.place.text.trim()) rows.push(`<strong>Location:</strong> ${esc(i.place.text)}`);
  const note = i.note?.trim()
    ? `<p style="margin-top: 16px;"><strong>${i.noteFrom ? `${esc(i.noteFrom)}'s note to ${esc(i.candidateName)}` : `${esc(i.candidateName)}'s notes`}:</strong><br/>${noteHtml(i.note)}</p>`
    : "";
  return {
    subject: cleanSubject(
      i.role === "interviewer"
        ? `You're interviewing ${i.candidateName}: ${i.headline}`
        : `Interview invite: ${i.headline} with ${i.candidateName}`,
    ),
    html: createEmailTemplate({
      recipientName: i.recipientName,
      preheaderText: `${i.candidateName}, ${when}`,
      title: i.role === "interviewer" ? `You're interviewing ${i.candidateName}` : "You're invited to an interview",
      eyebrow: i.headline,
      product: "Scheduling",
      content: `
        <p>${i.role === "interviewer"
          ? `Your interview with <strong>${esc(i.candidateName)}</strong> is booked.`
          : `You've been invited to an interview with <strong>${esc(i.candidateName)}</strong>.`}</p>
        <div class="divider"></div>
        ${formatEmailList(rows)}
        ${note}
        <p style="margin-top: 24px;">A calendar invite is attached to this email.</p>`,
    }),
  };
}

export interface InterviewerEvent {
  isMeeting: boolean;
  candidateName: string;
  /** Empty when Gio has no email for them. */
  candidateEmail: string;
  candidatePhone?: string | null;
  notes?: string | null;
  location?: string | null;
  scorecardUrl?: string | null;
  transcriptEmail?: string | null;
  /** Someone outside the team is on the event, so it reads as they should see it. */
  shared: boolean;
}

/** The text inside the interviewers' calendar event, which every guest can read. */
export function interviewerEventText(e: InterviewerEvent): string {
  const kind = e.isMeeting ? "Meeting booked" : "Interview scheduled";
  const own = !e.shared;
  return [
    `${kind} via Gio ATS`,
    `${e.isMeeting ? "BOOKED BY" : own ? "CANDIDATE DETAILS" : "CANDIDATE"}:\nName: ${e.candidateName}${
      own ? `${e.candidateEmail ? `\nEmail: ${e.candidateEmail}` : ""}${e.candidatePhone ? `\nPhone: ${e.candidatePhone}` : ""}` : ""}`,
    e.notes ? `NOTES:\n${e.notes}` : "",
    e.location ? `MEETING LOCATION:\n${e.location}` : "",
    own && e.scorecardUrl ? `SUBMIT SCORECARD:\n${e.scorecardUrl}` : "",
    own && e.transcriptEmail
      ? `TRANSCRIPT EMAIL:\n${e.transcriptEmail}\n(Add this to your note-taking app to auto-generate interview notes)`
      : "",
  ].filter(Boolean).join("\n\n");
}

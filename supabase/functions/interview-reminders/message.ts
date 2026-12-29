// The reminder email for one person, from the claimed row. Pure; tested from
// src/lib/__tests__/interviewInvite.test.ts. ASCII only.
import { candidateReminder, interviewerReminder, type CandidateInvite } from "../_shared/interviewInvite.ts";

export type ReminderRow = {
  booking_id: string;
  recipient: string;
  to_email: string | null;
  to_name: string;
  time_zone: string;
  candidate_name: string;
  headline: string;
  starts_at: string;
  minutes: number;
  meet_link: string | null;
  location: string | null;
  lead_email: string | null;
  hosts: string[];
  others: string[];
  job_id: string | null;
  candidate_id: string | null;
};

function safeZone(tz: string): string {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch {
    return "UTC";
  }
}

export function reminderMessage(r: ReminderRow, base: string): { subject: string; html: string } {
  const i: CandidateInvite = {
    candidateName: r.candidate_name,
    headline: r.headline,
    hosts: r.hosts,
    start: r.starts_at,
    timeZone: safeZone(r.time_zone),
    minutes: r.minutes,
    place: r.meet_link ? { kind: "meet", url: r.meet_link } : r.location ? { kind: "text", text: r.location } : null,
    googleInvite: false,
  };
  if (r.recipient === "candidate") return candidateReminder(i);
  // A customer has no login, so their reminder has no link into Gio.
  const url = !r.recipient.startsWith("contact:") && r.job_id && r.candidate_id ? `${base}/jobs/${r.job_id}/candidates/${r.candidate_id}` : null;
  return interviewerReminder({ ...i, recipientName: r.to_name, others: r.others, url });
}

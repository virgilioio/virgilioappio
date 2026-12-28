/**
 * The interview invitation (2026-12-28). The email, subject, calendar text and reminder
 * rule are the server's own (supabase/functions/_shared/interviewInvite.ts), so the
 * Schedule Interview sheet's Preview is the email create-booking sends.
 */
export {
  MAX_FILES,
  MAX_FILES_BYTES,
  NOTE_MAX,
  SUBJECT_MAX,
  candidateEventText,
  candidateInviteHtml,
  inviteSubject,
  inviteWhen,
  reminderApplies,
  type CandidateInvite,
  type InvitePlace,
} from '../../supabase/functions/_shared/interviewInvite.ts'
import { MAX_FILES, MAX_FILES_BYTES } from '../../supabase/functions/_shared/interviewInvite.ts'

/** The files that fit with those already added, and what to say about any that don't. */
export function addFiles(current: File[], picked: File[]): { files: File[]; problem: string | null } {
  const files = [...current]
  let problem: string | null = null
  let size = current.reduce((n, f) => n + f.size, 0)
  for (const f of picked) {
    if (files.length >= MAX_FILES) { problem = `Up to ${MAX_FILES} files in one invite.`; break }
    if (size + f.size > MAX_FILES_BYTES) { problem = `“${f.name}” doesn’t fit: files can add up to 10 MB.`; continue }
    files.push(f)
    size += f.size
  }
  return { files, problem }
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
    reader.onerror = () => reject(reader.error ?? new Error('Couldn’t read the file'))
    reader.readAsDataURL(file)
  })
}

/**
 * A booking's note without the clash line. Until 2026-12-28 the clash ("Overlaps Maya's
 * Client review") was saved on the end of the note, so rescheduling one of those
 * interviews must not send it to the candidate again.
 */
export function withoutClash(note: string | null | undefined): string {
  return String(note ?? '').replace(/(^|\n\n)Overlaps [^\n]+'s [^\n]+\s*$/, '').trim()
}

/** What the sheet's INVITATION card holds. */
export interface InvitationDraft {
  /** The candidate gets the email and the calendar invite. */
  send: boolean
  subject: string
  message: string
  files: File[]
  scorecardLink: boolean
  noteTaker: boolean
  reminder: boolean
}

export const NEW_INVITATION: InvitationDraft = {
  send: true, subject: '', message: '', files: [], scorecardLink: true, noteTaker: true, reminder: true,
}

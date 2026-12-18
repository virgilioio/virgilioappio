/**
 * Activity feed event registry.
 * Single source of truth for: which category an event belongs to,
 * which glyph it uses, and which tone colours that glyph.
 *
 * Never drop an unmapped event — unknown types fall back to
 * `circle-dot` / neutral under "Other events".
 */
import {
  ArrowRight,
  MailX,
  MailWarning,
  ClipboardCheck,
  ClipboardList,
  Send,
  Inbox,
  Paperclip,
  UserPlus,
  FileText,
  Briefcase,
  Pencil,
  CircleDot,
  StickyNote,
  CalendarCheck,
  CalendarClock,
  CalendarX,
  FilePen,
  FileCheck,
  Eye,
  MessageSquareQuote,
  Zap,
  ZapOff,
  SendHorizontal,
  CheckCircle2,
  XCircle,
  Undo2,
  BadgeCheck,
  PenLine,
  FileSignature,
  Ban,
  Clock,
  Bell,
  type LucideIcon,
} from 'lucide-react'
import type { ComponentType } from 'react'
import { SlackLogo } from '@/components/icons/SlackLogo'

export type ActivityCategory = 'stage' | 'offers' | 'scorecards' | 'emails' | 'automations' | 'slack' | 'files' | 'other'

export type ActivityTone =
  | 'purple'
  | 'green'
  | 'blue'
  | 'yellow'
  | 'pink'
  | 'red'
  | 'neutral'

export interface ActivityMeta {
  category: ActivityCategory
  icon: LucideIcon | ComponentType<{ size?: number | string; strokeWidth?: number }>
  tone: ActivityTone
}

export const ACTIVITY_TONES: Record<ActivityTone, { bg: string; fg: string }> = {
  purple: { bg: '#EDE4FF', fg: '#6F3FF5' },
  green: { bg: '#D1FAE5', fg: '#12B886' },
  blue: { bg: '#DBEAFE', fg: '#2563EB' },
  yellow: { bg: '#FEF3C7', fg: '#B45309' },
  pink: { bg: '#FCE7F3', fg: '#BE185D' },
  red: { bg: '#FEE2E2', fg: '#B91C1C' },
  neutral: { bg: '#F1F0EC', fg: '#5A6072' },
}

/** Every event the machine produced by itself. `zap`/`zap-off` are reserved for these. */
export const AUTOMATION_ACTIVITY_TYPES = [
  'candidate_email_automated',
  'automation_triggered',
  'automation_skipped',
  'sequence_enrolled',
  'sequence_completed',
] as const

const AUTOMATION_TYPE_SET = new Set<string>(AUTOMATION_ACTIVITY_TYPES)

export const ACTIVITY_TYPES: Record<string, ActivityMeta> = {
  // Stage moves
  candidate_stage_changed: { category: 'stage', icon: ArrowRight, tone: 'purple' },

  // Scorecards
  scorecard_submitted: { category: 'scorecards', icon: ClipboardCheck, tone: 'green' },

  // Emails (written by a person)
  candidate_email_sent: { category: 'emails', icon: Send, tone: 'neutral' },
  candidate_email_received: { category: 'emails', icon: Inbox, tone: 'blue' },
  // A scheduled email (2026-11-08): one line that follows it, see activityMetaFor.
  candidate_email_scheduled: { category: 'emails', icon: Clock, tone: 'blue' },
  // Gio Helper (2026-12-18): a LinkedIn connection request or message Gio sent for a recruiter, with their word.
  linkedin_outreach: { category: 'emails', icon: Send, tone: 'blue' },

  // Automations — including automated emails
  candidate_email_automated: { category: 'automations', icon: Zap, tone: 'yellow' },
  automation_triggered: { category: 'automations', icon: Zap, tone: 'yellow' },
  automation_skipped: { category: 'automations', icon: ZapOff, tone: 'yellow' },
  sequence_enrolled: { category: 'automations', icon: Zap, tone: 'yellow' },
  sequence_completed: { category: 'automations', icon: Zap, tone: 'yellow' },

  // Files
  candidate_attachment_uploaded: { category: 'files', icon: Paperclip, tone: 'neutral' },

  // Other events
  candidate_created: { category: 'other', icon: UserPlus, tone: 'pink' },
  candidate_added: { category: 'other', icon: UserPlus, tone: 'pink' },
  candidate_applied: { category: 'other', icon: FileText, tone: 'blue' },
  candidate_assigned_to_job: { category: 'other', icon: Briefcase, tone: 'purple' },
  candidate_updated: { category: 'other', icon: Pencil, tone: 'neutral' },
  candidate_profile_updated: { category: 'other', icon: Pencil, tone: 'neutral' },
  // Find Phase 3: a source showed a new company or title.
  candidate_job_changed: { category: 'other', icon: Briefcase, tone: 'blue' },
  candidate_status_changed: { category: 'other', icon: CircleDot, tone: 'neutral' },
  candidate_note_added: { category: 'other', icon: StickyNote, tone: 'yellow' },
  interview_scheduled: { category: 'other', icon: CalendarCheck, tone: 'blue' },
  interview_rescheduled: { category: 'other', icon: CalendarClock, tone: 'yellow' },
  interview_cancelled: { category: 'other', icon: CalendarX, tone: 'red' },

  // Offer & signing (2026-10-19): written by the database for every offer, approval and Gio Sign event.
  offer_created: { category: 'offers', icon: FileText, tone: 'purple' },
  offer_updated: { category: 'offers', icon: FilePen, tone: 'purple' },
  offer_sent: { category: 'offers', icon: Send, tone: 'green' },
  offer_document_generated: { category: 'offers', icon: FileCheck, tone: 'neutral' },
  approval_requested: { category: 'offers', icon: SendHorizontal, tone: 'purple' },
  approval_approved: { category: 'offers', icon: CheckCircle2, tone: 'green' },
  approval_declined: { category: 'offers', icon: XCircle, tone: 'red' },
  approval_recalled: { category: 'offers', icon: Undo2, tone: 'neutral' },
  approval_completed: { category: 'offers', icon: BadgeCheck, tone: 'green' },
  agreement_sent: { category: 'offers', icon: FileSignature, tone: 'purple' },
  agreement_opened: { category: 'offers', icon: Eye, tone: 'blue' },
  agreement_signed: { category: 'offers', icon: PenLine, tone: 'green' },
  agreement_completed: { category: 'offers', icon: BadgeCheck, tone: 'green' },
  agreement_declined: { category: 'offers', icon: XCircle, tone: 'red' },
  agreement_voided: { category: 'offers', icon: Ban, tone: 'neutral' },
  agreement_expired: { category: 'offers', icon: Clock, tone: 'yellow' },
  agreement_reminded: { category: 'offers', icon: Bell, tone: 'yellow' },

  // Shared dossier — the client is anonymous by design; the copy never names a person.
  client_dossier_viewed: { category: 'other', icon: Eye, tone: 'yellow' },
  client_dossier_decision: { category: 'other', icon: MessageSquareQuote, tone: 'green' },
}

export const ACTIVITY_FALLBACK: ActivityMeta = {
  category: 'other',
  icon: CircleDot,
  tone: 'neutral',
}

export function activityMeta(type: string): ActivityMeta {
  return ACTIVITY_TYPES[type] || ACTIVITY_FALLBACK
}

/** A Slack message about the candidate (2026-10-28), written by the database
 * when it went out or failed for good: `metadata.source = 'slack'`. */
export function isSlackActivity(event: { metadata?: Record<string, unknown> | null }): boolean {
  return event?.metadata?.source === 'slack'
}

/** The category, glyph and tone of one event, Slack messages included. */
export function activityMetaFor(event: { activity_type: string; metadata?: Record<string, unknown> | null }): ActivityMeta {
  // Home tasks (2026-12-17): sent, opened, handed in, late, extended, reopened,
  // added by the team, written by the database with `metadata.source = 'home_task'`.
  if (event?.metadata?.source === 'home_task') {
    const ev = event.metadata?.event
    const late = ev === 'submitted' && event.metadata?.late === true
    if (ev === 'submitted' || ev === 'updated' || ev === 'uploaded') return { category: 'scorecards', icon: ClipboardCheck, tone: late ? 'yellow' : 'green' }
    if (ev === 'opened') return { category: 'stage', icon: ClipboardList, tone: 'blue' }
    return { category: 'stage', icon: ClipboardList, tone: 'purple' }
  }
  if (isSlackActivity(event)) {
    const failed = (event.metadata?.slack as { status?: string } | undefined)?.status === 'failed'
    return { category: 'slack', icon: SlackLogo, tone: failed ? 'red' : 'neutral' }
  }
  if (event.activity_type === 'candidate_email_scheduled') {
    const state = event.metadata?.state
    if (state === 'cancelled') return { category: 'emails', icon: MailX, tone: 'neutral' }
    if (state === 'failed') return { category: 'emails', icon: MailWarning, tone: 'red' }
  }
  return activityMeta(event.activity_type)
}

/**
 * The machine did this, not a person. Use this everywhere instead of
 * comparing activity type strings inline.
 */
export function isAutomated(event: {
  activity_type?: string | null
  automation?: unknown
  metadata?: Record<string, any> | null
}): boolean {
  if (event?.automation) return true
  if (event?.metadata?.automation) return true
  return AUTOMATION_TYPE_SET.has(event?.activity_type || '')
}

export const ACTIVITY_CATEGORIES: { id: ActivityCategory; label: string }[] = [
  { id: 'stage', label: 'Stage moves' },
  { id: 'offers', label: 'Offer & signing' },
  { id: 'scorecards', label: 'Scorecards' },
  { id: 'emails', label: 'Emails' },
  { id: 'automations', label: 'Automations' },
  { id: 'slack', label: 'Slack' },
  { id: 'files', label: 'Files' },
  { id: 'other', label: 'Other events' },
]

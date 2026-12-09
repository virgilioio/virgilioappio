import { ArrowRight, ArrowRightLeft, Briefcase, Copy, Download, Mail, RefreshCw, Tag, UserSearch, UserX } from 'lucide-react'
import { downloadCsv } from '@/lib/csv'
import type { SelectionAction } from '@/components/shared/SelectionBar'
import { AddToJobPopover } from '@/components/candidates/bulk/AddToJobPopover'
import { AddTagPopover } from '@/components/candidates/tags/AddTagPopover'
import { AddOrTransferCandidateDialog, type BulkTransferResult } from '@/components/candidates/AddOrTransferCandidateDialog'
import { supabase } from '@/integrations/supabase/client'
import { inChunks } from '@/lib/fetchAllRows'
import { copyToClipboardSilent } from '@/utils/clipboard'
import { toast } from '@/hooks/use-toast'
import type { PipelineAssociation } from '@/hooks/usePipelineActions'
import { stageColor } from './pipelineVisuals'
import { rescoreCandidates } from '@/lib/fitRescore'
import { confirmDialog } from '@/components/ui/confirm-dialog'
import {
  bulkLookupToast, CONFIRM_ABOVE, findContactDetails, lookupState, mergeLookups, PER_REQUEST,
  type LookupResponse,
} from '@/lib/contactDetails'

export type JobStageMap = Record<string, { type: string; name: string; position: number }>

/** Stages a bulk move may target. Offers and hiring keep their own flows (offer, Mark hired). */
const MOVE_EXCLUDED_TYPES = new Set(['offer', 'onboarding'])

export interface JobBulkMenuOptions {
  jobId: string
  jobTitle?: string | null
  /** Selected candidate ids (the bar's selection). */
  candidateIds: string[]
  associations: PipelineAssociation[]
  stageMap: JobStageMap
  onEmail?: () => void
  /** Present: the menu offers "Move to stage". */
  onMoveToStage?: (stageJhsId: string) => void
  onReject?: () => void
  /**
   * Present: the menu offers "Transfer to another job…" (Application review and
   * Recruiting process only; Allan, 2026-11-24). Called after the transfer with who
   * moved, so the caller can drop them from the selection.
   */
  onTransferred?: (result: BulkTransferResult) => void
  /** After a change made from a panel (added to a job, tagged). */
  onChanged?: () => void
  /** Admins and the job's Recruiter or Sourcer: the menu offers "Find contact details". */
  canFindContacts?: boolean
}

/**
 * The ⋯ rows of a job's selection bar, shared by the Recruiting board and the
 * flat sections: Email, Move to stage ›, Add to another job, Transfer to another
 * job, Add tag, Re-score Gio Fit, Find contact details, Copy email addresses, Export as CSV, then Reject
 * last (§19). Rows are offered only when the caller passes their handler.
 */
export function jobBulkMenu(o: JobBulkMenuOptions): SelectionAction[] {
  const rows: SelectionAction[] = []
  const selected = o.associations.filter((a) => o.candidateIds.includes(a.candidate_id))
  const names = selected.map((a) => a.candidate_name)

  if (o.onEmail) rows.push({ id: 'email-menu', label: 'Email…', icon: Mail, slot: 'overflow', onClick: o.onEmail })

  if (o.onMoveToStage) {
    const stages = Object.entries(o.stageMap)
      .filter(([, s]) => !MOVE_EXCLUDED_TYPES.has(s.type))
      .sort(([, a], [, b]) => a.position - b.position)
    // The tick marks the stage every selected candidate is already in.
    const shared = selected.length && selected.every((a) => a.current_stage_id === selected[0].current_stage_id)
      ? selected[0].current_stage_id
      : null
    rows.push({
      id: 'move-stage',
      label: 'Move to stage',
      icon: ArrowRight,
      slot: 'overflow',
      disabled: stages.length === 0,
      children: stages.map(([jhsId, s], i) => ({
        id: `stage-${jhsId}`,
        label: s.name,
        dot: stageColor(s.type, i),
        checked: jhsId === shared,
        disabled: jhsId === shared,
        onClick: () => o.onMoveToStage!(jhsId),
      })),
    })
  }

  rows.push({
    id: 'add-to-job',
    label: 'Add to another job…',
    icon: Briefcase,
    slot: 'overflow',
    panel: ({ open, onOpenChange, anchor }) => (
      <AddToJobPopover
        candidateIds={o.candidateIds}
        candidateNames={names}
        excludeJobId={o.jobId}
        open={open}
        onOpenChange={onOpenChange}
        trigger={anchor}
        onCompleted={o.onChanged}
      />
    ),
  })
  if (o.onTransferred) {
    const people = selected.map((a) => ({ id: a.candidate_id, name: a.candidate_name || '' }))
    rows.push({
      id: 'transfer-to-job',
      label: 'Transfer to another job…',
      icon: ArrowRightLeft,
      slot: 'overflow',
      panel: ({ open, onOpenChange }) => (
        <AddOrTransferCandidateDialog
          candidateId={people[0]?.id || ''}
          candidateName={people[0]?.name || ''}
          candidates={people}
          currentJobId={o.jobId}
          currentJobTitle={o.jobTitle || 'this job'}
          open={open}
          onOpenChange={onOpenChange}
          onBulkDone={(r) => {
            o.onTransferred?.(r)
            o.onChanged?.()
          }}
        />
      ),
    })
  }
  rows.push({
    id: 'add-tag',
    label: 'Add tag…',
    icon: Tag,
    slot: 'overflow',
    panel: ({ open, onOpenChange, anchor }) => (
      <AddTagPopover
        candidateIds={o.candidateIds}
        candidateNames={names}
        open={open}
        onOpenChange={onOpenChange}
        trigger={anchor}
      />
    ),
  })
  // Gio Fit against the job as it is now (first scores for anyone without one).
  rows.push({
    id: 'rescore',
    label: 'Re-score Gio Fit',
    icon: RefreshCw,
    slot: 'overflow',
    onClick: () => void rescoreCandidates(selected.map((a) => a.id)),
  })
  if (o.canFindContacts) {
    rows.push({
      id: 'find-contacts',
      label: 'Find contact details',
      icon: UserSearch,
      slot: 'overflow',
      onClick: () => void findContactsBulk(o.candidateIds, o.onChanged),
    })
  }
  rows.push({
    id: 'copy-emails',
    label: 'Copy email addresses',
    icon: Copy,
    slot: 'overflow',
    onClick: () => void copyEmails(o.candidateIds),
  })
  rows.push({
    id: 'export',
    label: 'Export as CSV',
    icon: Download,
    slot: 'overflow',
    onClick: () => void exportCsv(o),
  })
  if (o.onReject) {
    rows.push({ id: 'reject-menu', label: 'Reject…', icon: UserX, slot: 'overflow', destructive: true, onClick: o.onReject })
  }
  return rows
}

interface ContactRow {
  id: string
  candidate_name: string | null
  email: string | null
  phone: string | null
  linkedin_url: string | null
  current_job_title: string | null
  company_current: string | null
}

async function fetchContacts(ids: string[]) {
  const wanted = new Set(ids)
  const rows = await inChunks<ContactRow>(ids, async (chunk) => {
    const { data, error } = await supabase
      .from('candidates')
      .select('id, candidate_name, email, phone, linkedin_url, current_job_title, company_current')
      .in('id', chunk)
    if (error) throw error
    return (data || []) as ContactRow[]
  })
  return rows.filter((r) => wanted.has(r.id))
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

async function copyEmails(ids: string[]) {
  let rows: ContactRow[]
  try {
    rows = await fetchContacts(ids)
  } catch {
    toast({ title: "Couldn't load the email addresses", variant: 'destructive' })
    return
  }
  const emails = Array.from(new Set(rows.map((r) => r.email?.trim()).filter(Boolean) as string[]))
  const missing = ids.length - rows.filter((r) => r.email?.trim()).length
  if (!emails.length) {
    toast({ title: ids.length === 1 ? 'This candidate has no email address' : 'None of these candidates has an email address' })
    return
  }
  const ok = await copyToClipboardSilent(emails.join(', '))
  if (!ok) {
    toast({ title: "Couldn't copy to the clipboard", variant: 'destructive' })
    return
  }
  toast({
    title: `${plural(emails.length, 'email address', 'email addresses')} copied`,
    description: missing > 0 ? `${plural(missing, 'candidate')} without an email ${missing === 1 ? 'was' : 'were'} left out.` : undefined,
  })
}

const day = (iso?: string | null) => (iso ? iso.slice(0, 10) : '')

async function exportCsv(o: JobBulkMenuOptions) {
  let contacts: ContactRow[]
  try {
    contacts = await fetchContacts(o.candidateIds)
  } catch {
    toast({ title: "Couldn't export the candidates", variant: 'destructive' })
    return
  }
  const byId = new Map(contacts.map((c) => [c.id, c]))
  const header = ['Name', 'Email', 'Phone', 'Stage', 'Status', 'Added', 'Gio Fit', 'Current role', 'Company', 'LinkedIn']
  const lines = o.candidateIds.map((id) => {
    const a = o.associations.find((x) => x.candidate_id === id)
    const c = byId.get(id)
    const stage = a?.current_stage_id ? o.stageMap[a.current_stage_id]?.name : ''
    return [
      c?.candidate_name || a?.candidate_name || 'Unnamed candidate',
      c?.email,
      c?.phone || a?.phone,
      stage,
      a?.status,
      day(a?.created_at),
      typeof a?.ai_fit_score === 'number' ? Math.round(a.ai_fit_score) : '',
      c?.current_job_title || a?.current_role,
      c?.company_current || a?.current_company,
      c?.linkedin_url || a?.linkedin_url,
    ]
  })
  downloadCsv(o.jobTitle || 'Candidates', header, lines)
  toast({ title: `${plural(o.candidateIds.length, 'candidate')} exported` })
}

interface LookupRow {
  id: string
  linkedin_url: string | null
  apollo_id: string | null
  apollo_collected_at: string | null
  phone: string | null
}

/**
 * Find contact details for a selection (2026-12-09): only people with a
 * LinkedIn link who haven't been looked up, asking first above 25, in turns
 * of 100; one summary toast. Never the phone (it costs 9 credits a person).
 */
async function findContactsBulk(ids: string[], onChanged?: () => void) {
  let rows: LookupRow[]
  try {
    const wanted = new Set(ids)
    rows = (await inChunks<LookupRow>(ids, async (chunk) => {
      const { data, error } = await supabase
        .from('candidates')
        .select('id, linkedin_url, apollo_id, apollo_collected_at, phone')
        .in('id', chunk)
      if (error) throw error
      return (data || []) as LookupRow[]
    })).filter((r) => wanted.has(r.id))
  } catch {
    toast({ title: "Couldn't load the selected candidates", variant: 'destructive' })
    return
  }
  const todo = rows.filter((r) => lookupState(r) === 'details').map((r) => r.id)
  const skipped = ids.length - todo.length
  if (todo.length === 0) {
    toast({
      title: ids.length === 1 ? 'Nothing to look up for this candidate' : 'Nothing to look up for these candidates',
      description: 'They were already looked up or have no LinkedIn link.',
    })
    return
  }
  if (todo.length > CONFIRM_ABOVE) {
    const ok = await confirmDialog({
      title: `Find contact details for ${plural(todo.length, 'candidate')}?`,
      description: `Uses up to ${plural(todo.length, 'credit')}, one for each person found.` +
        (skipped ? ` ${plural(skipped, 'candidate')} already looked up or without a LinkedIn link ${skipped === 1 ? 'is' : 'are'} left out.` : ''),
      confirmLabel: `Find for ${todo.length.toLocaleString('en-US')}`,
    })
    if (!ok) return
  }
  const progress = toast({ title: `Finding contact details for ${plural(todo.length, 'candidate')}…`, duration: Infinity })
  let total: LookupResponse = {}
  for (let i = 0; i < todo.length; i += PER_REQUEST) {
    let res: LookupResponse
    try {
      res = await findContactDetails(todo.slice(i, i + PER_REQUEST))
    } catch {
      res = { error_code: 'FAILED' }
    }
    total = mergeLookups(total, res)
    // Out of credits, not allowed, or the lookup failed: the rest would go the same way.
    if (res.error_code) break
  }
  const t = bulkLookupToast(total, todo.length)
  progress.update({ title: t.title, description: t.description, variant: t.tone === 'error' ? 'destructive' : undefined, duration: 6000 })
  if ((total.enriched_count ?? 0) > 0) onChanged?.()
}

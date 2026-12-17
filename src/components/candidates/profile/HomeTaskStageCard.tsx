/**
 * The current-stage card for a home-task stage (2026-12-17): where the
 * candidate's home task stands (Not sent → Sent · due → Opened → Handed in, or
 * late), what they handed in, and the team's actions: Send home task (the
 * composer, through the outbox), Copy or Share the link, Upload or add a link
 * for them, Extend the deadline, Reopen, Shown to the client, and Schedule a
 * call kept in the ⋯ menu. The database decides who may act; the card shows
 * the actions to admins and the job's Recruiter or Sourcer only.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  CalendarClock,
  CalendarPlus,
  ClipboardCheck,
  Copy,
  ExternalLink,
  Link2,
  RotateCcw,
  Send,
  Share2,
  Upload,
  X,
} from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Input } from '@/components/ui/input'
import { IconTip } from '@/components/ui/tooltip'
import { Skeleton } from '@/components/ui/skeleton'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DateTimePickerVirgilio } from '@/components/ui/datetime-picker-virgilio'
import { ProfileActionMenu, type ActionMenuSection } from './ProfileActionMenu'
import { CandidateFileViewer, FileTypeTile, type ViewerFile } from './CandidateFileViewer'
import { useStageBookings } from '@/hooks/useStageBookings'
import { useJobManage } from '@/hooks/useJobManage'
import { useJobRole } from '@/hooks/useJobRole'
import { useCandidateAttachments } from '@/hooks/useCandidateAttachments'
import { copyToClipboardSilent } from '@/utils/clipboard'
import { undoToast } from '@/lib/undoToast'
import { cleanLink, dueText, HOME_TASK_ACCEPT } from '@/lib/homeTask'
import {
  homeTaskErrorText,
  homeTaskLink,
  homeTaskStatus,
  useHomeTask,
  useHomeTaskActions,
  useHomeTaskSettings,
  type HomeTaskItem,
  type HomeTaskStatus,
} from '@/lib/homeTaskTeam'

export interface HomeTaskEmailDraft {
  subject: string
  body: string
}

interface Props {
  stageName: string
  jhsId: string
  candidateId: string
  jobId: string
  associationId: string
  candidateName?: string
  jobTitle?: string
  enteredStageAt?: string | null
  stageWindowStartAt?: string | null
  scorecardsSubmittedCount?: number
  /** Opens the composer with the home task email; the link is the {{stage.assessment_link}} variable. */
  onSendHomeTask?: (draft: HomeTaskEmailDraft) => void
  onSchedule?: () => void
}

const STATUS: Record<HomeTaskStatus, { label: string; bg: string; fg: string }> = {
  not_sent: { label: 'Not sent', bg: '#F1F0EC', fg: '#5A6072' },
  sent: { label: 'Sent', bg: '#EDE4FF', fg: '#6F3FF5' },
  opened: { label: 'Opened', bg: '#DBEAFE', fg: '#2563EB' },
  overdue: { label: 'Past the deadline', bg: '#FEF3C7', fg: '#B45309' },
  submitted: { label: 'Handed in', bg: '#D1FAE5', fg: '#0B7A57' },
  late: { label: 'Handed in late', bg: '#FEF3C7', fg: '#B45309' },
  closed: { label: 'Closed', bg: '#F1F0EC', fg: '#5A6072' },
}

const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function' && window.matchMedia?.('(pointer: coarse)').matches

function day(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function daysSince(iso?: string | null): number | null {
  if (!iso) return null
  const d = new Date(iso).getTime()
  return Number.isNaN(d) ? null : Math.max(0, Math.floor((Date.now() - d) / 86_400_000))
}

/** The email that sends the link. Its link is a variable send-user-email fills. */
export function homeTaskEmail(jobTitle: string | undefined, dueDays: number | null): HomeTaskEmailDraft {
  const due = dueDays ? `<p>You have ${dueDays} ${dueDays === 1 ? 'day' : 'days'} from today to hand it in.</p>` : ''
  return {
    subject: `Your home task${jobTitle ? ` for ${jobTitle}` : ''}`,
    body:
      '<p>Hi {{candidate.first_name}},</p>' +
      '<p>Thanks for your time so far. The next step for the {{job.title}} role is a home task. The brief, any files you need and the place to hand in your work are here:</p>' +
      '<p>{{stage.assessment_link}}</p>' +
      due +
      '<p>If anything is unclear, reply to this email.</p>',
  }
}

export function HomeTaskStageCard({
  stageName,
  jhsId,
  candidateId,
  jobId,
  associationId,
  candidateName,
  jobTitle,
  enteredStageAt,
  stageWindowStartAt,
  scorecardsSubmittedCount,
  onSendHomeTask,
  onSchedule,
}: Props) {
  const settings = useHomeTaskSettings(jhsId)
  const taskQuery = useHomeTask(associationId, jhsId)
  const task = taskQuery.data ?? null
  const actions = useHomeTaskActions(task)
  const { canManageJob } = useJobManage(jobId)
  const { jobRole } = useJobRole(jobId)
  const canAct = canManageJob || jobRole === 'sourcer'
  const { downloadAttachment } = useCandidateAttachments(candidateId)
  const { data: bookings } = useStageBookings(jhsId, candidateId, { jobId, stageWindowStartAt: stageWindowStartAt ?? enteredStageAt })

  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [viewing, setViewing] = useState<number | null>(null)
  const [linkOpen, setLinkOpen] = useState(false)
  const [extendOpen, setExtendOpen] = useState(false)

  // The email went out (send-user-email marks the task sent): read it again.
  useEffect(() => {
    const onSent = () => void taskQuery.refetch()
    window.addEventListener('gio:email-sent', onSent)
    return () => window.removeEventListener('gio:email-sent', onSent)
  }, [taskQuery])

  const status = task ? homeTaskStatus(task) : 'not_sent'
  const files = useMemo(() => (task?.items ?? []).filter((i): i is HomeTaskItem & { attachment: NonNullable<HomeTaskItem['attachment']> } => i.kind === 'file' && !!i.attachment), [task])
  const links = useMemo(() => (task?.items ?? []).filter((i) => i.kind === 'link' && i.url), [task])
  const viewerFiles: ViewerFile[] = files.map((i) => i.attachment)
  const upcomingCall = (bookings ?? []).find((b) => new Date(b.scheduled_start as string).getTime() > Date.now() && b.status !== 'cancelled')

  const inDays = daysSince(enteredStageAt)
  const first = (candidateName || '').trim().split(/\s+/)[0] || 'the candidate'
  const link = task ? homeTaskLink(task.code) : null

  const run = async (name: string, fn: () => Promise<void>, done?: string, fallback = 'That didn’t work. Try again.') => {
    setBusy(name)
    try {
      await fn()
      if (done) toast(done)
    } catch (e) {
      toast.error((e as { friendly?: boolean })?.friendly ? (e as Error).message : homeTaskErrorText(e, fallback))
    } finally {
      setBusy(null)
    }
  }

  const copyLink = () =>
    run('copy', async () => {
      if (!link) return
      const ok = await copyToClipboardSilent(link)
      if (!ok) throw new Error('copy')
      await actions.markSent()
    }, 'Home task link copied', 'Couldn’t copy the link. Try again.')

  const shareLink = () =>
    run('share', async () => {
      if (!link) return
      try {
        await navigator.share({ title: `Home task${jobTitle ? ` · ${jobTitle}` : ''}`, url: link })
      } catch (e) {
        if ((e as Error)?.name === 'AbortError') return
        await copyToClipboardSilent(link)
      }
      await actions.markSent()
    })

  const uploadFiles = (list: FileList | null) => {
    if (!list?.length) return
    const picked = Array.from(list)
    void run('upload', () => actions.addItems(picked, []), picked.length === 1 ? `${picked[0].name} added to the home task` : `${picked.length} files added to the home task`, 'Couldn’t add those files. Try again.')
  }

  const removeItem = (item: HomeTaskItem) =>
    run('remove', async () => {
      await actions.setItemRemoved(item, true)
      undoToast(`${item.kind === 'file' ? item.attachment?.file_name ?? 'File' : 'Link'} removed from the home task`, () => actions.setItemRemoved(item, false))
    })

  const sections: ActionMenuSection[] = canAct && task
    ? [
        {
          items: [
            ...(canShare ? [{ id: 'share', label: 'Share link', icon: Share2, onClick: () => void shareLink() }] : []),
            { id: 'copy', label: 'Copy link', icon: Copy, onClick: () => void copyLink() },
            { id: 'open', label: 'Open the candidate’s page', icon: ExternalLink, onClick: () => link && window.open(link, '_blank', 'noopener') },
          ],
        },
        {
          items: [
            { id: 'upload', label: 'Upload files for them', icon: Upload, onClick: () => fileRef.current?.click() },
            { id: 'add-link', label: 'Add a link for them', icon: Link2, onClick: () => setLinkOpen(true) },
          ],
        },
        {
          items: [
            { id: 'extend', label: task.due_at ? 'Change the deadline' : 'Set a deadline', icon: CalendarClock, onClick: () => setExtendOpen(true) },
            ...(task.submitted_at || task.closed_at
              ? [{ id: 'reopen', label: 'Reopen for changes', icon: RotateCcw, hint: 'Lets them hand in again', onClick: () => void run('reopen', () => actions.reopen(null), 'Home task reopened') }]
              : []),
            ...(onSchedule ? [{ id: 'schedule', label: 'Schedule a call', icon: CalendarPlus, onClick: onSchedule }] : []),
          ],
        },
      ]
    : []

  const statusLine = (() => {
    if (!task) return null
    switch (status) {
      case 'not_sent':
        return settings.data?.dueDays
          ? `Not sent yet. The deadline starts when the link goes out (${settings.data.dueDays} ${settings.data.dueDays === 1 ? 'day' : 'days'}).`
          : 'Not sent yet.'
      case 'sent':
        return `Sent ${day(task.sent_at!)}${task.due_at ? ` · due ${dueText(task.due_at)}` : ''}`
      case 'opened':
        return `Opened ${day(task.opened_at!)}${task.due_at ? ` · due ${dueText(task.due_at)}` : ''}`
      case 'overdue':
        return `Due ${dueText(task.due_at!)} · nothing handed in yet`
      case 'submitted':
      case 'late':
        return `Handed in ${dueText(task.submitted_at!)}${task.updated_submission_at ? ` · changed ${day(task.updated_submission_at)}` : ''}${task.submitted_by_team ? ' · added by the team' : ''}`
      default:
        return 'This home task no longer takes work.'
    }
  })()

  const pill = STATUS[status]

  return (
    <section className="bg-white border border-virgilio-border rounded-2xl shadow-sm p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-poppins font-semibold text-[15px] tracking-[-0.01em] text-text-primary truncate">Current stage · {stageName}</h3>
          {inDays != null && enteredStageAt && (
            <p className="mt-1 text-[12.5px] text-text-tertiary font-poppins">
              In stage {inDays}d · started {day(enteredStageAt)}
            </p>
          )}
        </div>
        {canAct && task && (
          <div className="flex shrink-0 items-center gap-2">
            {status === 'not_sent' && onSendHomeTask ? (
              <Button variant="primary" size="md" icon={Send} onClick={() => onSendHomeTask(homeTaskEmail(jobTitle, settings.data?.dueDays ?? null))}>
                Send home task
              </Button>
            ) : (
              <Button variant="secondary" size="md" icon={Copy} loading={busy === 'copy'} onClick={() => void copyLink()}>
                Copy link
              </Button>
            )}
            <ProfileActionMenu sections={sections} size={36} />
          </div>
        )}
      </div>

      <input ref={fileRef} type="file" multiple accept={HOME_TASK_ACCEPT} className="sr-only" tabIndex={-1} onChange={(e) => { uploadFiles(e.target.files); e.target.value = '' }} />

      {taskQuery.isPending ? (
        <Skeleton className="h-[92px] w-full rounded-[9px]" />
      ) : !task ? (
        <div className="rounded-[9px] bg-[#FAFAF7] p-3 text-[13px] text-text-secondary font-poppins">
          {taskQuery.isError ? 'Couldn’t load the home task.' : 'This stage is a home task. Its link appears once the candidate is in the stage.'}
          {taskQuery.isError && (
            <button type="button" className="ml-1 underline" onClick={() => void taskQuery.refetch()}>
              Retry
            </button>
          )}
        </div>
      ) : (
        <div className="rounded-[9px] bg-[#FAFAF7] p-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-poppins font-semibold text-[10.5px] uppercase tracking-[0.06em] text-[hsl(var(--menu-group-color))]">Home task</span>
            <span className="inline-flex items-center rounded-full px-2 py-0.5 font-inter text-[11px] font-medium" style={{ background: pill.bg, color: pill.fg }}>
              {pill.label}
            </span>
          </div>
          <p className="mt-1.5 font-inter text-[12.5px] text-text-secondary">{statusLine}</p>

          {(files.length > 0 || links.length > 0) && (
            <ul className="mt-3 space-y-1.5">
              {files.map((item, i) => (
                <li key={item.id} className="group flex items-center gap-2.5 rounded-lg bg-white px-2.5 py-2 ring-1 ring-[#EEEDE8]">
                  <button type="button" onClick={() => setViewing(i)} className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
                    <FileTypeTile file={item.attachment} size={26} />
                    <span className="truncate font-inter text-[12.5px] font-medium text-text-primary">{item.attachment.file_name}</span>
                    {item.added_by && <span className="shrink-0 font-inter text-[11px] text-text-tertiary">Added by the team</span>}
                  </button>
                  {canAct && (
                    <IconTip label="Remove from the home task">
                      <button type="button" aria-label="Remove from the home task" onClick={() => void removeItem(item)} className="gio-pressable inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#8B8F9E] hover:bg-[#F1F0EC] hover:text-[#1F2230]">
                        <X className="h-4 w-4" />
                      </button>
                    </IconTip>
                  )}
                </li>
              ))}
              {links.map((item) => (
                <li key={item.id} className="flex items-center gap-2.5 rounded-lg bg-white px-2.5 py-2 ring-1 ring-[#EEEDE8]">
                  <Link2 className="h-4 w-4 shrink-0 text-[#8B8F9E]" aria-hidden />
                  <a href={item.url!} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate font-inter text-[12.5px] font-medium text-virgilio-purple underline underline-offset-2">
                    {item.label || item.url}
                  </a>
                  {canAct && (
                    <IconTip label="Remove from the home task">
                      <button type="button" aria-label="Remove from the home task" onClick={() => void removeItem(item)} className="gio-pressable inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#8B8F9E] hover:bg-[#F1F0EC] hover:text-[#1F2230]">
                        <X className="h-4 w-4" />
                      </button>
                    </IconTip>
                  )}
                </li>
              ))}
            </ul>
          )}

          {task.note && (
            <p className="mt-2.5 whitespace-pre-wrap rounded-lg bg-white px-3 py-2 font-inter text-[12.5px] leading-[1.55] text-text-secondary ring-1 ring-[#EEEDE8]">
              <span className="font-medium text-text-primary">{first}’s note: </span>
              {task.note}
            </p>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <span className="flex items-center gap-1.5 font-inter text-[11.5px] text-text-tertiary">
              <ClipboardCheck className="h-3.5 w-3.5" aria-hidden />
              {scorecardsSubmittedCount ?? 0} scorecard{scorecardsSubmittedCount === 1 ? '' : 's'} in
              {upcomingCall && <> · call booked {dueText(upcomingCall.scheduled_start as string)}</>}
            </span>
            {canAct && task.submitted_at && (
              <label className="flex items-center gap-2 font-inter text-[12px] text-text-secondary">
                <Switch
                  checked={task.shown_to_client}
                  onCheckedChange={(v) => void run('shown', () => actions.setShown(v))}
                  aria-label="Shown to the client"
                />
                Shown to the client
              </label>
            )}
          </div>
        </div>
      )}

      <CandidateFileViewer
        files={viewerFiles}
        index={viewing}
        onIndex={setViewing}
        onClose={() => setViewing(null)}
        onDownload={(a) => downloadAttachment(a.id, a.file_name)}
      />

      <AddLinkDialog
        open={linkOpen}
        onOpenChange={setLinkOpen}
        first={first}
        onAdd={(url, label) => actions.addItems([], [{ url, label }])}
      />
      {task && (
        <DeadlineDialog
          open={extendOpen}
          onOpenChange={setExtendOpen}
          current={task.due_at}
          onSave={(due) => actions.extend(due)}
        />
      )}
    </section>
  )
}

function AddLinkDialog({ open, onOpenChange, first, onAdd }: { open: boolean; onOpenChange: (o: boolean) => void; first: string; onAdd: (url: string, label: string | null) => Promise<void> }) {
  const [url, setUrl] = useState('')
  const [label, setLabel] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    if (open) {
      setUrl('')
      setLabel('')
      setError(null)
    }
  }, [open])
  const save = async () => {
    const clean = cleanLink(url)
    if (!clean) {
      setError('Enter a web address, like https://docs.google.com/…')
      return
    }
    setSaving(true)
    try {
      await onAdd(clean, label.trim() || null)
      onOpenChange(false)
      toast('Link added to the home task')
    } catch (e) {
      setError(homeTaskErrorText(e, 'Couldn’t add the link. Try again.'))
    } finally {
      setSaving(false)
    }
  }
  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle>Add a link for {first}</DialogTitle>
          <DialogDescription>For work that reached you another way. It counts as handed in.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          <Input value={url} onChange={(e) => { setUrl(e.target.value); setError(null) }} placeholder="https://" inputMode="url" aria-label="Link" aria-invalid={!!error || undefined} autoFocus />
          <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="What it is (optional)" maxLength={200} aria-label="What it is" />
          <p role="alert" className="gio-field-message font-inter text-[12px] text-[#C2372B]" data-state={error ? 'error' : undefined}>{error}</p>
        </div>
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={saving}>Cancel</Button>
          <Button onClick={() => void save()} loading={saving}>Add link</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function DeadlineDialog({ open, onOpenChange, current, onSave }: { open: boolean; onOpenChange: (o: boolean) => void; current: string | null; onSave: (due: string | null) => Promise<void> }) {
  const initial = () => {
    const c = current ? new Date(current) : null
    if (c && c.getTime() > Date.now()) return c
    const d = new Date(Date.now() + 3 * 86_400_000)
    d.setHours(17, 0, 0, 0)
    return d
  }
  const [value, setValue] = useState<Date>(initial)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState<'save' | 'clear' | null>(null)
  useEffect(() => {
    if (open) {
      setValue(initial())
      setError(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  const save = async (due: Date | null) => {
    if (due && due.getTime() <= Date.now()) {
      setError('Pick a time in the future.')
      return
    }
    setSaving(due ? 'save' : 'clear')
    try {
      await onSave(due ? due.toISOString() : null)
      onOpenChange(false)
      toast(due ? `Deadline moved to ${dueText(due.toISOString())}` : 'Deadline removed')
    } catch (e) {
      setError(homeTaskErrorText(e, 'Couldn’t change the deadline. Try again.'))
    } finally {
      setSaving(null)
    }
  }
  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle>{current ? 'Change the deadline' : 'Set a deadline'}</DialogTitle>
          <DialogDescription>The candidate sees the new time on their home task page.</DialogDescription>
        </DialogHeader>
        <DateTimePickerVirgilio value={value} onChange={(d) => { setValue(d); setError(null) }} minDate={new Date()} intervalMinutes={30} />
        <p role="alert" className="gio-field-message font-inter text-[12px] text-[#C2372B]" data-state={error ? 'error' : undefined}>{error}</p>
        <DialogFooter className="gap-2">
          {current && (
            <Button variant="ghost" onClick={() => void save(null)} loading={saving === 'clear'} disabled={!!saving}>
              Remove deadline
            </Button>
          )}
          <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={!!saving}>Cancel</Button>
          <Button onClick={() => void save(value)} loading={saving === 'save'} disabled={!!saving}>Save deadline</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default HomeTaskStageCard

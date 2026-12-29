import { useRef, useState } from 'react'
import { AudioLines, BellRing, Check, ClipboardCheck, Eye, Mail, MailX, Paperclip, PencilLine, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent } from '@/components/ui/collapsible'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { NOTE_MAX, SUBJECT_MAX, addFiles, inviteSubject, reminderApplies, type CandidateInvite, type InvitationDraft } from '@/lib/interviewInvite'
import { InvitePreviewDialog } from './InvitePreviewDialog'

/**
 * The Schedule Interview sheet's INVITATION card (Allan, 2026-12-28, direction 3): one row
 * for the candidate (what they get, Preview, the switch), the note, files and subject
 * folded until they're wanted, and the interview's three options as chips.
 */
export function InvitationCard({
  draft,
  onChange,
  invite,
  email,
  canSend,
  eventTitle,
}: {
  draft: InvitationDraft
  onChange: (patch: Partial<InvitationDraft>) => void
  /** The interview as it stands; the note comes from the draft. */
  invite: Omit<CandidateInvite, 'note'>
  email: string
  /** False without an address for them: the switch waits for one. */
  canSend: boolean
  eventTitle: string
}) {
  const [opened, setOpened] = useState(false)
  const [preview, setPreview] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const message = useRef<HTMLTextAreaElement>(null)
  const first = invite.candidateName.trim().split(/\s+/)[0] || 'the candidate'
  // A rescheduled interview brings its note back.
  const writing = opened || !!draft.message || !!draft.subject || draft.files.length > 0
  const defaultSubject = inviteSubject(invite)
  const tooSoon = !!invite.start && !reminderApplies(invite.start)

  const write = () => {
    setOpened(true)
    requestAnimationFrame(() => message.current?.focus())
  }
  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = addFiles(draft.files, Array.from(e.target.files ?? []))
    onChange({ files: next.files })
    setProblem(next.problem)
    e.target.value = ''
  }

  const previewButton = (className: string) => (
    <Button type="button" variant="secondary" size="sm" icon={Eye} onClick={() => setPreview(true)} className={className}>
      Preview
    </Button>
  )

  return (
    <section className="space-y-2">
      <div className="px-1">
        <span className="text-form-label text-virgilio-muted">INVITATION</span>
      </div>
      <div className="rounded-2xl border border-virgilio-border bg-white p-5">
        <div className="flex items-center gap-3">
          <span
            className={cn(
              'grid h-9 w-9 shrink-0 place-items-center rounded-[10px]',
              draft.send ? 'bg-[#EDE4FF] text-virgilio-purple' : 'bg-[#F1F0EC] text-virgilio-muted',
            )}
          >
            {draft.send ? <Mail className="h-[18px] w-[18px]" /> : <MailX className="h-[18px] w-[18px]" />}
          </span>
          <label htmlFor="send-to-candidate" className={cn('min-w-0 flex-1', canSend && 'cursor-pointer')}>
            <span className="block text-[13.5px] font-medium leading-[1.4] text-virgilio-text">
              {draft.send ? `${first} gets an email and a calendar invite` : `${first} won’t be told`}
            </span>
            <span className={cn('block text-[12px] leading-[1.45] text-virgilio-muted', draft.send && 'truncate')}>
              {draft.send
                ? email
                : canSend
                ? `Only the interviewers get the invite. Tell ${first} yourself.`
                : 'Add their email above to send the invite.'}
            </span>
          </label>
          {draft.send && previewButton('hidden shrink-0 sm:inline-flex')}
          <Switch
            id="send-to-candidate"
            aria-label={`Send the invite to ${first}`}
            checked={draft.send}
            disabled={!canSend}
            onCheckedChange={(send) => onChange({ send })}
          />
        </div>

        <Collapsible open={draft.send}>
          <CollapsibleContent className="pt-3.5">
            {!writing ? (
              <button
                type="button"
                onClick={write}
                className="gio-pressable flex h-[var(--input-height)] w-full items-center gap-2 rounded-brand border border-dashed border-virgilio-border px-3 text-left text-[13px] text-virgilio-muted hover:border-[#B9B6AC] hover:text-virgilio-text"
              >
                <PencilLine className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Add a note, a file or your own subject</span>
              </button>
            ) : (
              <div className="flex flex-col gap-2.5">
                <Input
                  aria-label="Subject"
                  value={draft.subject}
                  maxLength={SUBJECT_MAX}
                  onChange={(e) => onChange({ subject: e.target.value })}
                  placeholder={defaultSubject}
                />
                <div className="overflow-hidden rounded-brand border border-virgilio-border bg-white focus-within:border-[var(--input-border-focus)] focus-within:shadow-input">
                  <Textarea
                    ref={message}
                    aria-label={`A note to ${first}`}
                    value={draft.message}
                    maxLength={NOTE_MAX}
                    onChange={(e) => onChange({ message: e.target.value })}
                    placeholder={`A note to ${first}`}
                    className="min-h-[64px] resize-none rounded-none border-0 bg-transparent !shadow-none focus-visible:!shadow-none"
                  />
                  <div className="flex flex-wrap items-center gap-1.5 px-2 pb-2">
                    {draft.files.map((f, i) => (
                      <span key={`${f.name}-${i}`} className="inline-flex h-7 min-w-0 max-w-full items-center gap-1.5 rounded-md bg-[#F1F0EC] pl-2 pr-1 text-[12px] text-virgilio-text">
                        <Paperclip className="h-3 w-3 shrink-0 text-virgilio-muted" />
                        <span className="truncate">{f.name}</span>
                        <button
                          type="button"
                          aria-label={`Remove ${f.name}`}
                          onClick={() => { onChange({ files: draft.files.filter((_, j) => j !== i) }); setProblem(null) }}
                          className="gio-pressable grid h-5 w-5 shrink-0 place-items-center rounded text-virgilio-muted hover:text-virgilio-text"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                    <label className="gio-pressable inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-1.5 text-[12px] font-medium text-virgilio-muted focus-within:outline focus-within:outline-2 focus-within:outline-virgilio-purple hover:text-virgilio-text">
                      <Paperclip className="h-3.5 w-3.5" />
                      Attach a file
                      <input type="file" multiple className="sr-only" onChange={pick} />
                    </label>
                  </div>
                </div>
                {problem && <p role="alert" className="mb-0 text-[12px] leading-[18px] text-destructive">{problem}</p>}
              </div>
            )}
            {previewButton('mt-2.5 w-full sm:hidden')}
          </CollapsibleContent>
        </Collapsible>

        <div role="group" aria-label="Also" className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-virgilio-border/70 pt-3.5">
          <span className="mr-0.5 hidden text-[12px] text-virgilio-muted sm:inline">Also</span>
          <OptionChip
            icon={ClipboardCheck}
            label="Scorecard link"
            tip="The interviewers’ invite has a link to their scorecard."
            on={draft.scorecardLink}
            onToggle={() => onChange({ scorecardLink: !draft.scorecardLink })}
          />
          <OptionChip
            icon={AudioLines}
            label="Gio note-taker"
            tip="Gio drafts the interviewer’s notes from the recorded meeting."
            on={draft.noteTaker}
            onToggle={() => onChange({ noteTaker: !draft.noteTaker })}
          />
          <OptionChip
            icon={BellRing}
            label="Reminder 24h before"
            tip={
              tooSoon
                ? 'The interview is about a day away or less, so there’s no reminder.'
                : draft.send ? `Emails ${first} and the interviewers.` : 'Emails the interviewers.'
            }
            on={draft.reminder && !tooSoon}
            disabled={tooSoon}
            onToggle={() => onChange({ reminder: !draft.reminder })}
          />
        </div>
      </div>

      <InvitePreviewDialog
        open={preview}
        onOpenChange={setPreview}
        invite={{ ...invite, note: draft.message }}
        first={first}
        email={email}
        subject={inviteSubject(invite, draft.subject)}
        eventTitle={eventTitle}
        files={draft.files.map((f) => f.name)}
      />
    </section>
  )
}

function OptionChip({
  icon: Icon, label, tip, on, disabled, onToggle,
}: {
  icon: typeof Check
  label: string
  tip: string
  on: boolean
  disabled?: boolean
  onToggle: () => void
}) {
  const Glyph = on ? Check : Icon
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-pressed={on}
          aria-disabled={disabled || undefined}
          onClick={disabled ? undefined : onToggle}
          className={cn(
            'gio-pressable inline-flex h-[30px] items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[12.5px] font-medium',
            on ? 'border-[#D7C5FB] bg-[#F6F1FF] text-[#5B21B6]' : 'border-virgilio-border bg-white text-virgilio-muted hover:text-virgilio-text',
            disabled && 'cursor-default opacity-60 hover:text-virgilio-muted',
          )}
        >
          <Glyph className="h-3.5 w-3.5" />
          {label}
        </button>
      </TooltipTrigger>
      <TooltipContent>{tip}</TooltipContent>
    </Tooltip>
  )
}

import { useMemo, useState } from 'react'
import { CalendarDays, Clock, Mail, MapPin, Paperclip, Users } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { SegmentLayer, useSegmentLayer } from '@/components/ui/segmented'
import { GoogleMeetLogo } from '@/components/icons/GoogleMeetLogo'
import { candidateEventText, candidateInviteHtml, inviteWhen, type CandidateInvite } from '@/lib/interviewInvite'

const TABS = [
  { key: 'email', label: 'Email', icon: Mail },
  { key: 'calendar', label: 'Calendar', icon: CalendarDays },
] as const
type Tab = (typeof TABS)[number]['key']

/**
 * What the candidate gets, before it's sent (2026-12-28): the confirmation email drawn
 * by the builder that sends it, and their calendar invite. The email sits in a sandboxed
 * frame: nothing in it runs and its links go nowhere.
 */
export function InvitePreviewDialog({
  open,
  onOpenChange,
  invite,
  first,
  email,
  subject,
  eventTitle,
  files,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Without a time yet, `start` is empty and the preview says so. */
  invite: CandidateInvite
  first: string
  email: string
  subject: string
  eventTitle: string
  files: string[]
}) {
  const [tab, setTab] = useState<Tab>('email')
  const segRef = useSegmentLayer<HTMLDivElement>()
  const html = useMemo(() => {
    if (!open || !invite.start) return ''
    // Less empty desk around the card than a mail client leaves.
    return candidateInviteHtml(invite).replace('padding:40px 20px', 'padding:20px')
  }, [open, invite])
  const attached = invite.googleInvite ? files : [...files, 'interview.ics']

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[min(760px,calc(100dvh-24px))] w-[calc(100vw-24px)] max-w-[640px] flex-col gap-0 overflow-hidden rounded-2xl p-0">
        <div className="shrink-0 border-b border-virgilio-border px-5 pb-3.5 pt-4">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pr-8">
            <DialogTitle className="font-poppins text-[16px] font-semibold tracking-[-0.02em] text-virgilio-text">
              What {first} gets
            </DialogTitle>
            <div ref={segRef} role="tablist" aria-label="Preview" className="gio-seg relative inline-flex rounded-lg bg-[#F1F0EC] p-[3px]">
              {TABS.map(({ key, label, icon: Icon }) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={tab === key}
                  data-seg-option
                  data-active={tab === key || undefined}
                  onClick={() => setTab(key)}
                  className={`relative z-[1] inline-flex h-[26px] items-center gap-1.5 rounded-md px-2.5 font-inter text-[12px] font-medium ${tab === key ? 'text-virgilio-text' : 'text-virgilio-muted'}`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              ))}
              <SegmentLayer fill="#fff" shadow="0 1px 2px rgba(13,13,9,.12)" />
            </div>
          </div>
          <DialogDescription className="sr-only">The invitation as {first} will receive it.</DialogDescription>
          <dl className="mt-3 grid grid-cols-[56px_minmax(0,1fr)] gap-y-1 font-inter text-[12.5px] leading-[1.5]">
            <dt className="text-virgilio-muted">To</dt>
            <dd className="truncate text-virgilio-text">{email}</dd>
            <dt className="text-virgilio-muted">{tab === 'email' ? 'Subject' : 'Event'}</dt>
            <dd className="break-words font-medium text-virgilio-text">{tab === 'email' ? subject : eventTitle}</dd>
            {tab === 'email' && attached.length > 0 && (
              <>
                <dt className="text-virgilio-muted">Files</dt>
                <dd className="flex flex-wrap gap-x-3 gap-y-0.5 text-virgilio-text">
                  {attached.map((f, i) => (
                    <span key={`${f}-${i}`} className="inline-flex min-w-0 items-center gap-1">
                      <Paperclip className="h-3 w-3 shrink-0 text-virgilio-muted" />
                      <span className="truncate">{f}</span>
                    </span>
                  ))}
                </dd>
              </>
            )}
          </dl>
        </div>

        {!invite.start ? (
          <div className="grid h-[320px] place-items-center px-8 text-center">
            <p className="mb-0 max-w-[300px] text-[13px] leading-[1.55] text-virgilio-muted">
              Pick an interviewer, a date and a time first. The invitation shows here with {first}’s details.
            </p>
          </div>
        ) : tab === 'email' ? (
          <iframe
            title={`The email ${first} gets`}
            sandbox=""
            srcDoc={html}
            className="block h-[560px] min-h-0 w-full shrink border-0 bg-[#ECEAE2]"
          />
        ) : (
          <div className="h-[560px] min-h-0 shrink overflow-y-auto bg-[#ECEAE2] p-5">
            <div className="flex flex-col gap-3 rounded-2xl bg-white p-5 font-inter text-[13px] leading-[1.5] text-virgilio-text">
              <p className="mb-0 break-words font-poppins text-[16px] font-semibold leading-snug tracking-[-0.02em]">{eventTitle}</p>
              <EventRow icon={<Clock className="h-4 w-4 text-virgilio-muted" />}>
                {inviteWhen(invite.start, invite.timeZone)} · {invite.minutes} minutes
              </EventRow>
              {invite.place && (
                <EventRow
                  icon={invite.place.kind === 'meet' ? <GoogleMeetLogo size={16} /> : <MapPin className="h-4 w-4 text-virgilio-muted" />}
                >
                  {invite.place.kind === 'meet' ? 'Google Meet' : invite.place.text}
                </EventRow>
              )}
              <EventRow icon={<Users className="h-4 w-4 text-virgilio-muted" />}>{invite.hosts.join(', ')}</EventRow>
              {invite.googleInvite && (
                <p className="mb-0 whitespace-pre-line break-words border-t border-virgilio-border/70 pt-3 text-virgilio-muted">
                  {candidateEventText(invite)}
                </p>
              )}
            </div>
            <p className="mb-0 mt-3 px-1 text-[12px] leading-[1.5] text-[#5A6072]">
              {invite.googleInvite
                ? 'Google sends this as its own invitation. The Meet link is made when you send it.'
                : 'This goes attached to the email as interview.ics.'}
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

function EventRow({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="grid h-5 w-4 shrink-0 place-items-center">{icon}</span>
      <span className="min-w-0 break-words">{children}</span>
    </div>
  )
}

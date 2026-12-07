import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, TriangleAlert } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { Skeleton } from '@/components/ui/skeleton'
import { SafeHtml } from '@/components/ui/safe-html'
import { IconTip } from '@/components/ui/tooltip'
import {
  FILLED_WHEN_SENT,
  previewReviewEmail,
  reviewEmailValues,
  useReviewEmailContext,
  type RejectPreviewPerson,
} from '@/lib/reviewEmail'

/** The subject line's markers: \u0000 empty, \u0001 filled when sent (previewReviewEmail). */
function SubjectLine({ text }: { text: string }) {
  const parts: { text: string; kind: 'text' | 'empty' | 'later' }[] = []
  let kind: 'text' | 'empty' | 'later' = 'text'
  let buf = ''
  for (const ch of text) {
    const marker = ch === '\u0000' ? 'empty' : ch === '\u0001' ? 'later' : null
    if (!marker) { buf += ch; continue }
    if (buf) parts.push({ text: buf, kind })
    buf = ''
    kind = kind === marker ? 'text' : marker
  }
  if (buf) parts.push({ text: buf, kind })
  return (
    <>
      {parts.map((p, i) =>
        p.kind === 'text' ? <span key={i}>{p.text}</span> : <span key={i} className={p.kind === 'empty' ? 'gio-var-empty' : 'gio-var-later'}>{p.text}</span>,
      )}
    </>
  )
}

const list = (names: string[]) =>
  names.length <= 1 ? names[0] ?? '' : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`

/**
 * The rejection email as the candidate gets it (2026-12-07), in place of the editors.
 * The values are send-user-email's own fill (src/lib/reviewEmail.ts), now the one fill
 * for single and bulk rejections (src/lib/rejectionEmail.ts). With several candidates
 * ‹ › step through them; anyone without an email address is named up front, since the
 * bulk send skips them.
 */
export function RejectionEmailPreview({
  subject,
  body,
  fromEmail,
  toEmail,
  jobId,
  people,
  loading,
  failed,
  bulk,
}: {
  subject: string
  body: string
  fromEmail: string
  /** Single reject: the To field as typed. Bulk: each person's own address. */
  toEmail?: string
  jobId?: string
  people: RejectPreviewPerson[]
  loading: boolean
  failed: boolean
  bulk: boolean
}) {
  const { user } = useAuth()
  const ctx = useReviewEmailContext(jobId, user?.id)
  const [index, setIndex] = useState(0)
  useEffect(() => {
    if (index >= people.length) setIndex(0)
  }, [people.length, index])
  const person = people[index] ?? null
  const noEmail = bulk ? people.filter((p) => !p.email).length : 0

  const filled = useMemo(() => {
    if (!ctx.data || !person) return null
    const values = reviewEmailValues(ctx.data, person, person.stageName)
    const sub = previewReviewEmail(subject, values, false, FILLED_WHEN_SENT)
    const bod = previewReviewEmail(body, values, true, FILLED_WHEN_SENT)
    return {
      subject: sub.out,
      body: bod.out,
      empty: [...new Set([...sub.empty, ...bod.empty])],
      pending: [...new Set([...sub.pending, ...bod.pending])],
    }
  }, [ctx.data, person, subject, body])

  const ready = !!filled
  // Nobody to fill it for (no application id from the caller): show it as written.
  const asWritten = failed || ctx.isError || (!loading && people.length === 0)
  const first = person?.candidateName.split(/\s+/)[0] || 'this candidate'
  const to = bulk ? person?.email : toEmail

  return (
    <div data-reject-preview className="rounded-[11px] border border-[#EDECE6] bg-[#FBFAF7]">
      {bulk && people.length > 0 && (
        <div className="flex items-center gap-2 border-b border-[#EDECE6] px-3 py-2">
          <p className="min-w-0 flex-1 truncate font-inter text-[12px] text-[#5A6072]">
            Previewing for <span className="font-medium text-[#1F2230]">{person?.candidateName}</span>
            <span className="tabular-nums"> · {index + 1} of {people.length}</span>
          </p>
          <IconTip label="Previous candidate">
            <button
              type="button"
              aria-label="Previous candidate"
              disabled={index === 0}
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
              className="gio-pressable grid h-7 w-7 place-items-center rounded-md text-[#5A6072] hover:bg-[#F1F0EC] disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          </IconTip>
          <IconTip label="Next candidate">
            <button
              type="button"
              aria-label="Next candidate"
              disabled={index >= people.length - 1}
              onClick={() => setIndex((i) => Math.min(people.length - 1, i + 1))}
              className="gio-pressable grid h-7 w-7 place-items-center rounded-md text-[#5A6072] hover:bg-[#F1F0EC] disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </IconTip>
        </div>
      )}

      {noEmail > 0 && (
        <div className="flex items-start gap-2 border-b border-[#F5E4BE] bg-[#FFF9EE] px-3 py-2">
          <TriangleAlert className="mt-px h-3.5 w-3.5 shrink-0 text-[#B45309]" />
          <p className="font-inter text-[12px] leading-[1.45] text-[#7A5510]">
            <span className="tabular-nums">{noEmail} of {people.length}</span> {noEmail === 1 ? 'has' : 'have'} no email address and won’t be emailed.
          </p>
        </div>
      )}

      <div className="px-3.5 py-3 font-inter text-[12px]">
        <div className="grid grid-cols-[44px_1fr] gap-y-1 text-[#5A6072]">
          <span>From</span>
          <span className="truncate text-[#1F2230]">{fromEmail || '—'}</span>
          <span>To</span>
          <span className="truncate text-[#1F2230]">
            {to || <span className="text-[#B45309]">{bulk ? 'No email address' : 'Add a recipient'}</span>}
          </span>
        </div>

        <div className="mt-3 border-t border-[#EDECE6] pt-3">
          {asWritten || ready ? (
            <p className="font-poppins text-[13.5px] font-semibold leading-snug text-[#1F2230]">
              {asWritten ? subject || 'No subject' : <SubjectLine text={filled!.subject} />}
            </p>
          ) : (
            <Skeleton className="h-4 w-4/5" />
          )}
          <div className="mt-2.5">
            {asWritten ? (
              <SafeHtml content={body} className="prose-sm font-inter text-[13px] leading-relaxed text-[#1F2230]" />
            ) : ready ? (
              <SafeHtml content={filled!.body} className="prose-sm font-inter text-[13px] leading-relaxed text-[#1F2230]" />
            ) : (
              <div className="space-y-2" aria-hidden="true">
                <Skeleton className="h-3.5 w-1/3" />
                <Skeleton className="h-3.5 w-full" />
                <Skeleton className="h-3.5 w-11/12" />
                <Skeleton className="h-3.5 w-4/5" />
              </div>
            )}
          </div>
        </div>

        <p className="mt-3 min-h-[18px] text-[11.5px] leading-[1.45] text-[#8B8F9E]">
          {asWritten
            ? 'Couldn’t load the candidate’s details, so the variables show as written. They’re filled in when it’s sent.'
            : loading || !ready
              ? ' '
              : bulk && !person?.email
                ? `${first} has no email address, so this one isn’t sent.`
                : [
                  filled!.empty.length
                    ? `Empty for ${first}: ${list(filled!.empty)}. ${filled!.empty.length === 1 ? 'It goes' : 'They go'} out blank.`
                    : `As ${first} will get it.`,
                  filled!.pending.length ? `${list(filled!.pending)} ${filled!.pending.length === 1 ? 'is' : 'are'} filled in when it’s sent.` : '',
                ].filter(Boolean).join(' ')}
        </p>
      </div>
    </div>
  )
}

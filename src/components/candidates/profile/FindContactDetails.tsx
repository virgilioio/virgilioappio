import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Phone, UserSearch } from 'lucide-react'
import { supabase } from '@/lib/supabaseClient'
import { Button } from '@/components/ui/button'
import { useSourcingCredits, creditsRenewLabel } from '@/hooks/useSourcingCredits'
import {
  findContactDetails, lookupState, singleLookupToast, useCanFindContactDetails,
  LOOKUP_CREDITS, PHONE_LOOKUP_CREDITS, type LookupCandidate, type LookupToast,
} from '@/lib/contactDetails'

function showToast(t: LookupToast) {
  if (t.tone === 'success') toast.success(t.title, { description: t.description })
  else if (t.tone === 'error') toast.error(t.title, { description: t.description })
  else toast(t.title, { description: t.description })
}

const PHONE_POLL_MS = 8_000
const PHONE_WAIT_MS = 4 * 60_000

/**
 * The Details card's row under Phone (2026-12-09): "Find contact details"
 * (email, title, place and work history from their LinkedIn, 1 credit), then,
 * once looked up and still without a phone, "Find phone" (up to 9 credits,
 * delivered a few minutes later). Only for admins and the Recruiter or
 * Sourcer of one of the candidate's jobs; nothing shows for anyone else.
 */
export function FindContactDetails({
  candidate,
  name,
  onFound,
}: {
  candidate: LookupCandidate & { id: string }
  name: string
  /** Reload the profile: something was saved (a phone may follow later). */
  onFound: () => void
}) {
  const { data: allowed } = useCanFindContactDetails(candidate.id)
  const { data: credits } = useSourcingCredits()
  const [busy, setBusy] = useState(false)
  const [waitingPhone, setWaitingPhone] = useState<'waiting' | 'late' | null>(null)
  const onFoundRef = useRef(onFound)
  onFoundRef.current = onFound

  const state = lookupState(candidate)

  // A phone arrives by itself a few minutes after it's asked for.
  useEffect(() => {
    if (waitingPhone !== 'waiting') return
    let stopped = false
    const started = Date.now()
    let timer: number | undefined
    const tick = async () => {
      if (stopped) return
      const { data } = await supabase.from('candidates').select('phone').eq('id', candidate.id).maybeSingle()
      if (stopped) return
      if (data?.phone) {
        setWaitingPhone(null)
        toast.success(`Found a phone for ${name}`)
        onFoundRef.current()
        return
      }
      if (Date.now() - started > PHONE_WAIT_MS) { setWaitingPhone('late'); return }
      timer = window.setTimeout(tick, PHONE_POLL_MS)
    }
    timer = window.setTimeout(tick, PHONE_POLL_MS)
    return () => { stopped = true; window.clearTimeout(timer) }
  }, [waitingPhone, candidate.id, name])

  // A new candidate (the profile's arrows) starts afresh.
  useEffect(() => { setWaitingPhone(null) }, [candidate.id])

  if (!allowed) return null
  if (!state && !waitingPhone) return null

  const forPhone = state === 'phone' || !!waitingPhone
  const need = forPhone ? PHONE_LOOKUP_CREDITS : LOOKUP_CREDITS
  const remaining = credits && credits.billing_status === 'active'
    ? Math.max(0, credits.collect_credits_limit - credits.collect_credits_used)
    : null
  const outOfCredits = remaining !== null && remaining < need

  const run = async () => {
    if (busy) return
    setBusy(true)
    try {
      const res = await findContactDetails([candidate.id], { phone: forPhone })
      showToast(singleLookupToast(res, name, forPhone))
      const r = res.results?.[0]
      if (r?.success) {
        onFoundRef.current()
        if (forPhone && !r.found?.phone) setWaitingPhone('waiting')
      }
    } catch {
      toast.error('Couldn’t find contact details')
    } finally {
      setBusy(false)
    }
  }

  const hint = waitingPhone === 'waiting'
    ? 'Looking for a phone. It can take a few minutes.'
    : waitingPhone === 'late'
      ? 'No phone yet. It shows here if one arrives.'
      : outOfCredits
        ? `No credits left until ${creditsRenewLabel(credits)}`
        : forPhone
          ? `Their mobile, when there is one · up to ${PHONE_LOOKUP_CREDITS} credits`
          : `Email, title and work history from their LinkedIn · ${LOOKUP_CREDITS} credit`

  return (
    <div className="py-2 border-b border-[#F6F5F1] last:border-b-0" data-find-contact>
      <div className="flex items-center gap-2">
        {forPhone
          ? <Phone className="h-3.5 w-3.5 text-[#8B8F9E] shrink-0" aria-hidden />
          : <UserSearch className="h-3.5 w-3.5 text-[#8B8F9E] shrink-0" aria-hidden />}
        <Button
          variant="secondary"
          size="xs"
          loading={busy || waitingPhone === 'waiting'}
          disabled={outOfCredits || waitingPhone === 'late'}
          onClick={() => void run()}
        >
          {forPhone ? 'Find phone' : 'Find contact details'}
        </Button>
      </div>
      <p className="mt-1 pl-[22px] min-h-[16px] font-inter text-[11.5px] leading-4 text-[#8B8F9E]">{hint}</p>
    </div>
  )
}

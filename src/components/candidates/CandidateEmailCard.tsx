import { useEffect, useId, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { MailX, UserSearch } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent } from '@/components/ui/collapsible'
import { Input } from '@/components/ui/input'
import { creditsRenewLabel, useSourcingCredits } from '@/hooks/useSourcingCredits'
import { emailProblem, noEmailFoundText, saveCandidateEmail, usableEmail } from '@/lib/candidateEmail'
import {
  LOOKUP_CREDITS, findContactDetails, lookupState, singleLookupToast, useCanFindContactDetails, type LookupCandidate,
} from '@/lib/contactDetails'
import { shakeFirstInvalid } from '@/lib/motion'
import { supabase } from '@/lib/supabaseClient'
import { suggestEmailFix } from '@/utils/emailTypoSuggest'

/**
 * The top of a scheduling sheet when the candidate can't be emailed (Allan, 2026-12-29,
 * direction 3): add the address right here, look it up from their LinkedIn, or leave it
 * and carry on. It never blocks the sheet, and it folds away once there's an address.
 */
export function CandidateEmailCard({
  candidateId,
  first,
  raw,
  what,
  onAdded,
}: {
  candidateId: string
  first: string
  /** What the profile holds: nothing, or an address that isn't valid. */
  raw: string
  what: 'interview' | 'meeting'
  onAdded: (email: string) => void
}) {
  const id = useId()
  const box = useRef<HTMLDivElement>(null)
  const queryClient = useQueryClient()
  const open = !usableEmail(raw)
  // The wording it had, kept while the card folds away.
  const was = useRef(raw)
  if (open) was.current = raw
  const onFile = was.current
  const [value, setValue] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [busy, setBusy] = useState<'save' | 'find' | null>(null)

  // Another candidate, or the profile changed: start from what's on file.
  useEffect(() => {
    if (usableEmail(raw)) return
    setValue(raw)
    setProblem(null)
    setNote(null)
  }, [candidateId, raw])

  const { data: allowed } = useCanFindContactDetails(open ? candidateId : null)
  const { data: credits } = useSourcingCredits()
  const lookup = useQuery({
    queryKey: ['candidate-lookup-state', candidateId],
    enabled: open && allowed === true,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('candidates').select('id, linkedin_url, apollo_id, apollo_collected_at, phone').eq('id', candidateId).maybeSingle()
      if (error) throw error
      return data as LookupCandidate | null
    },
  })
  const canFind = allowed === true && lookupState(lookup.data) === 'details'
  const remaining = credits && credits.billing_status === 'active'
    ? Math.max(0, credits.collect_credits_limit - credits.collect_credits_used)
    : null
  const outOfCredits = remaining !== null && remaining < LOOKUP_CREDITS

  const added = (email: string) => {
    onAdded(email)
    // Whichever profile or list is behind the sheet.
    for (const key of ['candidates', 'independent-candidates']) void queryClient.invalidateQueries({ queryKey: [key] })
    for (const key of ['candidate', 'independent-candidate', 'suggested-profile-detail']) {
      void queryClient.invalidateQueries({ queryKey: [key, candidateId] })
    }
  }

  const save = async () => {
    if (busy) return
    const wrong = emailProblem(value)
    if (wrong) {
      setProblem(wrong)
      shakeFirstInvalid(box.current)
      return
    }
    setBusy('save')
    const refused = await saveCandidateEmail(candidateId, value).catch(() => 'Couldn\u2019t save the email. Try again.')
    setBusy(null)
    if (refused) return setProblem(refused)
    toast.success(`Email saved to ${first}\u2019s profile`)
    added(usableEmail(value))
  }

  const find = async () => {
    if (busy) return
    setBusy('find')
    setProblem(null)
    setNote(null)
    try {
      const res = await findContactDetails([candidateId])
      const { data } = res.results?.[0]?.success
        ? await supabase.from('candidates').select('email').eq('id', candidateId).maybeSingle()
        : { data: null }
      void queryClient.invalidateQueries({ queryKey: ['sourcing-credits'] })
      const email = usableEmail(data?.email)
      if (email) {
        const t = singleLookupToast(res, first)
        toast.success(t.title, { description: t.description })
        added(email)
      } else {
        setNote(noEmailFoundText(res))
        void lookup.refetch()
      }
    } catch {
      setNote('Couldn\u2019t look it up. Try again.')
    } finally {
      setBusy(null)
    }
  }

  const suggestion = usableEmail(value) ? suggestEmailFix(value.trim()) : null
  const line = problem
    ?? note
    ?? (canFind && outOfCredits ? `No credits left until ${creditsRenewLabel(credits)}.` : 'It\u2019s saved to their profile too.')

  return (
    <Collapsible open={open}>
      <CollapsibleContent className="pb-6">
        <div
          ref={box}
          role="group"
          aria-label={`${first}\u2019s email`}
          data-candidate-email
          className="flex items-start gap-3 rounded-2xl border border-[#F5E3B3] bg-[#FEF6E4] px-4 py-3.5"
        >
          <MailX className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[#92400E]" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="mb-0 font-poppins text-[13.5px] font-semibold leading-5 text-[#6B3A06]">
              {onFile ? `${first}\u2019s email isn\u2019t a valid address` : `${first} has no email address`}
            </p>
            <p className="mb-0 text-[13px] leading-[19px] text-[#7A4C0A]">
              {onFile ? 'Correct' : 'Add'} it to send the invite, or schedule the {what} now and tell {first} yourself.
            </p>
            <form
              noValidate
              onSubmit={(e) => { e.preventDefault(); void save() }}
              className="mt-2.5 flex flex-wrap items-center gap-2"
            >
              <div className="flex w-full items-center gap-2 sm:w-auto">
                <Input
                  type="email"
                  inputMode="email"
                  autoComplete="off"
                  aria-label={`${first}\u2019s email address`}
                  aria-invalid={!!problem || undefined}
                  aria-describedby={id}
                  placeholder="name@example.com"
                  value={value}
                  disabled={busy === 'save'}
                  onChange={(e) => {
                    setValue(e.target.value)
                    setNote(null)
                    if (problem && !emailProblem(e.target.value)) setProblem(null)
                  }}
                  className="h-9 min-w-0 flex-1 bg-white sm:w-[232px] sm:flex-none"
                />
                <Button type="submit" loading={busy === 'save'} disabled={busy === 'find'}>
                  {onFile ? 'Save' : 'Add'}
                </Button>
              </div>
              {canFind && (
                <Button
                  type="button"
                  variant="secondary"
                  icon={UserSearch}
                  loading={busy === 'find'}
                  disabled={outOfCredits || busy === 'save'}
                  onClick={() => void find()}
                >
                  Find it from LinkedIn · {LOOKUP_CREDITS} credit
                </Button>
              )}
            </form>
            <p
              id={id}
              role={problem || note ? 'alert' : undefined}
              data-state={problem ? 'error' : undefined}
              className={`gio-field-message mb-0 mt-1 text-[12px] ${problem ? 'text-destructive' : 'text-[#7A4C0A]'}`}
            >
              {!problem && !note && suggestion ? (
                <button
                  type="button"
                  className="font-medium underline underline-offset-2"
                  onClick={() => setValue(suggestion)}
                >
                  Did you mean {suggestion}?
                </button>
              ) : line}
            </p>
          </div>
        </div>
      </CollapsibleContent>
    </Collapsible>
  )
}

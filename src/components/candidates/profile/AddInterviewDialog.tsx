import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Calendar, CalendarPlus, Check, Copy, ExternalLink, Link2, Search, Share2, UserPlus } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { OptionCard } from '@/components/ui/option-card'
import { Skeleton } from '@/components/ui/skeleton'
import { LoadError } from '@/components/empty/LoadError'
import { OPTION_TONES } from '@/lib/optionTones'
import { supabase } from '@/lib/supabaseClient'
import { useAuth } from '@/contexts/AuthContext'
import { useJobManage } from '@/hooks/useJobManage'
import { useContextualBookingLink } from '@/hooks/useContextualBookingLink'
import { jobTeamError } from '@/hooks/useJobAssignments'
import { toast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import {
  firstName,
  matchesName,
  orderPeople,
  personLine,
  withInterviews,
  type InterviewPerson,
  type JobSeat,
  type PersonRow,
  type StageInterviewLite,
} from '@/lib/addInterview'

interface AddInterviewDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  jobId: string
  jhsId: string
  candidateId: string
  associationId: string
  candidateName?: string
  candidateEmail?: string
  jobTitle?: string
  stageName: string
  /** The stage's interviews, as the card shows them (who and when). */
  interviews: StageInterviewLite[]
  /** Opens the Schedule sheet at this stage with only this person. */
  onSchedule?: (userId: string) => void
}

interface PeopleData {
  people: InterviewPerson[]
  /** A teammate's workspace, for their seat when they're added to the job. */
  orgOf: Record<string, string>
}

function initialsOf(name: string, email: string | null): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
  if (parts.length === 1) return parts[0][0].toUpperCase()
  return (email?.[0] || '?').toUpperCase()
}

async function loadPeople(jobId: string, jhsId: string, withTeammates: boolean): Promise<PeopleData> {
  const [jobRes, seatsRes, stageRes] = await Promise.all([
    supabase.from('jobs').select('tenant_id').eq('id', jobId).maybeSingle(),
    supabase.from('job_assignments').select('user_id, role').eq('job_id', jobId).is('deleted_at', null),
    supabase.from('stage_interviewer_assignments').select('member_id').eq('job_hiring_stage_id', jhsId),
  ])
  if (jobRes.error) throw jobRes.error
  if (seatsRes.error) throw seatsRes.error
  if (stageRes.error) throw stageRes.error

  const seatOf = new Map<string, JobSeat>()
  for (const s of seatsRes.data || []) if (s.user_id) seatOf.set(s.user_id, s.role as JobSeat)

  const stageMemberIds = (stageRes.data || []).map((s) => s.member_id).filter(Boolean)
  const stageUsers = new Set<string>()
  if (stageMemberIds.length) {
    const { data, error } = await supabase.from('members').select('user_id').in('id', stageMemberIds)
    if (error) throw error
    for (const m of data || []) if (m.user_id) stageUsers.add(m.user_id)
  }

  // Teammates who could be added: the workspace's active people, never external users
  // (a client's hiring manager joins a job from its hiring team, deliberately).
  const orgOf: Record<string, string> = {}
  if (withTeammates && jobRes.data?.tenant_id) {
    const { data, error } = await supabase
      .from('members')
      .select('user_id, organization_id')
      .eq('tenant_id', jobRes.data.tenant_id)
      .eq('user_status', 'active')
      .or('user_type.is.null,user_type.neq.external')
    if (error) throw error
    for (const m of data || []) if (m.user_id && !seatOf.has(m.user_id)) orgOf[m.user_id] = m.organization_id
  }

  const ids = [...new Set([...seatOf.keys(), ...stageUsers, ...Object.keys(orgOf)])]
  if (!ids.length) return { people: [], orgOf }
  const [profilesRes, pagesRes] = await Promise.all([
    supabase.from('profiles').select('user_id, first_name, last_name, email, avatar_url').in('user_id', ids),
    supabase.from('booking_configurations').select('user_id').in('user_id', ids).eq('is_active', true),
  ])
  if (profilesRes.error) throw profilesRes.error
  if (pagesRes.error) throw pagesRes.error
  const withPage = new Set((pagesRes.data || []).map((p) => p.user_id))
  const profileOf = new Map((profilesRes.data || []).map((p) => [p.user_id, p]))

  const people: InterviewPerson[] = ids
    // Someone only on the stage's list but neither on the job nor addable stays out.
    .filter((id) => seatOf.has(id) || id in orgOf)
    .map((id) => {
      const p = profileOf.get(id)
      const name = [p?.first_name, p?.last_name].filter(Boolean).join(' ').trim() || p?.email || 'Unnamed teammate'
      return {
        userId: id,
        name,
        email: p?.email ?? null,
        avatarUrl: p?.avatar_url ?? null,
        seat: seatOf.get(id) ?? null,
        onStage: stageUsers.has(id),
        hasBookingPage: withPage.has(id),
      }
    })
  return { people, orgOf }
}

export function AddInterviewDialog({
  open,
  onOpenChange,
  jobId,
  jhsId,
  candidateId,
  associationId,
  candidateName,
  candidateEmail,
  jobTitle,
  stageName,
  interviews,
  onSchedule,
}: AddInterviewDialogProps) {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const { canManageJob } = useJobManage(jobId)
  const [pickedId, setPickedId] = useState<string | null>(null)
  const [mode, setMode] = useState<'schedule' | 'link'>(onSchedule ? 'schedule' : 'link')
  const [showOthers, setShowOthers] = useState(false)
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState<null | 'go' | 'share' | 'open'>(null)
  const [error, setError] = useState<string | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) return
    setPickedId(null)
    setMode(onSchedule ? 'schedule' : 'link')
    setShowOthers(false)
    setQuery('')
    setBusy(null)
    setError(null)
  }, [open, onSchedule])

  const peopleQuery = useQuery({
    queryKey: ['add-interview-people', jobId, jhsId, canManageJob],
    enabled: open && !!jobId && !!jhsId,
    queryFn: () => loadPeople(jobId, jhsId, canManageJob),
  })

  const rows = useMemo(
    () => orderPeople(withInterviews(peopleQuery.data?.people || [], interviews)),
    [peopleQuery.data, interviews],
  )
  const team = rows.filter((r) => r.seat)
  const others = rows.filter((r) => !r.seat)
  const shownOthers = others.filter((r) => matchesName(r.name, query))
  const picked = rows.find((r) => r.userId === pickedId) ?? null
  const first = firstName(candidateName) || 'The candidate'
  const pickedFirst = picked ? firstName(picked.name) || picked.name : ''

  const link = useContextualBookingLink(
    open && mode === 'link' && picked?.hasBookingPage
      ? { jobId, candidateId, jhsId, associationId, candidateName, candidateEmail, jobTitle, stageName, hostUserId: picked.userId }
      : null,
  )

  const canShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function' &&
    typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches

  // Someone who isn't on the job joins it as an Interviewer first, so they can open
  // the candidate and fill in their scorecard.
  const ensureSeat = async (row: PersonRow): Promise<boolean> => {
    if (row.seat) return true
    const org = peopleQuery.data?.orgOf[row.userId]
    if (!org || !user) {
      setError('Couldn\u2019t add them to the job. Add them from the job\u2019s hiring team, then try again.')
      return false
    }
    const { error: e } = await supabase
      .from('job_assignments')
      .insert([{ job_id: jobId, user_id: row.userId, organization_id: org, role: 'interviewer', assigned_by: user.id }])
    if (e) {
      setError(jobTeamError(e, 'Couldn\u2019t add them to the job. Try again.'))
      return false
    }
    toast({ title: `${row.name} is on the job now`, description: 'Added to the hiring team as an Interviewer.' })
    queryClient.invalidateQueries({ queryKey: ['job-hiring-team-for-scheduling', jobId] })
    queryClient.invalidateQueries({ queryKey: ['add-interview-people', jobId] })
    queryClient.invalidateQueries({ queryKey: ['job-assignments'] })
    return true
  }

  const go = async () => {
    if (!picked || busy) return
    setError(null)
    setBusy('go')
    try {
      if (!(await ensureSeat(picked))) return
      if (mode === 'schedule') {
        onOpenChange(false)
        onSchedule?.(picked.userId)
        return
      }
      const ok = await link.copyToClipboard()
      if (ok) onOpenChange(false)
      else setError('Couldn\u2019t copy the link. Try again.')
    } finally {
      setBusy(null)
    }
  }

  const share = async () => {
    if (!picked || busy) return
    setError(null)
    setBusy('share')
    try {
      if (!(await ensureSeat(picked))) return
      if (await link.shareLink(firstName(candidateName) || null)) onOpenChange(false)
    } finally {
      setBusy(null)
    }
  }

  const openPage = async () => {
    if (!picked || busy || !link.contextualLink) return
    setBusy('open')
    try {
      if (!(await ensureSeat(picked))) return
      window.open(link.contextualLink, '_blank', 'noopener,noreferrer')
    } finally {
      setBusy(null)
    }
  }

  const renderRow = (r: PersonRow) => {
    const selected = r.userId === pickedId
    const off = !r.hasBookingPage
    return (
      <button
        key={r.userId}
        type="button"
        role="radio"
        aria-checked={selected}
        aria-disabled={off || undefined}
        disabled={off || !!busy}
        onClick={() => { setPickedId(r.userId); setError(null) }}
        className={cn(
          'gio-pressable flex w-full items-center gap-3 text-left transition-colors duration-hover',
          off ? 'cursor-not-allowed' : !selected && 'hover:bg-[#FAFAF7]',
        )}
        style={{
          padding: '8px 12px',
          borderRadius: 10,
          background: selected ? '#F5EFFF' : '#FFFFFF',
          border: `1px solid ${selected ? '#DFCBFB' : '#EDECE6'}`,
          boxShadow: selected ? 'inset 0 0 0 1px #DFCBFB' : undefined,
        }}
      >
        <Avatar className={cn('h-7 w-7 shrink-0', off && 'opacity-50')}>
          {r.avatarUrl && <AvatarImage src={r.avatarUrl} alt="" />}
          <AvatarFallback className="text-[10.5px]">{initialsOf(r.name, r.email)}</AvatarFallback>
        </Avatar>
        <span className="min-w-0 flex-1">
          <span className={cn('block truncate font-poppins text-[13px] font-semibold', off ? 'text-[#8B8F9E]' : selected ? 'text-[#5B21B6]' : 'text-[#1F2230]')}>
            {r.name}
          </span>
          <span className="block truncate font-inter text-[11.5px] text-[#8B8F9E]">{personLine(r)}</span>
        </span>
        <span
          aria-hidden
          className="grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full"
          style={{ background: selected ? '#6F3FF5' : '#FFFFFF', border: `1px solid ${selected ? '#6F3FF5' : '#D4D2CA'}`, opacity: off ? 0.5 : 1 }}
        >
          {selected && <Check className="h-3 w-3 text-white" strokeWidth={3} />}
        </span>
      </button>
    )
  }

  const displayLink = link.contextualLink ? link.contextualLink.replace(/^https?:\/\//, '') : ''
  const primaryLabel = mode === 'schedule' ? 'Schedule interview' : 'Copy link'

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!busy) onOpenChange(o) }}>
      <DialogContent
        className="flex max-h-[calc(100dvh-48px)] w-[520px] max-w-[calc(100vw-32px)] flex-col gap-0 overflow-hidden rounded-[18px] border-0 p-0 sm:rounded-[18px]"
        style={{ boxShadow: '0 28px 90px -14px rgba(13,13,9,0.42), 0 0 0 1px rgba(13,13,9,0.04)' }}
        closeClassName="right-5 top-5"
      >
        <header className="flex shrink-0 items-start gap-[14px]" style={{ padding: '22px 24px 18px', borderBottom: '1px solid #F1F0EC' }}>
          <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#EDE4FF] text-[#6F3FF5]">
            <CalendarPlus className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1 pr-6">
            <DialogTitle className="mt-0.5 line-clamp-2 break-words font-poppins text-[17px] font-semibold leading-snug text-text-primary [text-wrap:pretty]">
              Add an interview
            </DialogTitle>
            <DialogDescription className="mt-1 font-inter text-[13px] leading-[1.5] text-text-secondary [text-wrap:pretty]">
              {first} stays in {stageName}. Pick who they meet, then schedule it or send them that person&rsquo;s booking link for this stage.
            </DialogDescription>
          </div>
        </header>

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto" style={{ padding: '18px 24px 20px' }}>
          <div className="mb-2 flex items-center justify-between gap-3">
            <span className="font-poppins text-[12.5px] font-semibold text-[#1F2230]">With</span>
            <span className="truncate font-inter text-[11px] text-[#8B8F9E]">Their scorecard counts at this stage</span>
          </div>

          {peopleQuery.isPending ? (
            <div className="space-y-2" aria-busy="true">
              {[0, 1, 2].map((i) => <Skeleton key={i} className="h-[52px] w-full rounded-[10px]" />)}
            </div>
          ) : peopleQuery.isError ? (
            <LoadError what="the hiring team" compact onRetry={() => void peopleQuery.refetch()} />
          ) : (
            <div role="radiogroup" aria-label="Who the candidate meets" className="space-y-2">
              {team.length ? team.map(renderRow) : (
                <p className="font-inter text-[12.5px] text-[#6B7080]">Nobody is on this job&rsquo;s hiring team yet.</p>
              )}

              {others.length > 0 && (
                showOthers ? (
                  <div className="pt-2">
                    <div className="mb-2 font-poppins text-[12px] text-[#6B7080]">Not on this job</div>
                    <div className="relative mb-2">
                      <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8B8F9E]" />
                      <input
                        ref={searchRef}
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Search teammates"
                        aria-label="Search teammates"
                        className="gio-field h-9 w-full rounded-[10px] border border-[#EDECE6] bg-white pl-8 pr-3 font-inter text-[13px] text-[#1F2230] placeholder:text-[#8B8F9E]"
                      />
                    </div>
                    <div className="space-y-2">
                      {shownOthers.length ? shownOthers.map(renderRow) : (
                        <p className="py-2 font-inter text-[12.5px] text-[#6B7080]">No teammate matches &ldquo;{query.trim()}&rdquo;.</p>
                      )}
                    </div>
                  </div>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={UserPlus}
                    className="mt-1"
                    onClick={() => { setShowOthers(true); requestAnimationFrame(() => searchRef.current?.focus()) }}
                  >
                    Someone not on this job
                  </Button>
                )
              )}
            </div>
          )}

          {picked && !picked.seat && (
            <p className="mt-2 font-inter text-[12px] leading-[1.45] text-[#6B7080]">
              {pickedFirst} joins the job as an Interviewer, so they can open {first}&rsquo;s profile and fill in their scorecard.
            </p>
          )}

          {picked && (
            <div className="mt-5">
              <div className="mb-2 font-poppins text-[12.5px] font-semibold text-[#1F2230]">How</div>
              <div role="radiogroup" aria-label="How to set it up" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {onSchedule && (
                  <OptionCard
                    radio
                    icon={Calendar}
                    tone={OPTION_TONES.purple}
                    label="Schedule it"
                    description={`Pick a time on ${pickedFirst}\u2019s calendar and send the invite.`}
                    selected={mode === 'schedule'}
                    onSelect={() => setMode('schedule')}
                  />
                )}
                <OptionCard
                  radio
                  icon={Link2}
                  tone={OPTION_TONES.sky}
                  label="Send a booking link"
                  description={`${first} picks a time on ${pickedFirst}\u2019s calendar.`}
                  selected={mode === 'link'}
                  onSelect={() => setMode('link')}
                />
              </div>

              {mode === 'link' && (
                <div className="mt-3 rounded-[12px] border border-[#EDECE6] bg-[#FAFAF7] px-3.5 py-3">
                  <div className="truncate font-mono text-[11.5px] text-[#5A6072]" style={{ fontFamily: '"JetBrains Mono", ui-monospace, monospace' }}>
                    {displayLink || 'Making the link\u2026'}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {canShare && (
                      <Button variant="secondary" size="sm" icon={Share2} loading={busy === 'share'} disabled={!!busy} onClick={() => void share()}>
                        Share link
                      </Button>
                    )}
                    <Button variant="ghost" size="sm" icon={ExternalLink} disabled={!link.contextualLink || !!busy} onClick={() => void openPage()}>
                      Open booking page
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          <p role="alert" className="min-h-[18px] pt-2 font-inter text-[12.5px] text-[#B91C1C]">{error}</p>
        </div>

        <footer className="flex shrink-0 items-center justify-end gap-3" style={{ padding: '13px 24px', borderTop: '1px solid #F1F0EC', background: '#FAFAF7' }}>
          <Button variant="secondary" disabled={!!busy} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            icon={mode === 'schedule' ? Calendar : Copy}
            loading={busy === 'go'}
            disabled={!picked || !picked.hasBookingPage || (!!busy && busy !== 'go')}
            onClick={() => void go()}
          >
            {primaryLabel}
          </Button>
        </footer>
      </DialogContent>
    </Dialog>
  )
}

export default AddInterviewDialog

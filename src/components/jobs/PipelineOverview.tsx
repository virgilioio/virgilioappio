import { Eye, EyeOff } from 'lucide-react'
import { NON_RECRUITING_STAGE_TYPES, useJobPipelineShare } from '@/hooks/useJobPipelineShare'

import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { useJobHiringPlan, JobStage } from '@/hooks/useJobHiringPlan'
import CandidateCard from './CandidateCard'
import { usePipelineActions, PipelineAssociation } from '@/hooks/usePipelineActions'
import { toast } from '@/hooks/use-toast'
import { DndContext, DragOverlay, type DragEndEvent, type DragStartEvent, type DropAnimation, MouseSensor, TouchSensor, useSensor, useSensors, useDroppable } from '@dnd-kit/core'
import { BoardLift, boardDropAnimation, flashRevert, useBoardFlip } from '@/lib/boardMotion'
import DraggableCandidateCard from './DraggableCandidateCard'
import DroppableStage from './DroppableStage'
import CandidateProfileSheet from '@/components/candidates/CandidateProfileSheet'
import { Button } from '@/components/ui/button'
import { FilterChipPopover } from '@/components/ui/filter-chip-popover'
import { MobileFilterDrawer } from '@/components/ui/mobile-filter-drawer'
import { LayoutGrid, List, Zap, MoreHorizontal, Plus, CheckSquare } from 'lucide-react'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { SortableHeader } from '@/components/ui/sortable-header'
import { useSortableTable } from '@/hooks/useSortableTable'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Skeleton } from '@/components/ui/skeleton'
import { GioEmptyState } from '@/components/ui/GioEmptyState'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { ExternalLink } from 'lucide-react'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { Checkbox } from '@/components/ui/checkbox'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/integrations/supabase/client'
import { usePipelineCandidateStatuses } from '@/hooks/usePipelineCandidateStatuses'
import { cn } from '@/lib/utils'
import { matchesPipelineFilters, type PipelineFilter } from './pipelineFilters'
import { ms, recommendedOrder, sortBy, type PipelineSortKey } from '@/lib/pipelineSort'
import { stageColor, daysInStage } from './pipelineVisuals'
import { PipelineListView, type PipelineListGroup } from './PipelineListView'
import { Loadable } from '@/components/ui/loadable'
import { floatingLayerOpen } from '@/lib/floatingLayer'
import { CandidatesEmpty } from '@/components/empty/CandidatesEmpty'
import { EmptyAction } from '@/components/ui/empty-state'
import { UserPlus, Link as LinkIcon, X as XIcon, RotateCcw } from 'lucide-react'


interface PipelineOverviewProps {
  jobId: string
  showHeader?: boolean
  externalScroll?: boolean
  viewMode?: 'board' | 'list'
  onViewModeChange?: (mode: 'board' | 'list') => void
  selectionMode?: boolean
  onSelectionModeChange?: (mode: boolean) => void
  onSelectedIdsChange?: (ids: string[]) => void
  refreshToken?: number
  onStageChanged?: () => void
  /** When true, includes the application_review stage in the board (used in Pipeline page) */
  includeApplicationReview?: boolean
  /** Called when a candidate is clicked. Second arg is the visual navigation order snapshot */
  onCandidateClick?: (candidateId: string, navigationOrder: string[]) => void
  /** External search term to filter candidates by name/role/company */
  searchTerm?: string
  /** Active pipeline filters — the single source of truth from the toolbar */
  filters?: PipelineFilter[]
  /** Called when user clicks the bottom dashed "+ Add candidate" inside any column */
  onAddCandidateClick?: () => void
  /** Opens stage configuration for a stage instance (rename / settings) */
  onOpenStageSettings?: (stageJhsId: string) => void
  /** Filtered empty: clears the host's filters and search. */
  onClearFilters?: () => void
  /** Truly empty: the secondary action — share the live posting, or create one. */
  postingAction?: { kind: 'share' | 'create'; onClick: () => void }
  /** A background refresh is running (the host's toolbar shows its small spinner). */
  onRefreshingChange?: (refreshing: boolean) => void
  /**
   * Filled with the board's bulk actions, so the host's selection bar can move the
   * selected cards the same way a drag does (optimistic, FLIP, revert with Retry).
   */
  bulkRef?: React.MutableRefObject<PipelineBulkHandle | null>
  /**
   * The toolbar's Sort, applied inside each stage (stages keep the plan's order). Recommended
   * (the default) is the board's own: what needs you first, then the longest waiting; any
   * other sort falls back to it on a tie. Board, list and the profile's ‹ › all follow it.
   */
  sortKey?: PipelineSortKey
  /** Latest activity per candidate id (ms), for the "Latest activity" sort. */
  lastActivity?: Record<string, number>
}

export interface PipelineBulkHandle {
  /** Moves every selected card to the stage and clears the selection. */
  moveSelected: (toStageJhsId: string) => void
}

/** §16: a first load that hasn't answered by then shows the error state, never an endless skeleton. */
const FIRST_LOAD_TIMEOUT_MS = 15000


const stageTypeVariants: Record<string, import('@/components/ui/badge').BadgeProps['variant']> = {
  application: 'pastel-blue',
  application_review: 'pastel-purple',
  screening: 'info',
  interview: 'pastel-purple',
  assessment: 'warning',
  reference_check: 'pastel-orange',
  offer: 'success',
  onboarding: 'pastel-green',
  custom: 'secondary',
}


const isLastPriorityStage = (stage: JobStage) => {
  const p = stage.stage_priority as any
  return p === 'last' || p === 99 || p === '99' || p === 999 || p === '999'
}

/**
 * Board column — 280px, never shrinks. The drop-target state swaps the 1px
 * border for a 1.5px dashed one at the same box size, so nothing resizes.
 */
function ColumnShell({
  id,
  header,
  children,
}: {
  id: string
  header: React.ReactNode
  children: React.ReactNode
}) {
  const { isOver, setNodeRef } = useDroppable({ id })
  return (
    <div
      ref={setNodeRef}
      className="group flex flex-col min-h-0 min-w-0"
      style={{
        flex: '0 0 280px',
        width: 280,
        maxWidth: 280,
        background: isOver ? '#FAF8FF' : '#FAFAF7',
        border: isOver ? '1.5px dashed #D7C5FB' : '1px solid #E7E8EE',
        borderRadius: 12,
      }}
    >
      {header}
      <div style={{ padding: 8, flex: 1, overflow: 'auto', minHeight: 0 }}>{children}</div>
    </div>
  )
}


type PipelineEmptyKind = 'empty' | 'elsewhere' | 'filtered'

/** The board area's white card for the empty and error states (fills it, min 360px). */
function PipelineEmptyCard({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        height: '100%',
        minHeight: 360,
        background: '#fff',
        border: '1px solid #E7E8EE',
        borderRadius: 12,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '56px 24px',
        overflow: 'auto',
      }}
    >
      {children}
    </div>
  )
}

function PipelineLoadError({ timedOut, onRetry }: { timedOut: boolean; onRetry: () => void }) {
  return (
    <PipelineEmptyCard>
      <div role="alert" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', maxWidth: 340 }}>
        <div style={{ fontFamily: "'Poppins', system-ui, sans-serif", fontWeight: 600, fontSize: 18, letterSpacing: '-0.025em', color: '#0d0d09' }}>
          {timedOut ? 'This pipeline is taking too long to load' : "Couldn't load this pipeline"}
        </div>
        <p style={{ margin: '8px auto 0', fontFamily: "'Inter', system-ui, sans-serif", fontSize: 13, lineHeight: 1.55, color: '#5A6072' }}>
          {timedOut
            ? "The candidates didn't arrive within 15 seconds. Try again in a moment."
            : 'Check your connection, then try again.'}
        </p>
        <div style={{ marginTop: 20 }}>
          <EmptyAction variant="secondary" icon={<RotateCcw size={16} />} onClick={onRetry}>
            Retry
          </EmptyAction>
        </div>
      </div>
    </PipelineEmptyCard>
  )
}

/** First-load skeleton with the real board's footprint (5 × 280px columns, 41px headers). */
function PipelineSkeleton({ view }: { view: 'board' | 'list' }) {
  if (view === 'list') {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label="Loading candidates"
        style={{ height: '100%', background: '#fff', border: '1px solid #E7E8EE', borderRadius: 12, overflow: 'hidden' }}
      >
        <div style={{ height: 38, borderBottom: '1px solid #E7E8EE' }} />
        {Array.from({ length: 7 }).map((_, i) => (
          <div key={i} className="flex items-center" style={{ gap: 12, minHeight: 56, padding: '10px 16px', borderBottom: '1px solid #F1F0EC' }}>
            <Skeleton className="rounded-[4px]" style={{ width: 14, height: 14 }} />
            <div className="flex flex-col" style={{ gap: 6, flex: 1 }}>
              <Skeleton className="rounded-[4px]" style={{ width: '38%', height: 10 }} />
              <Skeleton className="rounded-[4px]" style={{ width: '24%', height: 8 }} />
            </div>
            <Skeleton className="rounded-full" style={{ width: 72, height: 18 }} />
          </div>
        ))}
      </div>
    )
  }
  return (
    <div role="status" aria-busy="true" aria-label="Loading candidates" style={{ display: 'flex', gap: 12, height: '100%', overflow: 'hidden' }}>
      {[3, 2, 2, 1, 1].map((cards, i) => (
        <div
          key={i}
          style={{ flex: '0 0 280px', background: '#FAFAF7', border: '1px solid #E7E8EE', borderRadius: 12, display: 'flex', flexDirection: 'column' }}
        >
          <div
            style={{ height: 41, padding: '10px 12px', display: 'flex', alignItems: 'center', gap: 8, borderBottom: '1px solid #E7E8EE', background: '#fff', borderRadius: '12px 12px 0 0' }}
          >
            <Skeleton className="rounded-full" style={{ width: 8, height: 8 }} />
            <Skeleton className="rounded-[4px]" style={{ width: 84, height: 10 }} />
            <Skeleton className="rounded-[4px]" style={{ width: 14, height: 10 }} />
          </div>
          <div style={{ padding: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {Array.from({ length: cards }).map((_, j) => (
              <div key={j} style={{ background: '#fff', border: '1px solid #EEEDE8', borderRadius: 10, padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Skeleton className="rounded-full" style={{ width: 28, height: 28 }} />
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <Skeleton className="rounded-[4px]" style={{ width: '62%', height: 10 }} />
                    <Skeleton className="rounded-[4px]" style={{ width: '40%', height: 8 }} />
                  </div>
                  <Skeleton className="rounded-full" style={{ width: 26, height: 18 }} />
                </div>
                <Skeleton className="rounded-[4px]" style={{ width: '72%', height: 8 }} />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}


export function PipelineOverview({ jobId, showHeader = true, externalScroll = false, viewMode: controlledView, onViewModeChange, selectionMode: controlledSelectionMode, onSelectionModeChange, onSelectedIdsChange, refreshToken, onStageChanged, includeApplicationReview = false, onCandidateClick, searchTerm, filters: pipelineFilters, onAddCandidateClick, onOpenStageSettings, onClearFilters, postingAction, onRefreshingChange, bulkRef, sortKey = 'recommended', lastActivity }: PipelineOverviewProps) {
  const { loadHiringPlanInstances, isLoadingPlan } = useJobHiringPlan()
  const { fetchAssociationsForJob, moveAssociationToStage, updateAssociationStatus } = usePipelineActions()

  // Query all automations for this job's stages
  const { data: allAutomations } = useQuery({
    queryKey: ['job-stage-automations', jobId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('stage_automations')
        .select(`
          id,
          job_hiring_stage_id,
          is_active
        `)
        .eq('job_id', jobId)
        .eq('is_active', true);
      
      if (error) throw error;
      return data || [];
    },
    enabled: !!jobId
  });

  // Map of jhsId -> has active automation
  const stageHasAutomation = useMemo(() => {
    const map = new Map<string, boolean>();
    if (allAutomations) {
      allAutomations.forEach(automation => {
        map.set(automation.job_hiring_stage_id, true);
      });
    }
    return map;
  }, [allAutomations]);

  const [stageOptions, setStageOptions] = useState<{ jhsId: string; stage: JobStage; position: number }[]>([])
  const [isLoadingCandidates, setIsLoadingCandidates] = useState(false)
  // §16 Loading vs empty: the view comes from the request status, never the row count.
  const [stagesReady, setStagesReady] = useState(false)
  const [candidatesReady, setCandidatesReady] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const [timedOut, setTimedOut] = useState(false)
  const [retryToken, setRetryToken] = useState(0)
  const [firstLoadDone, setFirstLoadDone] = useState(false)
  const [totalAssociations, setTotalAssociations] = useState(0)
  const firstLoadDoneRef = useRef(false)
  firstLoadDoneRef.current = firstLoadDone
  const [byStage, setByStage] = useState<Record<string, PipelineAssociation[]>>({})
  const byStageRef = useRef(byStage)
  byStageRef.current = byStage
  const [rejected, setRejected] = useState<PipelineAssociation[]>([])
  const [hired, setHired] = useState<PipelineAssociation[]>([])
  const [panelOpen, setPanelOpen] = useState(false)
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null)
  
  // Snapshot of navigation order when sheet opens - prevents order changes mid-session
  const [navigationSnapshot, setNavigationSnapshot] = useState<string[]>([])
  const navigationSnapshotRef = useRef<string[]>([])

  const mouseSensor = useSensor(MouseSensor, { activationConstraint: { distance: 10 } })
  // §4 Touch: a long-press (--delay-longpress) picks a card up; moving 8px first is a scroll.
  const touchSensor = useSensor(TouchSensor, { activationConstraint: { delay: 350, tolerance: 8 } })
  const sensors = useSensors(mouseSensor, touchSensor)

  const [activeId, setActiveId] = useState<string | null>(null)
  const [openStageMenu, setOpenStageMenu] = useState<string | null>(null)
  const [internalViewMode, setInternalViewMode] = useState<'board' | 'list'>('board')
  const [favoriteFilter, setFavoriteFilter] = useState<string[]>([])
  const currentView = controlledView ?? internalViewMode
  const setCurrentView = onViewModeChange ?? setInternalViewMode

  // Map of association id -> association and stage id (for quick lookups)
  const assocMap = useMemo(() => {
    const m = new Map<string, { assoc: PipelineAssociation; stageJhsId: string }>()
    for (const opt of stageOptions) {
      for (const a of byStage[opt.jhsId] || []) {
        m.set(a.id, { assoc: a, stageJhsId: opt.jhsId })
      }
    }
    return m
  }, [byStage, stageOptions])

  // Selection mode (controlled or uncontrolled)
  const [internalSelectionMode, setInternalSelectionMode] = useState(false)
  const selectionMode = controlledSelectionMode ?? internalSelectionMode
  const setSelectionMode = onSelectionModeChange ?? setInternalSelectionMode
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())

  const emitSelectedCandidateIds = useCallback((idsSet: Set<string>) => {
    if (!onSelectedIdsChange) return
    const candidateIds = Array.from(idsSet)
      .map((assocId) => assocMap.get(assocId)?.assoc.candidate_id)
      .filter(Boolean) as string[]
    onSelectedIdsChange(candidateIds)
  }, [assocMap, onSelectedIdsChange])

  const toggleSelect = useCallback((id: string, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (checked) next.add(id)
      else next.delete(id)
      emitSelectedCandidateIds(next)
      return next
    })
  }, [emitSelectedCandidateIds])

  const isSelected = useCallback((id: string) => selectedIds.has(id), [selectedIds])

  const columnHasSelection = useCallback((stageJhsId: string) => (
    (byStage[stageJhsId] || []).some((a) => selectedIds.has(a.id))
  ), [byStage, selectedIds])

  /** Ticking a card starts selection — no mode button needed. */
  const lastPicked = useRef<{ stageJhsId: string; id: string } | null>(null)
  const modifierRef = useRef<{ shift: boolean; meta: boolean }>({ shift: false, meta: false })

  const handleCheckboxModifiers = useCallback((e: React.MouseEvent, id: string, stageJhsId: string) => {
    modifierRef.current = { shift: e.shiftKey, meta: e.metaKey || e.ctrlKey }
  }, [])

  const handleCardSelect = useCallback((id: string, stageJhsId: string, checked: boolean) => {
    if (!selectionMode) setSelectionMode(true)
    const { shift } = modifierRef.current
    const last = lastPicked.current
    if (shift && checked && last && last.stageJhsId === stageJhsId) {
      const column = (byStage[stageJhsId] || []).map((a) => a.id)
      const from = column.indexOf(last.id)
      const to = column.indexOf(id)
      if (from !== -1 && to !== -1) {
        const range = column.slice(Math.min(from, to), Math.max(from, to) + 1)
        setSelectedIds((prev) => {
          const next = new Set(prev)
          range.forEach((r) => next.add(r))
          emitSelectedCandidateIds(next)
          return next
        })
        lastPicked.current = { stageJhsId, id }
        modifierRef.current = { shift: false, meta: false }
        return
      }
    }
    lastPicked.current = checked ? { stageJhsId, id } : null
    modifierRef.current = { shift: false, meta: false }
    toggleSelect(id, checked)
  }, [byStage, emitSelectedCandidateIds, selectionMode, setSelectionMode, toggleSelect])

  const selectAllInStage = useCallback((stageJhsId: string) => {
    const ids = (byStage[stageJhsId] || []).map((a) => a.id)
    setSelectedIds((prev) => {
      const next = new Set(prev)
      const allSelected = ids.every((i) => next.has(i))
      if (allSelected) ids.forEach((i) => next.delete(i))
      else ids.forEach((i) => next.add(i))
      emitSelectedCandidateIds(next)
      return next
    })
  }, [byStage, emitSelectedCandidateIds])

  const toggleMultiple = useCallback((ids: string[]) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      const allSelected = ids.every((i) => next.has(i))
      if (allSelected) ids.forEach((i) => next.delete(i))
      else ids.forEach((i) => next.add(i))
      emitSelectedCandidateIds(next)
      return next
    })
  }, [emitSelectedCandidateIds])

  useEffect(() => {
    if (!selectionMode) {
      setSelectedIds(new Set())
      emitSelectedCandidateIds(new Set())
    }
  }, [selectionMode, emitSelectedCandidateIds])

// (assocMap moved earlier)

  const onDragStart = useCallback((event: DragStartEvent) => {
    setActiveId(String(event.active.id))
  }, [])
  // Esc during a drag: dnd-kit returns the card to where it started; just end the drag.
  const onDragCancel = useCallback(() => setActiveId(null), [])
  // §4 Drop: the card settles into its new place on the spring curve (--dur-board-drop).
  const dropAnimation = useMemo<DropAnimation | null>(boardDropAnimation, [])
  // §4 Move: when a drop reflows the columns, the other cards FLIP aside (--dur-board-flip).
  const boardRef = useRef<HTMLDivElement>(null)
  const { captureBoard } = useBoardFlip(boardRef, byStage)

  

  const getHeaderBgClass = (type: string) => {
    switch (type) {
      case 'application':
        return 'bg-pastel-blue/20'
      case 'screening':
        return 'bg-info/20'
      case 'interview':
        return 'bg-pastel-purple/20'
      case 'assessment':
        return 'bg-warning/20'
      case 'reference_check':
        return 'bg-pastel-orange/20'
      case 'offer':
        return 'bg-success/20'
      case 'onboarding':
        return 'bg-pastel-green/20'
      default:
        return 'bg-secondary/20'
    }
  }

  const getStageDotColor = (type: string) => {
    switch (type) {
      case 'application':
      case 'screening':
        return 'bg-info'
      case 'interview':
        return 'bg-virgilio-purple'
      case 'assessment':
        return 'bg-warning'
      case 'reference_check':
        return 'bg-pastel-orange'
      case 'offer':
        return 'bg-success'
      case 'onboarding':
        return 'bg-pastel-green'
      default:
        return 'bg-text-tertiary'
    }
  }

  const loadStages = useCallback(async () => {
    let plan: Awaited<ReturnType<typeof loadHiringPlanInstances>>
    try {
      plan = await loadHiringPlanInstances(jobId, { throwOnError: true })
    } catch {
      // A plan that couldn't load is not "no hiring plan": show the error with Retry,
      // or keep the board if it already showed.
      if (!firstLoadDoneRef.current) setLoadFailed(true)
      return
    }
    // Exclude application_review stages unless includeApplicationReview is true
    const filtered = includeApplicationReview
      ? plan
      : plan.filter(opt => opt.stage.stage_type !== 'application_review')
    setStageOptions(filtered.length > 0 ? filtered : [])
    setStagesReady(true)
  }, [jobId, loadHiringPlanInstances, includeApplicationReview])

  const processPipelineData = useCallback((associations: PipelineAssociation[]) => {
    const active = associations.filter(a => a.status !== 'rejected' && a.status !== 'hired' && a.status !== 'offer')
    const rejectedList = associations.filter(a => a.status === 'rejected')
    const hiredList = associations.filter(a => a.status === 'hired')
    const grouped: Record<string, PipelineAssociation[]> = {}
    active.forEach(a => {
      if (!a.current_stage_id) return
      if (!grouped[a.current_stage_id]) grouped[a.current_stage_id] = []
      grouped[a.current_stage_id].push(a)
    })
    setByStage(grouped)
    setRejected(rejectedList)
    setHired(hiredList)
    setTotalAssociations(associations.length)
  }, [])

  // Each load or refresh takes a generation number; an answer from an older one
  // (a Retry, a newer refresh) is dropped instead of overwriting newer data.
  const loadGeneration = useRef(0)
  const loadPipeline = useCallback(async () => {
    if (!jobId) return
    const gen = ++loadGeneration.current
    setIsLoadingCandidates(true)
    try {
      const associations = await fetchAssociationsForJob(jobId, { throwOnError: true })
      if (gen !== loadGeneration.current) return
      processPipelineData(associations)
      setCandidatesReady(true)
      setLoadFailed(false)
    } catch (e) {
      if (gen !== loadGeneration.current) return
      console.error('Failed to load pipeline:', e)
      // Before anything has shown, the board area shows the error with Retry; after
      // that, keep what's on screen and say so.
      if (firstLoadDoneRef.current) {
        toast({
          title: "Couldn't refresh the pipeline",
          description: 'Showing the last loaded candidates.',
          variant: 'destructive',
        })
      } else {
        setLoadFailed(true)
      }
    } finally {
      setIsLoadingCandidates(false)
    }
  }, [jobId, fetchAssociationsForJob, processPipelineData])

  const onRefreshingChangeRef = useRef(onRefreshingChange)
  onRefreshingChangeRef.current = onRefreshingChange
  const refreshesInFlight = useRef(0)
  const silentRefresh = useCallback(async () => {
    if (!jobId) return
    const gen = ++loadGeneration.current
    if (refreshesInFlight.current++ === 0) onRefreshingChangeRef.current?.(true)
    try {
      // A failed refresh must never read as "no candidates": keep what's on screen.
      const associations = await fetchAssociationsForJob(jobId, { throwOnError: true })
      if (gen === loadGeneration.current) processPipelineData(associations)
    } catch (e) {
      console.error('Silent refresh failed:', e)
      if (gen === loadGeneration.current && firstLoadDoneRef.current) {
        toast({
          title: "Couldn't refresh the pipeline",
          description: 'Showing the last loaded candidates.',
          variant: 'destructive',
        })
      }
    } finally {
      if (--refreshesInFlight.current === 0) onRefreshingChangeRef.current?.(false)
    }
  }, [jobId, fetchAssociationsForJob, processPipelineData])

  useEffect(() => {
    if (!jobId) return
    ;(async () => {
      await loadStages()
    })()
  }, [jobId, loadStages, retryToken])

  useEffect(() => {
    if (!jobId) return
    ;(async () => {
      await loadPipeline()
    })()
  }, [jobId, stageOptions, loadPipeline, retryToken])

  // Refresh when the host bumps refreshToken — not on mount, where the first load runs.
  const lastRefreshToken = useRef(refreshToken)
  useEffect(() => {
    if (typeof refreshToken === 'undefined' || refreshToken === lastRefreshToken.current) return
    lastRefreshToken.current = refreshToken
    silentRefresh()
  }, [refreshToken, silentRefresh])

  const handleMove = async (associationId: string, toStageId: string) => {
    await moveAssociationToStage(associationId, toStageId)
    await silentRefresh()
  }

  const onDragEnd = useCallback(async (event: DragEndEvent) => {
    const { active, over } = event
    setActiveId(null)
    if (!over) return
    captureBoard([String(active.id)])
    
    const assocId = String(active.id)
    const toStageId = String(over.id)
    
    // Determine which candidates to move
    const idsToMove = (selectedIds.has(assocId) && selectedIds.size > 1) 
      ? Array.from(selectedIds) 
      : [assocId]

    // Clear selection after bulk move
    if (idsToMove.length > 1) {
      setSelectedIds(new Set())
      emitSelectedCandidateIds(new Set())
    }
    await runMoveRef.current(idsToMove, toStageId)
  }, [selectedIds, emitSelectedCandidateIds, captureBoard])

  /**
   * §5 Optimistic move: the cards move now and save in the background. If the save
   * fails, they slide back to where they were (FLIP), flash a short red ring
   * (--dur-revert), and one toast offers Retry. Never a raw server error.
   */
  const runMove = async (idsToMove: string[], toStageId: string, isRetry = false) => {
    const snapshot = byStageRef.current
    if (isRetry) captureBoard()
    
    // Optimistic update: move cards in local state immediately
    setByStage(prev => {
      const next: Record<string, PipelineAssociation[]> = {}
      for (const key of Object.keys(prev)) {
        next[key] = [...prev[key]]
      }
      if (!next[toStageId]) next[toStageId] = []
      
      for (const id of idsToMove) {
        const entry = assocMap.get(id)
        if (!entry || entry.stageJhsId === toStageId) continue
        // Remove from source
        next[entry.stageJhsId] = (next[entry.stageJhsId] || []).filter(a => a.id !== id)
        // Add to target
        next[toStageId] = [...next[toStageId], { ...entry.assoc, current_stage_id: toStageId }]
      }
      return next
    })
    
    // Server sync in background
    try {
      await Promise.all(idsToMove.map(id => moveAssociationToStage(id, toStageId, { silent: true })))
      toast({
        title: idsToMove.length > 1 ? 'Candidates moved' : 'Candidate moved',
        description: idsToMove.length > 1 
          ? `${idsToMove.length} candidates moved to the selected stage.`
          : 'Candidate moved to the selected stage.',
      })
      // Silently sync server state
      silentRefresh()
    } catch (error) {
      console.error('Move failed', error)
      // Revert: slide the cards back and ring them briefly.
      captureBoard()
      setByStage(snapshot)
      requestAnimationFrame(() => flashRevert(boardRef.current, idsToMove))
      const name = idsToMove.length === 1 ? assocMap.get(idsToMove[0])?.assoc.candidate_name : null
      toast({
        title: idsToMove.length > 1 ? `Couldn't move ${idsToMove.length} candidates` : `Couldn't move ${name || 'the candidate'}`,
        variant: 'destructive',
        action: <button onClick={() => void runMoveRef.current(idsToMove, toStageId, true)}>Retry</button>,
      })
      silentRefresh()
    }
    onStageChanged?.()
  }
  const runMoveRef = useRef(runMove)
  runMoveRef.current = runMove

  // The host's selection bar moves the selection the same way a drag does.
  const selectedIdsRef = useRef(selectedIds)
  selectedIdsRef.current = selectedIds
  const assocMapRef = useRef(assocMap)
  assocMapRef.current = assocMap
  useEffect(() => {
    if (!bulkRef) return
    bulkRef.current = {
      moveSelected: (toStageId) => {
        const ids = Array.from(selectedIdsRef.current).filter(
          (id) => assocMapRef.current.get(id)?.stageJhsId !== toStageId,
        )
        setSelectedIds(new Set())
        emitSelectedCandidateIds(new Set())
        if (!ids.length) return
        // §4: a move from a menu FLIPs the cards across the columns (a drag skips them).
        captureBoard()
        void runMoveRef.current(ids, toStageId)
      },
    }
    return () => {
      bulkRef.current = null
    }
  }, [bulkRef, emitSelectedCandidateIds, captureBoard])

  // Get all associations for status-based sorting
  const allAssociations = useMemo(() => {
    const all: PipelineAssociation[] = []
    for (const opt of stageOptions) {
      for (const a of byStage[opt.jhsId] || []) {
        all.push(a)
      }
    }
    return all
  }, [byStage, stageOptions])

  // Get status priorities for all candidates (batch query)
  const { statusMap, isLoading: isStatusLoading } = usePipelineCandidateStatuses(jobId, allAssociations)

  // The skeleton is for the first load only: once stages, candidates and their
  // statuses have answered, refreshes keep the board on screen.
  useEffect(() => {
    if (!firstLoadDone && stagesReady && candidatesReady && !isLoadingPlan && !isStatusLoading) {
      setFirstLoadDone(true)
      setTimedOut(false)
    }
  }, [firstLoadDone, stagesReady, candidatesReady, isLoadingPlan, isStatusLoading])

  // A first load that hasn't answered in 15s shows the error state with Retry.
  useEffect(() => {
    if (firstLoadDone || loadFailed || timedOut) return
    const timer = setTimeout(() => setTimedOut(true), FIRST_LOAD_TIMEOUT_MS)
    return () => clearTimeout(timer)
  }, [firstLoadDone, loadFailed, timedOut, retryToken])

  const retryFirstLoad = useCallback(() => {
    setLoadFailed(false)
    setTimedOut(false)
    setStagesReady(false)
    setCandidatesReady(false)
    setRetryToken((t) => t + 1)
  }, [])

  const getTimeInfo = useCallback((a: PipelineAssociation) => {
    const base = a.entered_stage_at || a.created_at
    const nowMs = Date.now()
    const startedMs = base ? new Date(base).getTime() : nowMs
    let diffSec = Math.max(0, Math.floor((nowMs - startedMs) / 1000))

    // Check if the candidate has recent activity (priority 1-3 means scorecard/interview activity)
    const status = statusMap.get(a.id)
    const hasRecentActivity = status && status.priority <= 3

    if (diffSec < 60) {
      return { label: `${diffSec}s`, variant: 'success' as const }
    }
    const diffMin = Math.floor(diffSec / 60)
    if (diffMin < 60) {
      return { label: `${diffMin}m`, variant: 'success' as const }
    }
    const diffH = Math.floor(diffMin / 60)
    if (diffH < 24) {
      return { label: `${diffH}h`, variant: 'success' as const }
    }
    const diffD = Math.floor(diffH / 24)
    if (diffD < 7) {
      return { label: `${diffD}d`, variant: hasRecentActivity ? 'success' as const : 'warning' as const }
    }
    if (diffD >= 28) {
      const months = Math.max(1, Math.floor(diffD / 30))
      return { label: `${months}mo`, variant: hasRecentActivity ? 'warning' as const : 'destructive' as const }
    }
    const diffW = Math.floor(diffD / 7)
    return { label: `${diffW}w`, variant: hasRecentActivity ? 'warning' as const : 'destructive' as const }
  }, [statusMap])

  // Recommended: what needs you first, then the longest waiting (src/lib/pipelineSort.ts).
  const sortByStatusPriority = useMemo(() => recommendedOrder<PipelineAssociation>(statusMap), [statusMap])

  // Filter by favorite
  const filterByFavorite = useCallback((assoc: PipelineAssociation) => {
    if (favoriteFilter.length === 0) return true
    if (favoriteFilter.includes('yes') && assoc.is_favorite) return true
    if (favoriteFilter.includes('no') && !assoc.is_favorite) return true
    return false
  }, [favoriteFilter])

  // External search filter (name / role / company)
  const externalTerm = (searchTerm || '').trim().toLowerCase()
  const filterBySearchTerm = useCallback((assoc: PipelineAssociation) => {
    if (!externalTerm) return true
    const hay = [
      assoc.candidate_name,
      (assoc as any).candidate_role,
      (assoc as any).candidate_company,
    ].filter(Boolean).join(' ').toLowerCase()
    return hay.includes(externalTerm)
  }, [externalTerm])

  const activeFilters = pipelineFilters ?? []
  const filterByToolbar = useCallback((assoc: PipelineAssociation) => (
    matchesPipelineFilters({
      is_favorite: assoc.is_favorite,
      created_at: assoc.created_at,
      entered_stage_at: assoc.entered_stage_at,
      ai_fit_score: assoc.ai_fit_score ?? null,
    }, activeFilters)
  ), [activeFilters])

  // Sorted candidates by stage (for board view rendering)
  const sortedByStage = useMemo(() => {
    const result: Record<string, PipelineAssociation[]> = {}
    for (const opt of stageOptions) {
      const arr = (byStage[opt.jhsId] || []).filter(filterByFavorite).filter(filterBySearchTerm).filter(filterByToolbar)
      result[opt.jhsId] = sortBy(
        arr,
        sortKey,
        (a) => ({
          name: a.candidate_name || '',
          fit: typeof a.ai_fit_score === 'number' ? a.ai_fit_score : null,
          addedAt: ms(a.created_at),
          stageAt: ms(a.entered_stage_at || a.created_at),
          activityAt: lastActivity?.[a.candidate_id] ?? null,
        }),
        sortByStatusPriority,
      )
    }
    return result
  }, [byStage, stageOptions, sortByStatusPriority, filterByFavorite, filterBySearchTerm, filterByToolbar, sortKey, lastActivity])


  const allVisibleIds = useMemo(
    () => stageOptions.flatMap((o) => (sortedByStage[o.jhsId] || []).map((a) => a.id)),
    [stageOptions, sortedByStage],
  )

  const selectAllInPipeline = useCallback(() => {
    setSelectedIds(() => {
      const next = new Set(allVisibleIds)
      emitSelectedCandidateIds(next)
      return next
    })
  }, [allVisibleIds, emitSelectedCandidateIds])

  // Flat list of candidates for list view
  const flatCandidates = useMemo(() => {
    const rows: { assoc: PipelineAssociation; stage: JobStage; stageJhsId: string }[] = []
    for (const opt of stageOptions) {
      for (const a of sortedByStage[opt.jhsId] || []) {
        rows.push({ assoc: a, stage: opt.stage, stageJhsId: opt.jhsId })
      }
    }
    return rows
  }, [sortedByStage, stageOptions])

  // List view helpers
  const [search, setSearch] = useState('')
  const [stageFilter, setStageFilter] = useState<string>('all')

  const distinctStages = useMemo(() => {
    return Array.from(new Set(stageOptions.map(opt => opt.stage.stage_name))).filter(Boolean)
  }, [stageOptions])

  type ListRow = {
    id: string
    candidateId: string
    name: string
    stageName: string
    stageType: string
    timeLabel: string
    timeVariant: import('@/components/ui/badge').BadgeProps['variant']
    timeSortValue: number
    linkedinUrl?: string
  }

  const listRows: ListRow[] = useMemo(() => {
    const now = Date.now()
    return flatCandidates.map(({ assoc, stage }) => {
      const base = assoc.entered_stage_at || assoc.created_at
      const timeMs = Math.max(0, now - new Date(base).getTime())
      const t = getTimeInfo(assoc)
      return {
        id: assoc.id,
        candidateId: assoc.candidate_id,
        name: assoc.candidate_name || 'Unnamed Candidate',
        stageName: stage.stage_name,
        stageType: stage.stage_type,
        timeLabel: t.label,
        timeVariant: t.variant,
        timeSortValue: timeMs,
        linkedinUrl: assoc.linkedin_url || undefined,
      }
    })
  }, [flatCandidates, getTimeInfo])

  const filteredRows = useMemo(() => {
    const term = search.trim().toLowerCase()
    return listRows.filter((r) =>
      (stageFilter === 'all' || r.stageName === stageFilter) &&
      (term === '' || r.name.toLowerCase().includes(term))
    )
  }, [listRows, stageFilter, search])

  const { sortedData, sortConfig, requestSort } = useSortableTable<ListRow>(filteredRows, {
    key: 'timeSortValue',
    direction: 'desc',
  })

  const groupedByStage = useMemo(() => {
    const map = new Map<string, { stageType: string; rows: ListRow[] }>()
    for (const row of sortedData) {
      const entry = map.get(row.stageName) || { stageType: row.stageType, rows: [] }
      entry.rows.push(row)
      map.set(row.stageName, entry)
    }
    return Array.from(map.entries()).map(([stageName, v]) => ({ stageName, stageType: v.stageType, rows: v.rows }))
  }, [sortedData])

  const defaultOpenGroups = useMemo(() => groupedByStage.map(g => g.stageName), [groupedByStage])

  // Board and list views draw the same order: stage by stage, the Sort (Recommended: status priority) within a stage.
  const orderedCandidateIds = useMemo(
    () => stageOptions.flatMap((opt) => (sortedByStage[opt.jhsId] || []).map((a) => a.candidate_id)),
    [sortedByStage, stageOptions],
  )

  // Update ref whenever orderedCandidateIds changes (for snapshot capture)
  useEffect(() => {
    if (!isStatusLoading && orderedCandidateIds.length > 0) {
      navigationSnapshotRef.current = orderedCandidateIds
    }
  }, [orderedCandidateIds, isStatusLoading])

  // Snapshot navigation order when sheet opens - this is the KEY fix
  // Navigation will use this snapshot throughout the session, not the live order
  const handleOpenCandidateSheet = useCallback((candidateId: string) => {
    // Capture current visual order as the navigation order for this session
    const currentOrder = navigationSnapshotRef.current.length > 0 
      ? navigationSnapshotRef.current 
      : orderedCandidateIds
    setNavigationSnapshot(currentOrder)
    setSelectedCandidateId(candidateId)
    setPanelOpen(true)
  }, [orderedCandidateIds])

  // Use snapshot for navigation (not live orderedCandidateIds)
  const activeNavigationOrder = panelOpen && navigationSnapshot.length > 0 
    ? navigationSnapshot 
    : orderedCandidateIds

  const currentIndex = selectedCandidateId 
    ? activeNavigationOrder.indexOf(selectedCandidateId) 
    : -1
  const hasPrev = currentIndex > 0
  const hasNext = currentIndex >= 0 && currentIndex < activeNavigationOrder.length - 1

  const handlePrevCandidate = useCallback(() => {
    if (currentIndex > 0) {
      setSelectedCandidateId(activeNavigationOrder[currentIndex - 1])
    }
  }, [currentIndex, activeNavigationOrder])

  const handleNextCandidate = useCallback(() => {
    if (currentIndex >= 0 && currentIndex < activeNavigationOrder.length - 1) {
      setSelectedCandidateId(activeNavigationOrder[currentIndex + 1])
    }
  }, [currentIndex, activeNavigationOrder])

  // Clear snapshot when sheet closes
  useEffect(() => {
    if (!panelOpen) {
      setNavigationSnapshot([])
    }
  }, [panelOpen])

  // ── Board / List shared truth ──────────────────────────────────────────────
  // Switching layout clears the selection — what's picked doesn't survive it.
  useEffect(() => {
    setSelectedIds(new Set())
    emitSelectedCandidateIds(new Set())
    setSelectionMode(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentView])

  // Esc clears the selection in both views.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Esc during a drag only cancels the drag (dnd-kit); the selection stays.
      // Esc in an open menu, popover or dialog closes that, not the selection.
      if (e.key === 'Escape' && !document.querySelector('.gio-board-slot') && !floatingLayerOpen()) {
        setSelectedIds(new Set())
        emitSelectedCandidateIds(new Set())
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [emitSelectedCandidateIds])

  const stageColorByJhsId = useMemo(() => {
    const m = new Map<string, string>()
    stageOptions.forEach((opt, i) => m.set(opt.jhsId, stageColor(opt.stage.stage_type, i)))
    return m
  }, [stageOptions])

  const { share: pipelineShare } = useJobPipelineShare(jobId)
  // Recruiting stages get an eye marker while the client view is live.
  const clientVisibility = useMemo(() => {
    const m = new Map<string, boolean>()
    if (!pipelineShare?.is_public) return m
    const recruiting = stageOptions.filter((o) => !NON_RECRUITING_STAGE_TYPES.has(String(o.stage.stage_type)))
    if (Array.isArray(pipelineShare.visible_stage_ids) && pipelineShare.visible_stage_ids.length) {
      const sel = new Set(pipelineShare.visible_stage_ids)
      recruiting.forEach((o) => m.set(o.jhsId, sel.has(o.jhsId)))
    } else {
      const start = Math.max(0, recruiting.findIndex((o) => o.jhsId === pipelineShare.from_stage_id))
      recruiting.forEach((o, i) => m.set(o.jhsId, i >= start))
    }
    return m
  }, [pipelineShare, stageOptions])

  const ownerIds = useMemo(
    () => Array.from(new Set(allAssociations.map((a) => a.added_by).filter(Boolean))) as string[],
    [allAssociations],
  )

  const { data: ownerProfiles } = useQuery({
    queryKey: ['pipeline-owner-profiles', jobId, ownerIds.slice().sort().join(',')],
    queryFn: async () => {
      if (ownerIds.length === 0) return []
      const { data } = await supabase
        .from('profiles')
        .select('user_id, first_name, last_name, avatar_url')
        .in('user_id', ownerIds)
      return data || []
    },
    enabled: ownerIds.length > 0,
    staleTime: 5 * 60 * 1000,
  })

  const ownerById = useMemo(() => {
    const m = new Map<string, { name: string; avatar: string | null }>()
    for (const p of ownerProfiles || []) {
      const name = [p.first_name, p.last_name].filter(Boolean).join(' ').trim()
      m.set(p.user_id, { name: name || '—', avatar: (p as any).avatar_url ?? null })
    }
    return m
  }, [ownerProfiles])

  const listGroups: PipelineListGroup[] = useMemo(
    () =>
      stageOptions.map((opt) => ({
        jhsId: opt.jhsId,
        name: opt.stage.stage_name,
        color: stageColorByJhsId.get(opt.jhsId) || '#6F3FF5',
        rows: (sortedByStage[opt.jhsId] || []).map((a) => {
          const owner = a.added_by ? ownerById.get(a.added_by) : undefined
          return {
            id: a.id,
            candidateId: a.candidate_id,
            name: a.candidate_name || 'Unnamed candidate',
            role: a.current_role ?? null,
            company: a.current_company ?? null,
            score: a.ai_fit_score ?? null,
            days: daysInStage(a.entered_stage_at, a.created_at),
            status: statusMap.get(a.id) ?? null,
            ownerName: owner?.name ?? null,
            ownerAvatarUrl: owner?.avatar ?? null,
            isFavorite: a.is_favorite,
          }
        }),
      })),
    [stageOptions, sortedByStage, stageColorByJhsId, ownerById, statusMap],
  )

  const listStages = useMemo(
    () => stageOptions.map((o) => ({ jhsId: o.jhsId, name: o.stage.stage_name })),
    [stageOptions],
  )

  const openCandidate = useCallback(
    (candidateId: string) => {
      if (onCandidateClick) {
        const currentOrder = navigationSnapshotRef.current.length > 0
          ? navigationSnapshotRef.current
          : orderedCandidateIds
        onCandidateClick(candidateId, currentOrder)
      } else {
        handleOpenCandidateSheet(candidateId)
      }
    },
    [onCandidateClick, orderedCandidateIds, handleOpenCandidateSheet],
  )

  // ── §16 Loading vs empty ────────────────────────────────────────────────────
  const filtersActive = !!externalTerm || activeFilters.length > 0 || favoriteFilter.length > 0
  const inViewTotal = useMemo(
    () => stageOptions.reduce((n, o) => n + (byStage[o.jhsId]?.length || 0), 0),
    [stageOptions, byStage],
  )
  // null: show the board or list. Otherwise which empty state.
  const emptyKind: PipelineEmptyKind | null =
    stageOptions.length === 0 || allVisibleIds.length > 0
      ? null
      : inViewTotal > 0 && filtersActive
        ? 'filtered'
        : totalAssociations > 0
          ? 'elsewhere'
          : 'empty'
  // The Clear filters button disappears with the empty state; keep focus in the
  // pipeline area instead of dropping it to the page.
  const contentRef = useRef<HTMLDivElement>(null)
  const clearAllFilters = useCallback(() => {
    setFavoriteFilter([])
    onClearFilters?.()
    requestAnimationFrame(() => contentRef.current?.focus({ preventScroll: true }))
  }, [onClearFilters])

  // Empty → first candidate (realtime or after Add candidate): the empty state fades
  // out over --dur-hover while the board appears, and the new cards rise and flash.
  const [leavingEmpty, setLeavingEmpty] = useState<PipelineEmptyKind | null>(null)
  const [arrivingIds, setArrivingIds] = useState<Set<string>>(() => new Set())
  const prevEmptyKind = useRef<PipelineEmptyKind | null>(null)
  // Timers live in a ref so a quick second change can't cancel them and leave the
  // overlay or the arrival class behind; cleared on unmount.
  const arrivalTimers = useRef<{ leave?: ReturnType<typeof setTimeout>; settle?: ReturnType<typeof setTimeout> }>({})
  useEffect(() => () => {
    clearTimeout(arrivalTimers.current.leave)
    clearTimeout(arrivalTimers.current.settle)
  }, [])
  // Layout effect: the new cards must carry their rise class on the first frame they paint.
  React.useLayoutEffect(() => {
    const prev = prevEmptyKind.current
    prevEmptyKind.current = firstLoadDone ? emptyKind : null
    if (!firstLoadDone || !prev || prev === 'filtered' || emptyKind) return
    setLeavingEmpty(prev)
    setArrivingIds(new Set(allVisibleIds))
    clearTimeout(arrivalTimers.current.leave)
    clearTimeout(arrivalTimers.current.settle)
    arrivalTimers.current.leave = setTimeout(() => setLeavingEmpty(null), 160)
    arrivalTimers.current.settle = setTimeout(() => setArrivingIds(new Set()), 1600)
    // Only the empty → populated transition matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [emptyKind, firstLoadDone])

  const renderEmpty = (kind: PipelineEmptyKind, still = false) => (
    <PipelineEmptyCard>
      <CandidatesEmpty
        filtered={kind === 'filtered'}
        onceKey={`pipeline-empty:${jobId}`}
        animate={!still}
        title={
          kind === 'filtered'
            ? 'No candidates match these filters'
            : kind === 'elsewhere'
              ? 'No one in the recruiting process yet'
              : 'No candidates yet'
        }
        body={
          kind === 'filtered'
            ? 'Clear filters to see everyone in this job.'
            : kind === 'elsewhere'
              ? "This job's candidates are in other sections for now. They show up here as they move into the recruiting process."
              : 'Applications land here the moment your posting goes live. You can also add someone manually.'
        }
        primary={
          kind === 'filtered'
            ? { label: 'Clear filters', icon: <XIcon size={16} />, onClick: clearAllFilters }
            : onAddCandidateClick
              ? { label: 'Add candidate', icon: <UserPlus size={16} />, onClick: onAddCandidateClick }
              : undefined
        }
        secondary={
          kind === 'empty' && postingAction
            ? postingAction.kind === 'share'
              ? { label: 'Share posting', icon: <LinkIcon size={16} />, onClick: postingAction.onClick }
              : { label: 'Create job post', icon: <Plus size={16} />, onClick: postingAction.onClick }
            : undefined
        }
      />
    </PipelineEmptyCard>
  )

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      {showHeader && (
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-xl font-semibold text-text-primary">Pipeline Overview</h1>
            <p className="text-sm text-text-secondary hidden md:block">Columns reflect the job's hiring plan stages.</p>
          </div>
          <div className="flex gap-2">
            <Button
              size="icon"
              variant="ghost"
              aria-label="Board view"
              className={`${currentView === 'board' ? 'bg-foreground text-background hover:bg-foreground' : 'text-text-secondary hover:bg-transparent'} !rounded-full`}
              onClick={() => setCurrentView('board')}
            >
              <LayoutGrid className="h-4 w-4" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              aria-label="List view"
              className={`${currentView === 'list' ? 'bg-foreground text-background hover:bg-foreground' : 'text-text-secondary hover:bg-transparent'} !rounded-full`}
              onClick={() => setCurrentView('list')}
            >
              <List className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Filter chips (only when internal header is shown; toolbar lives in JobDetail otherwise) */}
      {showHeader && (
        <div className="hidden sm:flex flex-wrap items-center gap-2">
          <FilterChipPopover
            label="Favorite"
            options={[
              { value: 'yes', label: 'Favorites', count: allAssociations.filter(a => a.is_favorite).length },
              { value: 'no', label: 'Not Favorites', count: allAssociations.filter(a => !a.is_favorite).length },
            ]}
            selectedValues={favoriteFilter}
            onSelectionChange={setFavoriteFilter}
          />
        </div>
      )}

      {/* §16: skeleton on the first load only (crossfades out), then the error with
          Retry, the empty state, or the board / list. Refreshes never bring it back. */}
      <Loadable
        loading={!firstLoadDone && !loadFailed && !timedOut}
        skeleton={<PipelineSkeleton view={currentView} />}
        className="flex-1 min-h-0 [grid-template-rows:minmax(0,1fr)]"
      >
      {!firstLoadDone ? (
        <PipelineLoadError timedOut={timedOut && !loadFailed} onRetry={retryFirstLoad} />
      ) : (
      <div ref={contentRef} tabIndex={-1} className="relative h-full min-h-0 outline-none">
      {emptyKind ? (
        renderEmpty(emptyKind)
      ) : currentView === 'board' ? (
        <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={onDragCancel}>
          <div ref={boardRef} style={{ display: 'flex', gap: 12, height: '100%', overflowX: 'auto', overflowY: 'hidden' }}>
            {stageOptions.length === 0 && (
              <Card className="min-w-[280px]">
                <CardContent className="py-8 text-center text-text-secondary text-sm">
                  No hiring plan defined yet.
                </CardContent>
              </Card>
            )}

            {stageOptions.map((opt) => {
              const rows = sortedByStage[opt.jhsId] || []
              const color = stageColorByJhsId.get(opt.jhsId) || '#6F3FF5'
              return (
                <ColumnShell
                  key={opt.jhsId}
                  id={opt.jhsId}
                  header={
                    <div
                      className="flex items-center justify-between shrink-0"
                      style={{
                        padding: '10px 12px',
                        background: '#fff',
                        borderBottom: '1px solid #E7E8EE',
                        borderRadius: '12px 12px 0 0',
                      }}
                    >
                      <div className="flex items-center" style={{ gap: 6, minWidth: 0 }}>
                        <span
                          aria-hidden
                          className="shrink-0"
                          style={{ width: 8, height: 8, borderRadius: 999, background: color }}
                        />
                        <span
                          className="truncate"
                          title={opt.stage.stage_name}
                          style={{
                            fontFamily: 'Poppins, sans-serif',
                            fontSize: 12,
                            fontWeight: 600,
                            letterSpacing: '-0.005em',
                            color: '#1F2230',
                          }}
                        >
                          {opt.stage.stage_name}
                        </span>
                        <span
                          className="shrink-0 tabular-nums"
                          style={{ fontFamily: 'Inter, sans-serif', fontSize: 10.5, color: '#8B8F9E' }}
                        >
                          {rows.length}
                        </span>
                        {clientVisibility.has(opt.jhsId) && (
                          <span
                            className="shrink-0 inline-flex"
                            title={clientVisibility.get(opt.jhsId) ? 'Visible in the client view' : 'Private — not in the client view'}
                          >
                            {clientVisibility.get(opt.jhsId)
                              ? <Eye size={12} color="#6F3FF5" />
                              : <EyeOff size={12} color="#C2C6D2" />}
                          </span>
                        )}
                        {stageHasAutomation.get(opt.jhsId) && (
                          <Zap className="h-3 w-3 shrink-0 text-virgilio-purple fill-virgilio-purple" />
                        )}
                      </div>
                      <DropdownMenu
                        open={openStageMenu === opt.jhsId}
                        onOpenChange={(o) => setOpenStageMenu(o ? opt.jhsId : null)}
                      >
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            aria-label="Stage actions"
                            className="inline-flex items-center justify-center shrink-0"
                            style={{
                              width: 24,
                              height: 24,
                              borderRadius: 6,
                              color: '#8B8F9E',
                              background: openStageMenu === opt.jhsId ? '#F1F0EC' : 'transparent',
                            }}
                          >
                            <MoreHorizontal size={13} />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" sideOffset={8} className="min-w-[208px]">
                          <DropdownMenuItem
                            onSelect={() => { setSelectionMode(true); selectAllInStage(opt.jhsId) }}
                          >
                            <CheckSquare size={13} />
                            Select all in {opt.stage.stage_name}
                            <span className="ml-auto text-[11.5px] text-[#8B8F9E] tabular-nums">
                              {rows.length}
                            </span>
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onSelect={() => { setSelectionMode(true); selectAllInPipeline() }}
                          >
                            <CheckSquare size={13} />
                            Select all in pipeline
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem onSelect={() => onAddCandidateClick?.()}>
                            Add candidate to stage
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => onOpenStageSettings?.(opt.jhsId)}>
                            Rename stage
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => onOpenStageSettings?.(opt.jhsId)}>
                            Stage settings
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  }
                >
                  {/* An empty stage stays empty (just its Add candidate button): the
                      illustration is only for a pipeline with no candidates at all. */}
                  {rows.map((assoc) => {
                    const isPartOfBulkDrag = activeId !== null &&
                      activeId !== assoc.id &&
                      selectedIds.has(assoc.id) &&
                      selectedIds.has(activeId) &&
                      selectedIds.size > 1
                    return (
                      <DraggableCandidateCard id={assoc.id} key={assoc.id} isPartOfBulkDrag={isPartOfBulkDrag} skipOffscreen={rows.length > 100}>
                        <div className={arrivingIds.has(assoc.id) ? 'gio-arrive' : undefined}>
                        <CandidateCard
                          candidateId={assoc.candidate_id}
                          associationId={assoc.id}
                          candidateName={assoc.candidate_name}
                          linkedinUrl={assoc.linkedin_url}
                          phone={assoc.phone}
                          stageOptions={stageOptions}
                          currentStageJhsId={opt.jhsId}
                          daysInStage={daysInStage(assoc.entered_stage_at, assoc.created_at)}
                          onMove={(toId) => handleMove(assoc.id, toId)}
                          onClick={() => openCandidate(assoc.candidate_id)}
                          showCheckbox
                          checkboxAlwaysVisible={columnHasSelection(opt.jhsId)}
                          selected={isSelected(assoc.id)}
                          checked={isSelected(assoc.id)}
                          onCheckedChange={(v) => handleCardSelect(assoc.id, opt.jhsId, !!v)}
                          onCheckboxClick={(e) => handleCheckboxModifiers(e, assoc.id, opt.jhsId)}
                          jobId={jobId}
                          whatsappTemplateSentAt={assoc.whatsapp_template_sent_at}
                          isFavorite={assoc.is_favorite}
                          aiFitScore={assoc.ai_fit_score}
                          status={statusMap.get(assoc.id) ?? null}
                        />
                        </div>
                      </DraggableCandidateCard>
                    )
                  })}
                  <button
                    type="button"
                    onClick={() => onAddCandidateClick?.()}
                    className="inline-flex items-center justify-center"
                    style={{
                      width: '100%',
                      padding: '8px 10px',
                      marginTop: 4,
                      background: 'transparent',
                      border: '1px dashed #D1D0CB',
                      borderRadius: 8,
                      color: '#5A6072',
                      fontFamily: 'Inter, sans-serif',
                      fontSize: 11.5,
                      fontWeight: 500,
                      gap: 6,
                    }}
                  >
                    <Plus size={12} /> Add candidate
                  </button>
                </ColumnShell>
              )
            })}
          </div>
          <DragOverlay dropAnimation={dropAnimation}>
            {activeId && assocMap.get(activeId) ? (
              (() => {
                const { assoc, stageJhsId } = assocMap.get(activeId)!
                const dragCount = (selectedIds.has(activeId) && selectedIds.size > 1)
                  ? selectedIds.size
                  : 1

                return (
                  <div className="relative w-[280px] pointer-events-none">
                    {dragCount > 1 && (
                      <>
                        <div className="absolute -top-2 left-2 right-2 h-full rounded-[10px] bg-white border border-[#E7E8EE] shadow-md opacity-50" />
                        <div className="absolute -top-1 left-1 right-1 h-full rounded-[10px] bg-white border border-[#E7E8EE] shadow-md opacity-70" />
                      </>
                    )}
                    <BoardLift className="relative rounded-[10px]">
                      <CandidateCard
                        candidateId={assoc.candidate_id}
                        associationId={assoc.id}
                        candidateName={assoc.candidate_name}
                        linkedinUrl={assoc.linkedin_url}
                        phone={assoc.phone}
                        stageOptions={stageOptions}
                        currentStageJhsId={stageJhsId}
                        daysInStage={daysInStage(assoc.entered_stage_at, assoc.created_at)}
                        onMove={(toId) => handleMove(assoc.id, toId)}
                        isFavorite={assoc.is_favorite}
                          aiFitScore={assoc.ai_fit_score}
                      />
                    </BoardLift>
                    {dragCount > 1 && (
                      <Badge
                        className="absolute -top-3 -right-3 bg-primary text-primary-foreground shadow-lg z-10 min-w-[24px] justify-center"
                      >
                        {dragCount}
                      </Badge>
                    )}
                  </div>
                )
              })()
            ) : null}
          </DragOverlay>
        </DndContext>
      ) : (
        <PipelineListView
          groups={listGroups}
          stages={listStages}
          selectedIds={selectedIds}
          onToggleRow={(assocId, stageJhsId, e) => {
            handleCheckboxModifiers(e, assocId, stageJhsId)
            handleCardSelect(assocId, stageJhsId, !selectedIds.has(assocId))
          }}
          onToggleStage={(stageJhsId) => { setSelectionMode(true); selectAllInStage(stageJhsId) }}
          onRowClick={(candidateId) => openCandidate(candidateId)}
          onMove={(assocId, toStageJhsId) => { handleMove(assocId, toStageJhsId) }}
        />
      )}
      {leavingEmpty && (
        <div aria-hidden="true" {...({ inert: '' } as Record<string, string>)} className="gio-empty-leave pointer-events-none absolute inset-0">
          {renderEmpty(leavingEmpty, true)}
        </div>
      )}
      </div>
      )}
      </Loadable>
      {!onCandidateClick && (
        <CandidateProfileSheet open={panelOpen} onOpenChange={(o) => setPanelOpen(o)} candidateId={selectedCandidateId} jobId={jobId} hasPrev={hasPrev} hasNext={hasNext} onNavigatePrev={handlePrevCandidate} onNavigateNext={handleNextCandidate} onStageChanged={() => { silentRefresh(); onStageChanged?.(); }} />
      )}
    </div>
  )
}


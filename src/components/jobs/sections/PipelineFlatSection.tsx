import * as React from 'react'
import { PipelineToolbar } from '@/components/jobs/PipelineToolbar'
import type { PipelineFilter } from '@/components/jobs/pipelineFilters'
import { SelectionBar } from '@/components/shared/SelectionBar'
import { PipelineSectionTable } from './PipelineSectionTable'
import { getSectionConfig, type PSHandlers, type PSSection } from './pipelineSectionConfigs'
import { usePipelineSectionRows } from './usePipelineSectionRows'
import { saveCandidateNavOrder } from '@/lib/candidateNavOrder'
import { defaultSort, ms, sortBy, type PipelineSortKey } from '@/lib/pipelineSort'
import type { PSRowData } from './pipelineSectionConfigs'

/** What the Sort reads from a candidate's place in the job. */
interface SortAssoc {
  candidate_id: string
  created_at?: string | null
  entered_stage_at?: string | null
  offered_at?: string | null
  hired_at?: string | null
}

/**
 * The screen for the four flat sections — toolbar (no Board/List toggle),
 * one generic table, one shared selection bar. Sections differ by config only.
 */
export function PipelineFlatSection({
  jobId,
  section,
  candidates,
  associations,
  stageMap,
  isLoading,
  totalCount,
  loadError = null,
  onRetry,
  filters,
  onFiltersChange,
  search,
  onSearchChange,
  selectedIds,
  onSelectedIdsChange,
  handlers,
  sortKey,
  sortMenu,
  lastActivity,
}: {
  jobId: string
  section: PSSection
  candidates: any[]
  associations: any[]
  stageMap: Record<string, { type: string; name: string }>
  isLoading?: boolean
  /** How many candidates the section holds before filters and search. */
  totalCount?: number
  loadError?: 'failed' | 'timeout' | null
  onRetry?: () => void
  filters: PipelineFilter[]
  onFiltersChange: (next: PipelineFilter[]) => void
  search: string
  onSearchChange: (v: string) => void
  selectedIds: string[]
  onSelectedIdsChange: (next: string[]) => void
  handlers: PSHandlers
  /** The toolbar's Sort for this tab (the tab's own default when absent). */
  sortKey?: PipelineSortKey | null
  sortMenu?: React.ReactNode
  /** Latest activity per candidate id (ms), for the "Latest activity" sort. */
  lastActivity?: Record<string, number>
}) {
  const baseRows = usePipelineSectionRows({ jobId, section, candidates, associations, stageMap })
  const assocByCandidate = React.useMemo(
    () => new Map((associations || []).map((a: SortAssoc) => [a.candidate_id, a])),
    [associations],
  )
  // The rows in the toolbar's Sort; a tie keeps the order they came in.
  const key = sortKey ?? defaultSort(section)
  const rows = React.useMemo(
    () =>
      sortBy(baseRows, key, (r) => {
        const a: Partial<SortAssoc> = assocByCandidate.get(r.id) ?? {}
        return {
          name: r.name,
          fit: r.score ?? null,
          addedAt: ms(a.created_at),
          activityAt: lastActivity?.[r.id] ?? null,
          offeredAt: ms(r.offerSentAt || a.offered_at || a.entered_stage_at),
          hiredAt: ms(a.hired_at || a.entered_stage_at),
          rejectedAt: ms(r.rejectedAt),
          reason: r.status?.label ?? null,
          owner: r.ownerName ?? null,
        }
      }),
    [baseRows, key, assocByCandidate, lastActivity],
  )
  // Every way into a profile from this list (the row, Open offer, Open profile, Email candidate,
  // Move to job) first saves the list as shown, so the profile's ‹ › walk it and stop at its ends.
  const listHandlers = React.useMemo<PSHandlers>(() => {
    const remember = (open?: (row: PSRowData) => void) =>
      open
        ? (row: PSRowData) => {
            saveCandidateNavOrder(jobId, section, rows.map((r) => r.id))
            open(row)
          }
        : undefined
    return { ...handlers, onOpenRow: remember(handlers.onOpenRow), onMoveToJob: remember(handlers.onMoveToJob) }
  }, [handlers, jobId, section, rows])
  const cfg = React.useMemo(() => getSectionConfig(section, listHandlers), [section, listHandlers])

  // Changing section drops the selection — the set is no longer what you saw.
  React.useEffect(() => {
    onSelectedIdsChange([])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section])

  const PrimaryIcon = cfg.primary?.icon

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="shrink-0">
        <PipelineToolbar
          filters={filters}
          onFiltersChange={onFiltersChange}
          search={search}
          onSearchChange={onSearchChange}
          showViewToggle={false}
          sort={sortMenu}
          primary={
            cfg.primary ? (
              <button
                type="button"
                onClick={cfg.primary.onClick}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  height: 28,
                  padding: '0 11px',
                  borderRadius: 8,
                  background: '#0d0d09',
                  color: '#fffcf9',
                  border: '1px solid transparent',
                  fontFamily: "'Poppins', system-ui, sans-serif",
                  fontWeight: 500,
                  fontSize: 12,
                  letterSpacing: '-0.005em',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                {PrimaryIcon ? <PrimaryIcon size={14} /> : null}
                {cfg.primary.label}
              </button>
            ) : undefined
          }
        />
      </div>

      <div style={{ flex: 1, minHeight: 0, padding: '12px 28px 24px' }}>
        <PipelineSectionTable
          grid={cfg.grid}
          columns={cfg.columns}
          rows={rows}
          actions={cfg.actions}
          empty={cfg.empty}
          isLoading={isLoading}
          filtered={(totalCount ?? candidates.length) > 0 && rows.length === 0}
          onClearFilters={() => {
            onFiltersChange([])
            onSearchChange('')
          }}
          loadError={loadError}
          onRetry={onRetry}
          emptyKey={`section-empty:${jobId}:${section}`}
          selectedIds={selectedIds}
          onSelectedIdsChange={onSelectedIdsChange}
          onOpenRow={(row) => listHandlers.onOpenRow?.(row)}
        />
      </div>

      <SelectionBar
        count={selectedIds.length}
        actions={cfg.bulk.actions}
        onClear={() => onSelectedIdsChange([])}
        totalCount={rows.length}
        onSelectAll={() => onSelectedIdsChange(rows.map((r) => r.id))}
      />
    </div>
  )
}

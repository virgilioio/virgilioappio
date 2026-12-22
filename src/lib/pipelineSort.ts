/**
 * Sorting a job's pipeline (Allan, 2026-12-22). Every tab opens on the order it always had;
 * the Sort menu offers others. Recruiting sorts inside each stage (stages keep the plan's
 * order), and its default, Recommended, is the board's own: what needs you first (decision
 * ready, scorecards owed, interview scheduled, needs scheduling, booking link sent), then
 * whoever has waited longest. Any other sort falls back to that order on a tie, so equal
 * candidates never shuffle. The profile's ‹ › walk whatever order is on screen.
 */

export type SortSection = 'recruiting' | 'application' | 'offers' | 'hired' | 'rejected'

export type PipelineSortKey =
  | 'recommended'
  | 'fit_desc'
  | 'fit_asc'
  | 'added_desc'
  | 'added_asc'
  | 'stage_long'
  | 'stage_short'
  | 'activity'
  | 'name_asc'
  | 'name_desc'
  | 'offer_oldest'
  | 'offer_newest'
  | 'hired_first'
  | 'hired_latest'
  | 'date_desc'
  | 'date_asc'
  | 'reason'
  | 'owner'

export interface SortOption {
  key: PipelineSortKey
  label: string
  /** A second line under the label in the menu. */
  hint?: string
  /** A divider goes above this option. */
  divider?: boolean
}

const O: Record<PipelineSortKey, Omit<SortOption, 'divider'>> = {
  recommended: { key: 'recommended', label: 'Recommended', hint: 'What needs you first' },
  fit_desc: { key: 'fit_desc', label: 'Highest Gio Fit' },
  fit_asc: { key: 'fit_asc', label: 'Lowest Gio Fit' },
  added_desc: { key: 'added_desc', label: 'Newest added' },
  added_asc: { key: 'added_asc', label: 'Oldest added' },
  stage_long: { key: 'stage_long', label: 'Longest in stage' },
  stage_short: { key: 'stage_short', label: 'Newest in stage' },
  activity: { key: 'activity', label: 'Latest activity' },
  name_asc: { key: 'name_asc', label: 'Name A–Z' },
  name_desc: { key: 'name_desc', label: 'Name Z–A' },
  offer_oldest: { key: 'offer_oldest', label: 'Longest waiting', hint: 'The oldest offer first' },
  offer_newest: { key: 'offer_newest', label: 'Newest offer' },
  hired_first: { key: 'hired_first', label: 'First hired' },
  hired_latest: { key: 'hired_latest', label: 'Latest hired' },
  date_desc: { key: 'date_desc', label: 'Newest rejected' },
  date_asc: { key: 'date_asc', label: 'Oldest rejected' },
  reason: { key: 'reason', label: 'Reason A–Z' },
  owner: { key: 'owner', label: 'Decided by A–Z' },
}

const list = (...rows: (PipelineSortKey | '|')[]): SortOption[] => {
  const out: SortOption[] = []
  let divider = false
  for (const r of rows) {
    if (r === '|') divider = true
    else {
      out.push(divider ? { ...O[r], divider: true } : O[r])
      divider = false
    }
  }
  return out
}

/** Each tab's options; the first is the tab's default, the order it always had. */
export const SORT_OPTIONS: Record<SortSection, SortOption[]> = {
  recruiting: list('recommended', '|', 'fit_desc', 'fit_asc', '|', 'added_desc', 'added_asc', 'stage_long', 'stage_short', 'activity', '|', 'name_asc'),
  application: list('fit_desc', 'fit_asc', '|', 'added_desc', 'added_asc', 'activity', '|', 'name_asc'),
  offers: list('offer_oldest', 'offer_newest', '|', 'fit_desc', 'activity', '|', 'name_asc'),
  hired: list('hired_first', 'hired_latest', '|', 'fit_desc', 'activity', '|', 'name_asc'),
  rejected: list('date_desc', 'date_asc', '|', 'fit_desc', 'fit_asc', '|', 'name_asc', 'name_desc', 'reason', 'owner'),
}

export const isSortSection = (s: string): s is SortSection => s in SORT_OPTIONS

export const defaultSort = (section: SortSection): PipelineSortKey => SORT_OPTIONS[section][0].key

export const validSort = (section: SortSection, key: string | null | undefined): key is PipelineSortKey =>
  !!key && SORT_OPTIONS[section].some((o) => o.key === key)

export const sortLabel = (key: PipelineSortKey) => O[key]?.label ?? 'Recommended'

/** What a sort reads about one candidate. Times are milliseconds; null when unknown. */
export interface SortFacts {
  name: string
  fit?: number | null
  addedAt?: number | null
  stageAt?: number | null
  activityAt?: number | null
  offeredAt?: number | null
  hiredAt?: number | null
  rejectedAt?: number | null
  reason?: string | null
  owner?: string | null
}

export const ms = (v?: string | null): number | null => {
  if (!v) return null
  const t = new Date(v).getTime()
  return Number.isFinite(t) ? t : null
}

/** Unknowns go last whichever way the sort runs. */
const desc = (a?: number | null, b?: number | null) => (a == null ? (b == null ? 0 : 1) : b == null ? -1 : b - a)
const asc = (a?: number | null, b?: number | null) => (a == null ? (b == null ? 0 : 1) : b == null ? -1 : a - b)
const text = (a?: string | null, b?: string | null) => {
  if (!a && !b) return 0
  if (!a) return 1
  if (!b) return -1
  return a.localeCompare(b, undefined, { sensitivity: 'base' })
}

/** Compares two candidates by a sort; 0 when the sort can't tell them apart. */
export function compareFacts(key: PipelineSortKey, a: SortFacts, b: SortFacts): number {
  switch (key) {
    case 'fit_desc': return desc(a.fit, b.fit)
    case 'fit_asc': return asc(a.fit, b.fit)
    case 'added_desc': return desc(a.addedAt, b.addedAt)
    case 'added_asc': return asc(a.addedAt, b.addedAt)
    case 'stage_long': return asc(a.stageAt, b.stageAt)
    case 'stage_short': return desc(a.stageAt, b.stageAt)
    case 'activity': return desc(a.activityAt, b.activityAt)
    case 'name_asc': return text(a.name, b.name)
    case 'name_desc': return text(b.name, a.name)
    case 'offer_oldest': return asc(a.offeredAt, b.offeredAt)
    case 'offer_newest': return desc(a.offeredAt, b.offeredAt)
    case 'hired_first': return asc(a.hiredAt, b.hiredAt)
    case 'hired_latest': return desc(a.hiredAt, b.hiredAt)
    case 'date_desc': return desc(a.rejectedAt, b.rejectedAt)
    case 'date_asc': return asc(a.rejectedAt, b.rejectedAt)
    case 'reason': return text(a.reason, b.reason)
    case 'owner': return text(a.owner, b.owner)
    default: return 0
  }
}

/**
 * Sorts a list by a sort, falling back to `fallback` on a tie and then to the list's own
 * order, so nothing moves that the sort doesn't move. Recommended is the fallback itself.
 */
export function sortBy<T>(
  items: T[],
  key: PipelineSortKey,
  facts: (item: T) => SortFacts,
  fallback?: (a: T, b: T) => number,
): T[] {
  const rows = items.map((item, i) => ({ item, i, f: facts(item) }))
  rows.sort((x, y) =>
    (key === 'recommended' ? 0 : compareFacts(key, x.f, y.f)) ||
    (fallback ? fallback(x.item, y.item) : 0) ||
    x.i - y.i,
  )
  return rows.map((r) => r.item)
}

const STORE = (section: SortSection) => `gio:pipeline-sort:${section}`

/** The sort this browser last chose for a tab, if it's still one of the tab's options. */
export function recallSort(section: SortSection): PipelineSortKey | null {
  try {
    const v = window.localStorage.getItem(STORE(section))
    return validSort(section, v) ? v : null
  } catch {
    return null
  }
}

export function rememberSort(section: SortSection, key: PipelineSortKey) {
  try {
    if (key === defaultSort(section)) window.localStorage.removeItem(STORE(section))
    else window.localStorage.setItem(STORE(section), key)
  } catch {
    /* private window or blocked storage: the choice lasts for this visit */
  }
}

/**
 * Recommended, the board's own order: by what needs you first (the status priority from
 * `usePipelineCandidateStatuses`: 1 decision ready · 2 scorecards owed · 3 interview
 * scheduled · 4 needs scheduling · 5 booking link sent), then by its time, oldest first.
 * Someone without a status yet waits with the booking links, by when they entered the stage.
 */
export function recommendedOrder<T extends { id: string; entered_stage_at?: string | null; created_at?: string | null }>(
  status: Map<string, { priority: number; sortTime: number }>,
) {
  const of = (a: T) =>
    status.get(a.id) ?? { priority: 5, sortTime: ms(a.entered_stage_at || a.created_at) ?? 0 }
  return (a: T, b: T) => {
    const x = of(a)
    const y = of(b)
    return x.priority - y.priority || x.sortTime - y.sortTime
  }
}

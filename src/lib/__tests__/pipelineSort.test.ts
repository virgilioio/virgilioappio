// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import {
  SORT_OPTIONS,
  defaultSort,
  recallSort,
  recommendedOrder,
  rememberSort,
  sortBy,
  validSort,
  type SortFacts,
} from '@/lib/pipelineSort'

type Row = { id: string; entered_stage_at: string | null; created_at: string } & Partial<SortFacts>

const at = (day: number) => new Date(Date.UTC(2026, 11, day)).toISOString()
const t = (day: number) => Date.UTC(2026, 11, day)

const rows: Row[] = [
  { id: 'link', name: 'Bea', entered_stage_at: at(1), created_at: at(1), fit: 60, addedAt: t(1), stageAt: t(1) },
  { id: 'decide', name: 'ana', entered_stage_at: at(5), created_at: at(3), fit: 90, addedAt: t(3), stageAt: t(5), activityAt: t(9) },
  { id: 'score', name: 'Carl', entered_stage_at: at(4), created_at: at(4), fit: null, addedAt: t(4), stageAt: t(4), activityAt: t(7) },
  { id: 'nostatus', name: 'Dan', entered_stage_at: at(2), created_at: at(2), fit: 75, addedAt: t(2), stageAt: t(2) },
]
const status = new Map([
  ['decide', { priority: 1, sortTime: t(5) }],
  ['score', { priority: 2, sortTime: t(4) }],
  ['link', { priority: 5, sortTime: t(3) }],
])
const recommended = recommendedOrder<Row>(status)
const facts = (r: Row): SortFacts => ({ ...r, name: r.name ?? '' })
const ids = (key: Parameters<typeof sortBy>[1]) => sortBy(rows, key, facts, recommended).map((r) => r.id)

describe('pipeline sort', () => {
  afterEach(() => window.localStorage.clear())

  it('keeps the board’s order as Recommended: what needs you first, then the longest waiting', () => {
    // Dan has no status yet: he waits with the booking links, by when he entered (day 2, before Bea's link on day 3).
    expect(ids('recommended')).toEqual(['decide', 'score', 'nostatus', 'link'])
  })

  it('sorts by Gio Fit with unscored people last either way', () => {
    expect(ids('fit_desc')).toEqual(['decide', 'nostatus', 'link', 'score'])
    expect(ids('fit_asc')).toEqual(['link', 'nostatus', 'decide', 'score'])
  })

  it('sorts by date added and time in stage', () => {
    expect(ids('added_desc')).toEqual(['score', 'decide', 'nostatus', 'link'])
    expect(ids('added_asc')).toEqual(['link', 'nostatus', 'decide', 'score'])
    expect(ids('stage_long')).toEqual(['link', 'nostatus', 'score', 'decide'])
    expect(ids('stage_short')).toEqual(['decide', 'score', 'nostatus', 'link'])
  })

  it('puts the latest activity first and falls back to Recommended for people with none', () => {
    expect(ids('activity')).toEqual(['decide', 'score', 'nostatus', 'link'])
  })

  it('sorts names without minding case', () => {
    expect(ids('name_asc')).toEqual(['decide', 'link', 'score', 'nostatus'])
  })

  it('opens every tab on the order it always had', () => {
    expect(defaultSort('recruiting')).toBe('recommended')
    expect(defaultSort('application')).toBe('fit_desc')
    expect(defaultSort('offers')).toBe('offer_oldest')
    expect(defaultSort('hired')).toBe('hired_first')
    expect(defaultSort('rejected')).toBe('date_desc')
  })

  it('only accepts a tab’s own options', () => {
    expect(validSort('recruiting', 'recommended')).toBe(true)
    expect(validSort('application', 'recommended')).toBe(false)
    expect(validSort('offers', 'nonsense')).toBe(false)
    for (const list of Object.values(SORT_OPTIONS)) {
      expect(new Set(list.map((o) => o.key)).size).toBe(list.length)
    }
  })

  it('remembers a choice per tab and forgets it when the default is picked again', () => {
    rememberSort('recruiting', 'fit_desc')
    expect(recallSort('recruiting')).toBe('fit_desc')
    expect(recallSort('application')).toBeNull()
    rememberSort('recruiting', 'recommended')
    expect(recallSort('recruiting')).toBeNull()
  })

  it('keeps the incoming order on a tie with no fallback', () => {
    const same = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
    expect(sortBy(same, 'fit_desc', () => ({ name: '' })).map((r) => r.id)).toEqual(['a', 'b', 'c'])
  })
})

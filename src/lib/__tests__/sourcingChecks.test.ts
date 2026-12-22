import { describe, expect, it } from 'vitest'
import {
  approvedCriteria, cardAnswerFrom, cardCriteria, checksFrom, companyKey, criteriaRowsFrom, durationText, factsText,
  jobApprovedBefore, jsonFromText, monthsSince, overallOf, personKey, reasonOf, rowChecksFrom, rowOut, tenureFacts,
  type CriterionCheck, type Position, type SearchCriterion,
} from '../../../supabase/functions/_shared/sourcingChecks'

const today = new Date(Date.UTC(2026, 11, 22))
const pos = (title: string, company: string, start: string | null, end: string | null, current = false): Position => ({ title, company, start_date: start, end_date: end, is_current: current })

describe('monthsSince (counts both ends, as LinkedIn does)', () => {
  it('a role that started this month is 1', () => expect(monthsSince('2026-12-01', today)).toBe(1))
  it('January to December is 12', () => expect(monthsSince('2026-01-01', today)).toBe(12))
  it('a start in the future or none is null', () => {
    expect(monthsSince('2027-02-01', today)).toBeNull()
    expect(monthsSince(null, today)).toBeNull()
  })
})

describe('tenureFacts', () => {
  it('8 months at the company in one role', () => {
    const f = tenureFacts([pos('SDR', 'Keka', '2026-05-01', null, true), pos('Intern', 'Zoho', '2025-06-01', '2026-04-01')], today)
    expect(f.current_title).toBe('SDR')
    expect(f.months_in_role).toBe(8)
    expect(f.months_at_company).toBe(8)
    expect(f.dated).toBe(true)
  })

  it('a promotion inside the same company keeps the count going', () => {
    const f = tenureFacts([
      pos('Senior SDR', 'Rippling Inc.', '2026-07-01', null, true),
      pos('SDR', 'Rippling', '2025-03-01', '2026-06-01'),
      pos('BDR', 'Freshworks', '2023-01-01', '2025-02-01'),
    ], today)
    expect(f.months_in_role).toBe(6)
    expect(f.months_at_company).toBe(22)
    expect(f.company_since).toBe('2025-03')
  })

  it('a long break at the same company starts over', () => {
    const f = tenureFacts([pos('SDR', 'Acme', '2026-06-01', null, true), pos('SDR', 'Acme', '2022-01-01', '2023-01-01')], today)
    expect(f.months_at_company).toBe(7)
  })

  it('two jobs at once: the one the profile names as current comes first', () => {
    const f = tenureFacts([pos('Founder', 'Side Co', '2026-10-01', null, true), pos('SDR', 'Keka', '2024-01-01', null, true)], today, { company: 'Keka' })
    expect(f.current_company).toBe('Keka')
    expect(f.months_at_company).toBe(36)
    expect(f.other_current).toEqual([{ title: 'Founder', company: 'Side Co' }])
  })

  it('no dates: nothing is guessed', () => {
    const f = tenureFacts([pos('SDR', 'Keka', null, null, true)], today)
    expect(f.dated).toBe(false)
    expect(f.months_at_company).toBeNull()
    expect(factsText(f)).toContain('no start date')
  })

  it('no current role: the hint stays, no tenure', () => {
    const f = tenureFacts([], today, { title: 'SDR', company: 'Keka' })
    expect(f.current_title).toBe('SDR')
    expect(f.months_in_role).toBeNull()
  })

  it('the facts read as LinkedIn shows them', () => {
    const f = tenureFacts([pos('SDR', 'Keka', '2025-11-01', null, true)], today)
    expect(factsText(f)).toContain('1 yr 2 mos (14 months)')
  })
})

describe('companyKey and durationText', () => {
  it('drops legal suffixes and punctuation', () => expect(companyKey('Rippling, Inc.')).toBe(companyKey('rippling')))
  it('reads 10 mos, 1 yr, 1 yr 2 mos', () => {
    expect(durationText(10)).toBe('10 mos')
    expect(durationText(12)).toBe('1 yr')
    expect(durationText(14)).toBe('1 yr 2 mos')
    expect(durationText(1)).toBe('1 mo')
  })
})

const criteria: SearchCriterion[] = [
  { id: 'a', body: 'At least 12 months at their current company', level: 'must', scope: 'playbook' },
  { id: 'b', body: 'Currently an SDR or BDR doing outbound', level: 'must', scope: 'job' },
  { id: 'c', body: 'SaaS experience', level: 'prefer', scope: 'job' },
]
const check = (id: string, level: 'must' | 'prefer', verdict: CriterionCheck['verdict'], evidence = ''): CriterionCheck => ({ id, body: id, level, verdict, evidence })

describe('checksFrom: the answer matched back to the criteria', () => {
  it('by short id, with brackets or not; a skipped one is unknown', () => {
    const got = checksFrom({ checks: [{ id: '[c2]', verdict: 'not_met', evidence: 'Account Executive at Rippling' }, { id: 'c1', verdict: 'met', evidence: '2 yrs at Rippling' }] }, criteria)
    expect(got.map((c) => [c.id, c.verdict])).toEqual([['a', 'met'], ['b', 'not_met'], ['c', 'unknown']])
    expect(got[2].evidence).toBe('Not checked')
  })
  it('an odd verdict reads as unknown', () => {
    expect(checksFrom({ checks: [{ id: 'c1', verdict: 'maybe', evidence: '' }] }, criteria)[0].verdict).toBe('unknown')
  })
  it('rows by key', () => {
    const m = rowChecksFrom({ people: [{ key: 'key p1', checks: [{ id: 'c2', verdict: 'not_met', evidence: 'AE' }] }] }, criteria)
    expect(m.get('p1')?.[1].verdict).toBe('not_met')
  })
})

describe('overallOf, reasonOf and rowOut', () => {
  it('every must met passes; a preference never decides', () => {
    expect(overallOf([check('a', 'must', 'met'), check('b', 'must', 'met'), check('c', 'prefer', 'not_met')])).toBe('passed')
  })
  it('a must not met fails, with its evidence as the reason', () => {
    const c = [check('a', 'must', 'not_met', '8 months at Keka; needs 12'), check('b', 'must', 'met')]
    expect(overallOf(c)).toBe('failed')
    expect(reasonOf(c)).toBe('8 months at Keka; needs 12')
  })
  it('a must Gio can\'t tell is unsure', () => {
    const c = [check('a', 'must', 'unknown'), check('b', 'must', 'met')]
    expect(overallOf(c)).toBe('unsure')
    expect(reasonOf(c)).toBe("Couldn't confirm: a")
  })
  it('a search row is left out only for a must the row shows unmet', () => {
    expect(rowOut([check('a', 'must', 'unknown'), check('b', 'must', 'met')])).toBeNull()
    expect(rowOut([check('a', 'must', 'unknown'), check('b', 'must', 'not_met', 'Account Executive')])).toBe('Account Executive')
  })
})

describe('which criteria a search uses', () => {
  const rows = criteriaRowsFrom([
    { id: 'p1', scope: 'playbook', body: 'At least 12 months at their current company', level: 'must', active: true, applies: true, position: 0, origin: 'seed', can_edit: false },
    { id: 'j1', scope: 'job', body: 'Currently an SDR', level: 'must', active: true, applies: true, position: 0, origin: 'person', can_edit: true },
  ])
  it('a job with criteria someone approved needs no card', () => {
    expect(jobApprovedBefore(rows)).toBe(true)
    expect(jobApprovedBefore(rows.filter((r) => r.scope === 'playbook'))).toBe(false)
  })
  it('the conversation keeps one set per search', () => {
    const ctx = { criteria: { 'job:x': { items: [{ id: 'p1', body: 'At least 12 months', level: 'must', scope: 'playbook' }] } } }
    expect(approvedCriteria(ctx, 'job:x')?.length).toBe(1)
    expect(approvedCriteria(ctx, 'pool')).toBeNull()
  })
})

describe('the criteria card', () => {
  const rows = criteriaRowsFrom([
    { id: 'p1', scope: 'playbook', body: 'At least 12 months at their current company', level: 'must', active: true, applies: true, position: 0, origin: 'seed', can_edit: false },
  ])
  const offered = cardCriteria(rows, [{ body: 'Currently an SDR or BDR doing outbound', level: 'must' }, { body: 'at least 12 months at their current company!' }], true, true)

  it('standing criteria, then Gio\'s suggestions that aren\'t already there', () => {
    expect(offered.map((o) => o.scope)).toEqual(['playbook', 'new'])
    expect(offered[0].editable).toBe(false)
  })

  it('a standing criterion keeps its words; it can only be set aside', () => {
    const a = cardAnswerFrom({ items: [{ key: offered[0].key, body: 'Changed', level: 'prefer', on: false }, { key: offered[1].key, body: 'Currently an SDR', level: 'must', on: true }] }, offered)
    expect(a.ok).toBe(true)
    if (!a.ok) return
    expect(a.lines[0]).toMatchObject({ body: 'At least 12 months at their current company', level: 'must', on: false, removed: false })
    expect(a.lines[1].body).toBe('Currently an SDR')
  })

  it('the recruiter\'s own lines come in; lines nobody offered don\'t', () => {
    const a = cardAnswerFrom({ items: [{ key: 'own_1', body: 'Based in India', level: 'prefer', on: true }, { key: 'db_other', body: 'x y z', on: true }] }, offered)
    expect(a.ok && a.lines.map((l) => l.key)).toEqual(['own_1'])
  })

  it('an empty line that stays on is refused', () => {
    const a = cardAnswerFrom({ items: [{ key: offered[1].key, body: '', on: true }] }, offered)
    expect(a.ok).toBe(false)
  })
})

describe('personKey and jsonFromText', () => {
  it('keys by LinkedIn address, else the Gio record', () => {
    expect(personKey('https://www.linkedin.com/in/priya/', null)).toBe('li:https://www.linkedin.com/in/priya')
    expect(personKey(null, 'c1')).toBe('cand:c1')
  })
  it('reads JSON with words around it', () => {
    expect(jsonFromText('Here:\n{"checks":[]}\n')).toEqual({ checks: [] })
    expect(jsonFromText('nothing')).toBeNull()
  })
})

describe('saves that didn\'t make it (helperAgent)', async () => {
  const { saveOutcomesFrom, saveSummary, saveResultFor, closePendingBlocks, pendingView } = await import('../../../supabase/functions/_shared/helperAgent')
  const note = JSON.stringify({ outcomes: [
    { key: 'p1', name: 'Ana', status: 'saved', resume: 'stored', browsed: true, error: null },
    { key: 'p2', name: 'Raj', status: 'held', resume: null, browsed: true, error: null, check: { id: 'k2', verdict: 'failed', reason: '8 months at Keka; needs 12' } },
    { key: 'p3', name: 'Mei', status: 'held', resume: null, browsed: true, error: null, check: { id: 'k3', verdict: 'unsure', reason: "Couldn't confirm: tenure" } },
  ] })
  const outcomes = saveOutcomesFrom(note)

  it('reads held outcomes with their check', () => {
    expect(outcomes.map((o) => o.status)).toEqual(['saved', 'held', 'held'])
    expect(outcomes[1].check).toEqual({ id: 'k2', verdict: 'failed', reason: '8 months at Keka; needs 12' })
  })
  it('says how many didn\'t make it', () => {
    expect(saveSummary(outcomes, 'SDR')).toBe('Saved 1 to SDR \u00b7 2 didn\u2019t make it')
  })
  it('tells Gio who and why, and never to save them itself', () => {
    const r = saveResultFor(outcomes, [], 0, 'SDR') as { didnt_make_it: Array<{ name: string; why: string }>; didnt_make_it_rule: string }
    expect(r.didnt_make_it.map((x) => x.name)).toEqual(['Raj', 'Mei'])
    expect(r.didnt_make_it[0].why).toBe('8 months at Keka; needs 12')
    expect(r.didnt_make_it_rule).toContain('Never save them yourself')
  })
  it('a criteria card closes without approval when the recruiter writes', () => {
    const pending = { kind: 'criteria' as const, id: 't9', job_id: 'j', job_title: 'SDR', items: [], can_add: true, held: [] }
    const blocks = closePendingBlocks(pending, 'use 6 months instead')
    expect(JSON.parse(blocks[0].content as string).answer).toBe('not_approved')
    expect(pendingView(pending)).toEqual({ kind: 'criteria', id: 't9', job_id: 'j', job_title: 'SDR', items: [], can_add: true })
  })
})

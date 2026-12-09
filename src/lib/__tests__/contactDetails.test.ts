import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabaseClient', () => ({ supabase: {} }))

import {
  bulkLookupToast, foundList, lookupErrorText, lookupState, mergeLookups, renewDay, singleLookupToast,
} from '@/lib/contactDetails'

describe('lookupState', () => {
  it('offers details for a LinkedIn link not looked up yet', () => {
    expect(lookupState({ linkedin_url: 'https://linkedin.com/in/x' })).toBe('details')
  })
  it('offers nothing without a link', () => {
    expect(lookupState({ linkedin_url: '  ' })).toBeNull()
    expect(lookupState(null)).toBeNull()
  })
  it('offers the phone once looked up and still without one', () => {
    expect(lookupState({ linkedin_url: 'x', apollo_collected_at: '2026-12-01' })).toBe('phone')
    expect(lookupState({ apollo_id: 'a1', apollo_collected_at: '2026-12-01' })).toBe('phone')
  })
  it('offers nothing once there is a phone', () => {
    expect(lookupState({ linkedin_url: 'x', apollo_collected_at: '2026-12-01', phone: '+5215555555555' })).toBeNull()
  })
})

describe('words', () => {
  it('lists what came back', () => {
    expect(foundList({ email: true, title: true, work_history: true })).toBe('an email, a title and work history')
    expect(foundList({ email: true })).toBe('an email')
    expect(foundList({})).toBeNull()
  })
  it('names the day credits come back, never the provider', () => {
    expect(renewDay('2026-12-19T00:00:00Z')).toBe('Dec 19')
    expect(lookupErrorText({ error_code: 'CREDITS_EXHAUSTED', cycle_end: '2026-12-19T00:00:00Z' })).toBe('No credits left until Dec 19')
    expect(lookupErrorText({ error_code: 'FAILED', error: 'Apollo API error: 500' })).toBe('Couldn’t find contact details')
  })
})

describe('singleLookupToast', () => {
  it('says what was found', () => {
    const t = singleLookupToast({ results: [{ candidate_id: 'c', success: true, found: { email: true, work_history: true } }], rescored: 1 }, 'Ana')
    expect(t.title).toBe('Found an email and work history')
    expect(t.description).toBe('Gio Fit is re-scoring with it.')
  })
  it('says nobody was found, and that it cost nothing', () => {
    const t = singleLookupToast({ results: [{ candidate_id: 'c', success: false, error: 'no_match' }], credits_used: 0 }, 'Ana')
    expect(t.title).toBe('No contact details found for Ana')
    expect(t.description).toBe('No credit used.')
  })
  it('waits for a phone that comes later', () => {
    const t = singleLookupToast({ results: [{ candidate_id: 'c', success: true, found: {}, phone_requested: true }] }, 'Ana', true)
    expect(t.title).toBe('Looking for Ana’s phone')
  })
  it('turns refusals into words', () => {
    expect(singleLookupToast({ error_code: 'NOT_ALLOWED' }, 'Ana').tone).toBe('error')
  })
})

describe('bulk', () => {
  it('sums turns and summarises', () => {
    const total = mergeLookups(
      { enriched_count: 90, no_match: 10, credits_used: 90, rescored: 4 },
      { enriched_count: 8, no_match: 2, credits_used: 8, not_allowed: 1 },
    )
    expect(total.enriched_count).toBe(98)
    const t = bulkLookupToast(total, 111)
    expect(t.title).toBe('Found contact details for 98 of 111 candidates')
    expect(t.description).toBe('12 people not found · 1 candidate on jobs you don’t recruit for · 98 credits used')
  })
  it('stops on credits with what it did', () => {
    const t = bulkLookupToast({ enriched_count: 3, credits_used: 3, error_code: 'CREDITS_EXHAUSTED', cycle_end: '2026-12-19T00:00:00Z' }, 10)
    expect(t.description).toContain('No credits left until Dec 19')
    expect(bulkLookupToast({ error_code: 'CREDITS_EXHAUSTED' }, 10).tone).toBe('error')
  })
})

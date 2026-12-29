// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'

const invoked: unknown[] = []
vi.mock('@/lib/supabaseClient', () => ({
  supabase: {
    from: () => {
      let cols = ''
      const q = {
        select: (c: string) => ((cols = c), q),
        eq: () => q,
        maybeSingle: async () => {
          const org = { id: 'client-1', name: 'Northwind', org_kind: 'client', is_internal: false }
          return { data: cols.startsWith('client:') ? { client: org } : { organization_id: org.id, organizations: org }, error: null }
        },
      }
      return q
    },
    functions: {
      invoke: async (name: string, o: { body: unknown }) => {
        invoked.push([name, o.body])
        return { data: { contacts: [], sales: [], sales_reached: true }, error: null }
      },
    },
  },
}))

import { useJobClient as useProfileJobClient } from '@/hooks/useJobClient'
import { useClientPeople, useJobClient } from '@/lib/clientContacts'

/* The in-job profile keeps the job's client in the cache in one shape; the Schedule
 * Interview sheet opens on top of it and needs another (2026-12-29: "At undefined"). */
describe('the scheduling sheet opened from a profile', () => {
  it('has the client by name and asks for its people', async () => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    const seen: { profile?: string | null; sheet?: string } = {}
    const Sheet = () => {
      const { data } = useJobClient('job-1')
      useClientPeople(data?.id)
      seen.sheet = data?.name
      return null
    }
    const Profile = () => {
      const { clientName } = useProfileJobClient('job-1')
      seen.profile = clientName
      return clientName ? createElement(Sheet) : null
    }
    const root = createRoot(document.createElement('div'))
    await act(async () => {
      root.render(createElement(QueryClientProvider, { client: new QueryClient() }, createElement(Profile)))
    })
    await vi.waitFor(async () => {
      await act(async () => {})
      expect(invoked).toEqual([['client-contacts', { organization_id: 'client-1' }]])
    })
    expect(seen).toEqual({ profile: 'Northwind', sheet: 'Northwind' })
    act(() => root.unmount())
  })
})

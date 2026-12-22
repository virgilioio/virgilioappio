import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/integrations/supabase/client'
import {
  SORT_OPTIONS,
  defaultSort,
  isSortSection,
  ms,
  recallSort,
  rememberSort,
  validSort,
  type PipelineSortKey,
  type SortSection,
} from '@/lib/pipelineSort'

/**
 * The job pipeline's Sort for the tab on screen. A tab opens on what this browser last
 * chose for it (any job), else its default; a link's `?sort=` wins for that visit without
 * changing what's remembered. While the tab shows, the address carries its sort (none for
 * the default), so a shared link opens in the same order.
 */
export function usePipelineSort(section: string, active: boolean) {
  const [params, setParams] = useSearchParams()
  const sec: SortSection | null = isSortSection(section) ? section : null
  const fromLink = useRef<string | null>(params.get('sort'))
  const [chosen, setChosen] = useState<Partial<Record<SortSection, PipelineSortKey>>>({})

  const linked = sec && !chosen[sec] && validSort(sec, fromLink.current) ? (fromLink.current as PipelineSortKey) : null
  const key: PipelineSortKey | null = sec ? chosen[sec] ?? linked ?? recallSort(sec) ?? defaultSort(sec) : null

  // A link's sort is used once, by the first tab it fits.
  useEffect(() => {
    if (sec && linked) {
      fromLink.current = null
      setChosen((c) => ({ ...c, [sec]: linked }))
    }
  }, [sec, linked])

  const setKey = useCallback(
    (k: PipelineSortKey) => {
      if (!sec) return
      rememberSort(sec, k)
      setChosen((c) => ({ ...c, [sec]: k }))
    },
    [sec],
  )

  const want = active && sec && key && key !== defaultSort(sec) ? key : null
  const inUrl = params.get('sort')
  useEffect(() => {
    if (inUrl === want || (fromLink.current && !want)) return
    const next = new URLSearchParams(params)
    if (want) next.set('sort', want)
    else next.delete('sort')
    setParams(next, { replace: true })
  }, [want, inUrl, params, setParams])

  return { sortKey: key, setSortKey: setKey, options: sec ? SORT_OPTIONS[sec] : [] }
}

/**
 * When each candidate's newest entry in this job's Activity feed happened (by candidate id,
 * in ms), from `pipeline_last_activity`; asked for only while a tab sorts by it.
 */
export function usePipelineLastActivity(jobId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['pipeline-last-activity', jobId],
    enabled: !!jobId && enabled,
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('pipeline_last_activity', { p_job_id: jobId! })
      if (error) throw error
      const out: Record<string, number> = {}
      for (const r of data || []) {
        const t = ms(r.last_activity_at)
        if (t != null) out[r.candidate_id] = t
      }
      return out
    },
  })
}

import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabaseClient'
import { fetchAllIn } from '@/lib/fetchAllRows'
import type { DateRange } from '@/hooks/useAnalyticsMetrics'

export interface StageTimeData {
  stageName: string
  avgDays: number
  candidateCount: number
}

export interface StuckCandidate {
  associationId: string
  candidateId: string
  candidateName: string
  jobTitle: string
  jobId: string
  stageName: string
  daysInStage: number
}

export interface StagePerformanceData {
  avgTimePerStage: StageTimeData[]
  stuckCandidates: StuckCandidate[]
  stageEntryVolume: { stageName: string; count: number }[]
  isLoading: boolean
  error: Error | null
}

const STUCK_THRESHOLD_DAYS = 14

export function useStagePerformanceMetrics(
  finalJobIds: string[],
  dateRange: DateRange,
  enabled: boolean
): StagePerformanceData {
  const { data, isLoading, error } = useQuery({
    queryKey: ['analytics-stage-performance', finalJobIds.join(','), dateRange.startDate.toISOString(), dateRange.endDate.toISOString()],
    queryFn: async () => {
      if (finalJobIds.length === 0) return { avgTimePerStage: [], stuckCandidates: [], stageEntryVolume: [] }

      // Get associations for these jobs
      const aErr = null as any
      const associations: any[] = await fetchAllIn(finalJobIds, 'job_id', (c: string[]) => supabase
        .from('job_candidate_associations')
        .select('id, status, entered_stage_at, current_stage_id, candidate_id, job_id')
        .in('job_id', c))
      if (aErr) throw aErr

      const assocIds = (associations || []).map(a => a.id)
      if (assocIds.length === 0) return { avgTimePerStage: [], stuckCandidates: [], stageEntryVolume: [] }

      // Get stage history
      const hErr = null as any
      const history: any[] = await fetchAllIn(assocIds, 'association_id', (c: string[]) => supabase
        .from('job_candidate_stage_history')
        .select('id, association_id, from_stage_id, to_stage_id, moved_at')
        .in('association_id', c)
        .order('moved_at', { ascending: true }))
      if (hErr) throw hErr

      // Get hiring stages for these jobs
      const sErr = null as any
      const jhStages: any[] = await fetchAllIn(finalJobIds, 'job_id', (c: string[]) => supabase
        .from('job_hiring_stages')
        .select('id, job_id, position, custom_stage_name, job_stages(stage_name)')
        .in('job_id', c)
        .is('removed_at', null)
        .order('position', { ascending: true }))
      if (sErr) throw sErr

      // Build stage ID → name map
      const stageIdToInfo: Record<string, { name: string; position: number }> = {}
      ;(jhStages || []).forEach(s => {
        const si = s as any
        const name = si.custom_stage_name || si.job_stages?.stage_name || 'Unknown'
        stageIdToInfo[s.id] = { name, position: s.position }
      })

      // === Avg Time per Stage ===
      // INTERPRETATION: include only stage transitions whose ENTRY (moved_at) fell within
      // the date range. This makes the metric event-based and bounded — without it, the
      // average would be computed across the full lifetime of stage history and would
      // never reflect the selected window.
      const startMs = dateRange.startDate.getTime()
      const endMs = dateRange.endDate.getTime()
      const historyByAssoc: Record<string, typeof history> = {}
      ;(history || []).forEach(h => {
        if (!historyByAssoc[h.association_id]) historyByAssoc[h.association_id] = []
        historyByAssoc[h.association_id]!.push(h)
      })

      const timePerStage: Record<string, number[]> = {}
      Object.values(historyByAssoc).forEach(hist => {
        const sorted = [...(hist || [])].sort((a, b) => new Date(a.moved_at).getTime() - new Date(b.moved_at).getTime())
        for (let i = 0; i < sorted.length; i++) {
          const cur = sorted[i]
          if (!cur.to_stage_id || !stageIdToInfo[cur.to_stage_id]) continue
          const stageName = stageIdToInfo[cur.to_stage_id].name
          const enteredAt = new Date(cur.moved_at)
          const enteredMs = enteredAt.getTime()
          // Date-scope: skip transitions that entered the stage outside the range
          if (enteredMs < startMs || enteredMs > endMs) continue
          const nextMove = sorted[i + 1]
          if (nextMove) {
            const daysIn = (new Date(nextMove.moved_at).getTime() - enteredMs) / (1000 * 60 * 60 * 24)
            if (!timePerStage[stageName]) timePerStage[stageName] = []
            timePerStage[stageName].push(daysIn)
          }
        }
      })

      const avgTimePerStage: StageTimeData[] = Object.entries(timePerStage)
        .map(([stageName, times]) => ({
          stageName,
          avgDays: Math.round((times.reduce((a, b) => a + b, 0) / times.length) * 10) / 10,
          candidateCount: times.length,
        }))
        .filter(s => s.avgDays > 0)
        .sort((a, b) => {
          const aPos = Object.values(stageIdToInfo).find(s => s.name === a.stageName)?.position ?? 999
          const bPos = Object.values(stageIdToInfo).find(s => s.name === b.stageName)?.position ?? 999
          return aPos - bPos
        })

      // === Stuck Candidates (activity-aware) ===
      const now = new Date()
      const stuckThreshold = now.getTime() - STUCK_THRESHOLD_DAYS * 24 * 60 * 60 * 1000
      const potentiallyStuck = (associations || []).filter(a => {
        if (a.status !== 'active') return false
        if (!a.entered_stage_at) return false
        return new Date(a.entered_stage_at).getTime() < stuckThreshold
      })

      let stuckCandidates: StuckCandidate[] = []
      if (potentiallyStuck.length > 0) {
        const candidateIds = [...new Set(potentiallyStuck.map(a => a.candidate_id))]
        const jobIdsForStuck = [...new Set(potentiallyStuck.map(a => a.job_id))]
        const stuckAssocIds = potentiallyStuck.map(a => a.id)

        // Fetch activity signals + candidate/job names in parallel
        const [candidatesRes, jobsRes, scorecardsRes, emailsRes, bookingsRes] = await Promise.all([
          supabase.from('candidates').select('id, candidate_name').in('id', candidateIds),
          supabase.from('jobs').select('id, title').in('id', jobIdsForStuck),
          supabase.from('job_stage_scorecards').select('association_id, created_at').in('association_id', stuckAssocIds).order('created_at', { ascending: false }),
          supabase.from('email_logs').select('candidate_id, job_id, sent_at, received_at').in('candidate_id', candidateIds).in('job_id', jobIdsForStuck).order('created_at', { ascending: false }),
          supabase.from('scheduled_bookings').select('candidate_id, job_id, created_at').in('candidate_id', candidateIds).in('job_id', jobIdsForStuck).order('created_at', { ascending: false }),
        ])

        const candMap = new Map((candidatesRes.data || []).map(c => [c.id, c.candidate_name]))
        const jobMap = new Map((jobsRes.data || []).map(j => [j.id, j.title]))

        // Latest scorecard per association
        const latestScorecard = new Map<string, string>()
        for (const sc of scorecardsRes.data || []) {
          if (!latestScorecard.has(sc.association_id)) latestScorecard.set(sc.association_id, sc.created_at)
        }
        // Latest email per candidate+job
        const latestEmail = new Map<string, string>()
        for (const e of emailsRes.data || []) {
          if (!e.candidate_id || !e.job_id) continue
          const key = `${e.candidate_id}-${e.job_id}`
          if (!latestEmail.has(key)) {
            const d = [e.sent_at, e.received_at].filter(Boolean).sort().pop()
            if (d) latestEmail.set(key, d)
          }
        }
        // Latest booking per candidate+job
        const latestBooking = new Map<string, string>()
        for (const b of bookingsRes.data || []) {
          if (!b.candidate_id || !b.job_id) continue
          const key = `${b.candidate_id}-${b.job_id}`
          if (!latestBooking.has(key)) latestBooking.set(key, b.created_at)
        }

        stuckCandidates = potentiallyStuck
          .map(a => {
            const key = `${a.candidate_id}-${a.job_id}`
            const activityDates = [
              a.entered_stage_at,
              latestScorecard.get(a.id),
              latestEmail.get(key),
              latestBooking.get(key),
            ].filter(Boolean).map(d => new Date(d!).getTime())
            const lastActivity = Math.max(...activityDates)

            // If recent activity exists within threshold, not stuck
            if (lastActivity > stuckThreshold) return null

            const daysIn = Math.round((now.getTime() - lastActivity) / (1000 * 60 * 60 * 24))
            const stageName = a.current_stage_id && stageIdToInfo[a.current_stage_id]
              ? stageIdToInfo[a.current_stage_id].name
              : 'Unknown'
            return {
              associationId: a.id,
              candidateId: a.candidate_id,
              candidateName: candMap.get(a.candidate_id) || 'Unknown',
              jobTitle: jobMap.get(a.job_id) || 'Unknown',
              jobId: a.job_id,
              stageName,
              daysInStage: daysIn,
            }
          })
          .filter((c): c is StuckCandidate => c !== null)
          .sort((a, b) => b.daysInStage - a.daysInStage)
          .slice(0, 20)
      }

      // === Stage Entry Volume (in date range) ===
      const startISO = dateRange.startDate.toISOString()
      const endISO = dateRange.endDate.toISOString()
      const entriesInRange = (history || []).filter(h => {
        if (!h.to_stage_id) return false
        const movedAt = h.moved_at
        return movedAt >= startISO && movedAt <= endISO
      })
      const entryCountMap: Record<string, number> = {}
      entriesInRange.forEach(h => {
        const name = stageIdToInfo[h.to_stage_id!]?.name || 'Unknown'
        entryCountMap[name] = (entryCountMap[name] || 0) + 1
      })
      const stageEntryVolume = Object.entries(entryCountMap)
        .map(([stageName, count]) => ({ stageName, count }))
        .sort((a, b) => b.count - a.count)

      return { avgTimePerStage, stuckCandidates, stageEntryVolume }
    },
    enabled: enabled && finalJobIds.length > 0,
    staleTime: 1000 * 60 * 5,
  })

  return {
    avgTimePerStage: data?.avgTimePerStage ?? [],
    stuckCandidates: data?.stuckCandidates ?? [],
    stageEntryVolume: data?.stageEntryVolume ?? [],
    isLoading,
    error: error as Error | null,
  }
}

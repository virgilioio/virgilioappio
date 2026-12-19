import { useMemo } from 'react'
import type { IndependentCandidate } from './useIndependentCandidates'
import type { AssociationDetail } from './useCandidateJobAssociations'
import { sourceLabel } from '@/lib/candidateLabels'

export interface FilterOption {
  value: string
  label: string
  count: number
}

function deriveOptions(
  candidates: IndependentCandidate[],
  keyFn: (c: IndependentCandidate) => string | null | undefined,
  labelFn: (value: string) => string = (value) => value,
): FilterOption[] {
  const map = new Map<string, number>()
  for (const c of candidates) {
    const val = keyFn(c)?.trim()
    if (val) map.set(val, (map.get(val) || 0) + 1)
  }
  return Array.from(map.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([value, count]) => ({ value, label: labelFn(value), count }))
}

function deriveSkillOptions(candidates: IndependentCandidate[]): FilterOption[] {
  const map = new Map<string, number>()
  for (const c of candidates) {
    const skills = c.standardized_skills?.length ? c.standardized_skills : c.skills
    if (skills) {
      for (const s of skills) {
        const normalized = s.trim()
        if (normalized) map.set(normalized, (map.get(normalized) || 0) + 1)
      }
    }
  }
  return Array.from(map.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([value, count]) => ({ value, label: value, count }))
}

function capitalizeStatus(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()
}

export function useCandidateFilterOptions(candidates: IndependentCandidate[], associations?: AssociationDetail[]) {
  return useMemo(() => {
    if (!candidates || candidates.length === 0) {
      return {
        statusOptions: [],
        sourceOptions: [],
        countryOptions: [],
        stateOptions: [],
        cityOptions: [],
        companyOptions: [],
        seniorityOptions: [],
        functionalAreaOptions: [],
        specializationOptions: [],
        skillOptions: [],
        enrichmentStatusOptions: [],
        pipelineStatusOptions: [],
        jobOptions: [],
        stageOptions: [],
        rejectedAtStageOptions: [],
        experienceRange: null as { min: number; max: number } | null,
        salaryRange: null as { min: number; max: number } | null,
      }
    }

    const expValues = candidates.map(c => c.years_experience).filter((v): v is number => v != null)
    const salValues = candidates
      .filter(c => c.salary_amount != null && c.salary_amount > 0)
      .map(c => {
        const amount = c.salary_amount!
        switch (c.salary_period?.toLowerCase()) {
          case 'hourly': return amount * 2080
          case 'monthly': return amount * 12
          case 'weekly': return amount * 52
          case 'daily': return amount * 260
          default: return amount
        }
      })

    // Derive pipeline status options from associations
    const pipelineStatusMap = new Map<string, { label: string; count: number }>()
    const jobMap = new Map<string, { label: string; count: Set<string> }>()
    const stageMap = new Map<string, { label: string; count: Set<string> }>()
    const rejectedAtStageMap = new Map<string, { label: string; count: Set<string> }>()

    if (associations) {
      for (const a of associations) {
        const s = a.pipelineStatus?.trim()
        if (s) {
          const existing = pipelineStatusMap.get(s)
          if (existing) existing.count++
          else pipelineStatusMap.set(s, { label: capitalizeStatus(s), count: 1 })
        }

        // Job options
        if (a.jobId && a.jobTitle) {
          const existing = jobMap.get(a.jobId)
          if (existing) existing.count.add(a.candidateId)
          else jobMap.set(a.jobId, { label: a.jobTitle, count: new Set([a.candidateId]) })
        }

        // Stage options
        const stageName = a.stageName?.trim()
        if (stageName) {
          const existing = stageMap.get(stageName)
          if (existing) existing.count.add(a.candidateId)
          else stageMap.set(stageName, { label: stageName, count: new Set([a.candidateId]) })
        }

        // Rejected at stage options
        if (s?.toLowerCase() === 'rejected' && stageName) {
          const existing = rejectedAtStageMap.get(stageName)
          if (existing) existing.count.add(a.candidateId)
          else rejectedAtStageMap.set(stageName, { label: stageName, count: new Set([a.candidateId]) })
        }
      }
    }
    const pipelineStatusOptions = Array.from(pipelineStatusMap.entries())
      .sort((a, b) => b[1].count - a[1].count)
      .map(([value, { label, count }]) => ({ value, label, count }))

    const jobOptions = Array.from(jobMap.entries())
      .sort((a, b) => b[1].count.size - a[1].count.size)
      .map(([value, { label, count }]) => ({ value, label, count: count.size }))

    const stageOptions = Array.from(stageMap.entries())
      .sort((a, b) => b[1].count.size - a[1].count.size)
      .map(([value, { label, count }]) => ({ value, label, count: count.size }))

    const rejectedAtStageOptions = Array.from(rejectedAtStageMap.entries())
      .sort((a, b) => b[1].count.size - a[1].count.size)
      .map(([value, { label, count }]) => ({ value, label, count: count.size }))

    return {
      statusOptions: deriveOptions(candidates, c => c.status),
      sourceOptions: deriveOptions(candidates, c => c.source, (v) => sourceLabel(v) ?? v),
      countryOptions: deriveOptions(candidates, c => c.location_country),
      stateOptions: deriveOptions(candidates, c => c.location_state),
      cityOptions: deriveOptions(candidates, c => c.location_city),
      companyOptions: deriveOptions(candidates, c => c.company_current),
      seniorityOptions: deriveOptions(candidates, c => c.seniority_level),
      functionalAreaOptions: deriveOptions(candidates, c => c.functional_area),
      specializationOptions: deriveOptions(candidates, c => c.specialization),
      skillOptions: deriveSkillOptions(candidates),
      enrichmentStatusOptions: deriveOptions(candidates, c => c.enrichment_status),
      pipelineStatusOptions,
      jobOptions,
      stageOptions,
      rejectedAtStageOptions,
      experienceRange: expValues.length > 0
        ? { min: Math.min(...expValues), max: Math.max(...expValues) }
        : null,
      salaryRange: salValues.length > 0
        ? { min: Math.round(Math.min(...salValues)), max: Math.round(Math.max(...salValues)) }
        : null,
    }
  }, [candidates, associations])
}

/**
 * Home tasks, the team's side (2026-12-17): a stage's home-task settings and
 * brief files, a candidate's home task in a stage, and what the team can do
 * with it. The database decides who may act (home_task_* functions, GHT01–GHT05);
 * these hooks only call them and keep the caches in step.
 */
import { useCallback } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { SupabaseClient } from '@supabase/supabase-js'

import { supabase } from '@/lib/supabaseClient'
import { extOf, homeTaskFileProblem } from '@/lib/homeTask'

// The home-task tables and functions aren't in the generated types yet.
const db = supabase as unknown as SupabaseClient

export type AssessmentMode = 'home_task' | 'live'
export type HomeTaskSubmit = 'files' | 'links' | 'both'

export interface HomeTaskSettings {
  stageType: string
  mode: AssessmentMode
  brief: string
  submit: HomeTaskSubmit
  dueDays: number | null
}

export const homeTaskSettingsKey = (jhsId: string | null | undefined) => ['home-task-settings', jhsId ?? null] as const

/** Whether a plan stage is done as a home task (an Assessment stage not set to live). */
export function isHomeTaskStage(stageType: string | null | undefined, mode: string | null | undefined): boolean {
  return stageType === 'assessment' && (mode ?? 'home_task') === 'home_task'
}

export function useHomeTaskSettings(jhsId: string | null | undefined) {
  const qc = useQueryClient()
  const key = homeTaskSettingsKey(jhsId)
  const query = useQuery({
    queryKey: key,
    enabled: !!jhsId,
    queryFn: async (): Promise<HomeTaskSettings> => {
      const { data, error } = await db
        .from('job_hiring_stages')
        .select('assessment_mode, home_task_brief, home_task_submit, home_task_due_days, job_stages!inner(stage_type)')
        .eq('id', jhsId)
        .single()
      if (error) throw error
      const row = data as unknown as {
        assessment_mode: AssessmentMode | null
        home_task_brief: string | null
        home_task_submit: HomeTaskSubmit | null
        home_task_due_days: number | null
        job_stages: { stage_type: string }
      }
      return {
        stageType: row.job_stages.stage_type,
        mode: row.assessment_mode ?? 'home_task',
        brief: row.home_task_brief ?? '',
        submit: row.home_task_submit ?? 'both',
        dueDays: row.home_task_due_days,
      }
    },
  })

  const save = useMutation({
    mutationFn: async (patch: Partial<Omit<HomeTaskSettings, 'stageType'>>) => {
      const update: Record<string, unknown> = {}
      if (patch.mode !== undefined) update.assessment_mode = patch.mode
      if (patch.brief !== undefined) update.home_task_brief = patch.brief.trim() ? patch.brief : null
      if (patch.submit !== undefined) update.home_task_submit = patch.submit
      if (patch.dueDays !== undefined) update.home_task_due_days = patch.dueDays
      const { error } = await db.from('job_hiring_stages').update(update).eq('id', jhsId)
      if (error) throw error
    },
    onMutate: async (patch) => {
      await qc.cancelQueries({ queryKey: key })
      const prev = qc.getQueryData<HomeTaskSettings>(key)
      if (prev) qc.setQueryData<HomeTaskSettings>(key, { ...prev, ...patch })
      return { prev }
    },
    onError: (_e, _p, ctx) => {
      if (ctx?.prev) qc.setQueryData(key, ctx.prev)
    },
    onSettled: (_d, _e, patch) => {
      if (patch.mode !== undefined) {
        // Switching to a home task makes tasks for whoever is in the stage.
        qc.invalidateQueries({ queryKey: ['home-task'] })
        qc.invalidateQueries({ queryKey: ['job-hiring-plan'] })
      }
    },
  })

  return { ...query, save }
}

// ---------- Brief files ----------

export interface BriefFile {
  id: string
  file_name: string
  storage_path: string
  mime_type: string | null
  size_bytes: number | null
  created_at: string
}

export const briefFilesKey = (jhsId: string | null | undefined) => ['home-task-brief-files', jhsId ?? null] as const

export function useBriefFiles(jhsId: string | null | undefined, jobId: string | null | undefined) {
  const qc = useQueryClient()
  const key = briefFilesKey(jhsId)
  const query = useQuery({
    queryKey: key,
    enabled: !!jhsId,
    queryFn: async (): Promise<BriefFile[]> => {
      const { data, error } = await db
        .from('job_stage_task_files')
        .select('id, file_name, storage_path, mime_type, size_bytes, created_at')
        .eq('jhs_id', jhsId)
        .is('removed_at', null)
        .order('created_at', { ascending: true })
      if (error) throw error
      return (data ?? []) as BriefFile[]
    },
  })

  const upload = useCallback(
    async (file: File) => {
      if (!jhsId || !jobId) throw new Error('This stage isn’t saved yet')
      const problem = homeTaskFileProblem(file.name, file.size)
      if (problem) throw new Error(problem)
      const { data: auth } = await supabase.auth.getUser()
      const path = `${jobId}/home-task/${jhsId}/${crypto.randomUUID()}.${extOf(file.name)}`
      const type = file.type || 'application/octet-stream'
      const { error: upErr } = await supabase.storage.from('job-files').upload(path, file, { contentType: type })
      if (upErr) throw upErr
      const { data, error } = await db
        .from('job_stage_task_files')
        .insert({
          jhs_id: jhsId,
          job_id: jobId,
          file_name: file.name.slice(0, 255),
          storage_path: path,
          mime_type: type,
          size_bytes: file.size,
          uploaded_by: auth.user?.id,
        })
        .select('id, file_name, storage_path, mime_type, size_bytes, created_at')
        .single()
      if (error) throw error
      qc.setQueryData<BriefFile[]>(key, (prev) => [...(prev ?? []), data as BriefFile])
      return data as BriefFile
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [jhsId, jobId, qc],
  )

  /** Takes a file off the brief (kept; `false` puts it back). */
  const setRemoved = useCallback(
    async (file: BriefFile, removed: boolean) => {
      const { data: auth } = await supabase.auth.getUser()
      qc.setQueryData<BriefFile[]>(key, (prev) =>
        removed ? (prev ?? []).filter((f) => f.id !== file.id) : [...(prev ?? []), file].sort((a, b) => a.created_at.localeCompare(b.created_at)),
      )
      const { error } = await db
        .from('job_stage_task_files')
        .update(removed ? { removed_at: new Date().toISOString(), removed_by: auth.user?.id } : { removed_at: null, removed_by: null })
        .eq('id', file.id)
      if (error) {
        qc.invalidateQueries({ queryKey: key })
        throw error
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [qc, jhsId],
  )

  const openLink = useCallback(async (file: BriefFile) => {
    const { data, error } = await supabase.storage.from('job-files').createSignedUrl(file.storage_path, 300)
    if (error || !data) throw error ?? new Error('No link')
    return data.signedUrl
  }, [])

  return { ...query, files: query.data ?? [], upload, setRemoved, openLink }
}

// ---------- A candidate's home task ----------

export interface HomeTaskItem {
  id: string
  kind: 'file' | 'link'
  url: string | null
  label: string | null
  added_by: string | null
  created_at: string
  attachment: {
    id: string
    file_name: string
    file_url: string
    file_type: string | null
    file_size_bytes: number | null
    created_at: string
  } | null
}

export interface HomeTask {
  id: string
  code: string
  job_id: string
  candidate_id: string
  association_id: string
  jhs_id: string
  sent_at: string | null
  due_at: string | null
  opened_at: string | null
  submitted_at: string | null
  updated_submission_at: string | null
  submitted_late: boolean
  submitted_by_team: string | null
  note: string | null
  shown_to_client: boolean
  closed_at: string | null
  closed_reason: string | null
  reopened_at: string | null
  items: HomeTaskItem[]
}

export type HomeTaskStatus = 'not_sent' | 'sent' | 'opened' | 'submitted' | 'late' | 'overdue' | 'closed'

/** Where a home task stands, as the stage card shows it. */
export function homeTaskStatus(t: Pick<HomeTask, 'sent_at' | 'opened_at' | 'submitted_at' | 'submitted_late' | 'due_at' | 'closed_at'>, now = Date.now()): HomeTaskStatus {
  if (t.submitted_at) return t.submitted_late ? 'late' : 'submitted'
  if (t.closed_at) return 'closed'
  if (t.due_at && new Date(t.due_at).getTime() < now && (t.sent_at || t.opened_at)) return 'overdue'
  if (t.opened_at) return 'opened'
  if (t.sent_at) return 'sent'
  return 'not_sent'
}

export const homeTaskKey = (associationId: string | null | undefined, jhsId: string | null | undefined) =>
  ['home-task', associationId ?? null, jhsId ?? null] as const

export function homeTaskLink(code: string): string {
  return `${window.location.origin}/task/${code}`
}

const TASK_SELECT =
  'id, code, job_id, candidate_id, association_id, jhs_id, sent_at, due_at, opened_at, submitted_at, updated_submission_at, submitted_late, submitted_by_team, note, shown_to_client, closed_at, closed_reason, reopened_at, items:home_task_items(id, kind, url, label, added_by, created_at, removed_at, attachment:candidate_attachments(id, file_name, file_url, file_type, file_size_bytes, created_at))'

function shape(row: Record<string, unknown> | null): HomeTask | null {
  if (!row) return null
  const items = ((row.items as Array<HomeTaskItem & { removed_at: string | null }>) ?? [])
    .filter((i) => !i.removed_at)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
  return { ...(row as unknown as HomeTask), items }
}

/** The candidate's home task in this stage; made by the database if it's missing. */
export function useHomeTask(associationId: string | null | undefined, jhsId: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: homeTaskKey(associationId, jhsId),
    enabled: enabled && !!associationId && !!jhsId,
    queryFn: async (): Promise<HomeTask | null> => {
      const { data, error } = await db
        .from('home_tasks')
        .select(TASK_SELECT)
        .eq('association_id', associationId)
        .eq('jhs_id', jhsId)
        .maybeSingle()
      if (error) throw error
      if (data) return shape(data)
      const made = await db.rpc('home_task_ensure', { _association: associationId, _jhs: jhsId })
      if (made.error) {
        if (made.error.code === 'GHT05') return null
        throw made.error
      }
      const again = await db.from('home_tasks').select(TASK_SELECT).eq('association_id', associationId).eq('jhs_id', jhsId).maybeSingle()
      if (again.error) throw again.error
      return shape(again.data)
    },
  })
}

/** Plain words for the database's refusals; never the server's text. */
export function homeTaskErrorText(e: unknown, fallback: string): string {
  const code = (e as { code?: string } | null)?.code
  switch (code) {
    case 'GHT01': return 'Only admins and the job’s Recruiter or Sourcer can do this.'
    case 'GHT02': return 'Move the candidate back to this stage first.'
    case 'GHT04': return 'Pick a deadline in the future.'
    case 'GHT05': return 'This home task no longer exists.'
    default: return fallback
  }
}

export function useHomeTaskActions(task: HomeTask | null | undefined) {
  const qc = useQueryClient()
  const key = homeTaskKey(task?.association_id, task?.jhs_id)
  const refresh = useCallback(() => {
    qc.invalidateQueries({ queryKey: key })
    if (task) {
      qc.invalidateQueries({ queryKey: ['candidate-attachments', task.candidate_id] })
      qc.invalidateQueries({ queryKey: ['activity-feed', task.candidate_id] })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qc, task?.id])

  const patch = useCallback(
    (fields: Partial<HomeTask>) => qc.setQueryData<HomeTask | null>(key, (prev) => (prev ? { ...prev, ...fields } : prev)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [qc, task?.id],
  )

  const call = useCallback(
    async (fn: string, args: Record<string, unknown>) => {
      const { error } = await db.rpc(fn, args)
      if (error) throw error
      refresh()
    },
    [refresh],
  )

  /** The link went out (copied, shared or emailed): the deadline starts. */
  const markSent = useCallback(async () => {
    if (!task || task.sent_at) return
    patch({ sent_at: new Date().toISOString() })
    await call('home_task_mark_sent', { _task: task.id }).catch((e) => {
      refresh()
      throw e
    })
  }, [task, patch, call, refresh])

  const extend = useCallback(
    async (due: string | null) => {
      if (!task) return
      const before = task.due_at
      patch({ due_at: due })
      await call('home_task_extend', { _task: task.id, _due: due }).catch((e) => {
        patch({ due_at: before })
        throw e
      })
    },
    [task, patch, call],
  )

  const reopen = useCallback(
    async (due: string | null) => {
      if (!task) return
      await call('home_task_reopen', { _task: task.id, _due: due })
    },
    [task, call],
  )

  const setShown = useCallback(
    async (shown: boolean) => {
      if (!task) return
      patch({ shown_to_client: shown })
      await call('home_task_set_shown', { _task: task.id, _shown: shown }).catch((e) => {
        patch({ shown_to_client: !shown })
        throw e
      })
    },
    [task, patch, call],
  )

  const setItemRemoved = useCallback(
    async (item: HomeTaskItem, removed: boolean) => {
      if (!task) return
      patch({ items: removed ? task.items.filter((i) => i.id !== item.id) : task.items })
      await call('home_task_set_item_removed', { _item: item.id, _removed: removed }).catch((e) => {
        refresh()
        throw e
      })
    },
    [task, patch, call, refresh],
  )

  /** The team hands work in for the candidate: files go to the candidate's own
   *  folder for this task, then the database records them with any links. */
  const addItems = useCallback(
    async (files: File[], links: Array<{ url: string; label?: string | null }>) => {
      if (!task) return
      const uploaded: Array<{ path: string; name: string; size: number; type: string }> = []
      for (const file of files) {
        const problem = homeTaskFileProblem(file.name, file.size)
        if (problem) throw Object.assign(new Error(problem), { friendly: true })
        const path = `${task.candidate_id}/home-task/${task.id}/${crypto.randomUUID()}.${extOf(file.name)}`
        const type = file.type || 'application/octet-stream'
        const { error } = await supabase.storage.from('candidate-attachments').upload(path, file, { contentType: type })
        if (error) throw error
        uploaded.push({ path, name: file.name, size: file.size, type })
      }
      await call('home_task_add_items', { _task: task.id, _files: uploaded, _links: links })
    },
    [task, call],
  )

  return { markSent, extend, reopen, setShown, setItemRemoved, addItems, refresh }
}

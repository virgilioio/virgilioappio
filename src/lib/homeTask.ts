/**
 * Home tasks (2026-12-17): what a candidate may hand in on /task/<code> and the
 * page's calls to assessment-public. The file rules are kept in step with
 * supabase/functions/_shared/homeTask.ts.
 */
import { supabase } from '@/lib/supabaseClient'

const MB = 1024 * 1024

const DOCS = [
  'pdf', 'doc', 'docx', 'odt', 'rtf', 'txt', 'md', 'pages',
  'xls', 'xlsx', 'ods', 'csv', 'numbers',
  'ppt', 'pptx', 'odp', 'key',
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'heic',
  'zip',
]
const AUDIO = ['mp3', 'm4a', 'wav', 'ogg', 'aac']
const VIDEO = ['mp4', 'mov', 'm4v', 'webm']

export const HOME_TASK_ACCEPT = [...DOCS, ...AUDIO, ...VIDEO].map((e) => `.${e}`).join(',')
export const HOME_TASK_FILE_HINT = 'Documents, slides, spreadsheets, images or a ZIP up to 25 MB · audio up to 100 MB · video up to 500 MB'
export const HOME_TASK_MAX_FILES = 20
export const HOME_TASK_MAX_LINKS = 10
export const HOME_TASK_NOTE_MAX = 2000

export const extOf = (name: string) => {
  const m = /\.([a-z0-9]{1,8})$/i.exec(name || '')
  return m ? m[1].toLowerCase() : ''
}

export function homeTaskLimit(ext: string): number {
  if (VIDEO.includes(ext)) return 500 * MB
  if (AUDIO.includes(ext)) return 100 * MB
  return 25 * MB
}

/** Why this file can't be handed in, or null when it can. */
export function homeTaskFileProblem(name: string, size: number): string | null {
  const ext = extOf(name)
  if (![...DOCS, ...AUDIO, ...VIDEO].includes(ext)) return `${name} isn't a file type this task takes.`
  if (!size) return `${name} is empty.`
  if (size > homeTaskLimit(ext)) {
    const what = VIDEO.includes(ext) ? 'Videos' : AUDIO.includes(ext) ? 'Audio files' : 'Files'
    return `${name} is too big. ${what} can be up to ${Math.round(homeTaskLimit(ext) / MB)} MB.`
  }
  return null
}

/** A link a candidate typed: https:// added when they left it out. */
export function cleanLink(raw: string): string | null {
  const v = raw.trim()
  if (!v) return null
  const withScheme = /^https?:\/\//i.test(v) ? v : `https://${v}`
  try {
    const u = new URL(withScheme)
    if (!u.hostname.includes('.') || /\s/.test(withScheme)) return null
    return withScheme
  } catch {
    return null
  }
}

export type HomeTaskState = 'open' | 'replace' | 'locked' | 'closed'

export interface HomeTaskPage {
  brand: { agency_name: string; logo_url: string | null }
  state: HomeTaskState
  closed_reason: 'left_stage' | 'rejected' | 'hired' | 'withdrawn' | null
  due_at: string | null
  submitted_at: string | null
  updated_submission_at: string | null
  submitted_late: boolean
  note: string | null
  first_name: string
  job_title: string
  stage_name: string
  brief: string | null
  accepts: 'files' | 'links' | 'both'
  brief_files: Array<{ id: string; name: string; type: string | null; size: number | null; url: string | null }>
  items: Array<
    | { id: string; kind: 'file'; name: string | null; size: number | null; type: string | null; url: string | null }
    | { id: string; kind: 'link'; url: string; label: string | null }
  >
}

export class HomeTaskProblem extends Error {
  constructor(message: string, readonly status?: number) {
    super(message)
  }
}

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('assessment-public', { body })
  if (error) {
    let message = 'Something went wrong. Try again.'
    let status: number | undefined
    try {
      const ctx = (error as { context?: Response } | null)?.context
      status = ctx?.status
      const parsed = ctx ? await ctx.json() : null
      if (parsed?.error) message = parsed.error
    } catch {
      /* keep the plain message */
    }
    throw new HomeTaskProblem(message, status)
  }
  return data as T
}

export const loadHomeTask = (code: string) => call<HomeTaskPage>({ action: 'view', code })

export interface UploadedFile {
  path: string
  name: string
  type: string
  size: number
}

/** One file straight into storage through a one-time link, with progress. */
export async function uploadHomeTaskFile(
  code: string,
  file: File,
  onProgress: (pct: number) => void,
  signal?: AbortSignal,
): Promise<UploadedFile> {
  const type = file.type || 'application/octet-stream'
  const link = await call<{ path: string; signed_url: string }>({
    action: 'upload',
    code,
    file_name: file.name,
    content_type: type,
    size: file.size,
  })
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', link.signed_url)
    xhr.setRequestHeader('content-type', type)
    xhr.setRequestHeader('x-upsert', 'false')
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.min(99, (e.loaded / e.total) * 100))
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new HomeTaskProblem(`Couldn’t upload ${file.name}. Try again.`))
    xhr.onerror = () => reject(new HomeTaskProblem(`Couldn’t upload ${file.name}. Check your connection and try again.`))
    xhr.onabort = () => reject(new HomeTaskProblem('Upload cancelled.'))
    signal?.addEventListener('abort', () => xhr.abort(), { once: true })
    xhr.send(file)
  })
  onProgress(100)
  return { path: link.path, name: file.name, type, size: file.size }
}

export function submitHomeTask(
  code: string,
  files: Array<UploadedFile | { item_id: string }>,
  links: Array<{ url: string; label?: string | null }>,
  note: string,
) {
  return call<HomeTaskPage>({ action: 'submit', code, files, links, note })
}

/** "Mon, Dec 22 at 5:00 PM" in the reader's own time zone. */
export function dueText(iso: string, now = new Date()): string {
  const d = new Date(iso)
  const sameYear = d.getFullYear() === now.getFullYear()
  const day = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) })
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  return `${day} at ${time}`
}

/** "in 3 days", "in 5 hours", "2 days ago". */
export function relativeText(iso: string, now = Date.now()): string {
  const diff = new Date(iso).getTime() - now
  const abs = Math.abs(diff)
  const hours = Math.round(abs / 3_600_000)
  const days = Math.round(abs / 86_400_000)
  const span = hours < 1 ? 'less than an hour' : hours < 36 ? `${hours} hour${hours === 1 ? '' : 's'}` : `${days} days`
  return diff >= 0 ? `in ${span}` : `${span} ago`
}

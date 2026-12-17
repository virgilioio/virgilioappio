/**
 * The candidate's home task page, /task/<code> (2026-12-17). No account: the
 * code is the key, and assessment-public answers for it. The candidate reads
 * the brief, downloads its files, uploads files and/or adds links, leaves a
 * note and hands it in; they can change it until the deadline or until the
 * team reviews it. Late work is still taken (and marked late for the team).
 *
 * States (§16): skeleton while loading, LoadError with Retry on a failed or
 * 15s load, the search scene for a code that opens nothing.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { CalendarClock, Check, CheckCircle2, Link2, Plus, Upload, X } from 'lucide-react'

import { PublicPageShell } from '@/components/public/PublicPageShell'
import { PublicLoadFailed, PublicMissing, PublicPageSkeleton } from '@/components/public/PublicPageState'
import { PublicFilesCard, Tile, fmtSize, typeOf, type PublicFile } from '@/components/public/PublicFiles'
import { SubmitErrorLine, type SubmitError } from '@/components/public/SubmitErrorLine'
import { TerminalCard } from '@/components/public/TerminalCard'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { CharCounterLine } from '@/components/ui/char-counter'
import { IconTip } from '@/components/ui/tooltip'
import { SafeHtml } from '@/components/ui/safe-html'
import { useLoadTimeout } from '@/hooks/useLoadTimeout'
import { shakeFirstInvalid } from '@/lib/motion'
import {
  cleanLink,
  dueText,
  extOf,
  HOME_TASK_ACCEPT,
  HOME_TASK_FILE_HINT,
  HOME_TASK_MAX_FILES,
  HOME_TASK_MAX_LINKS,
  HOME_TASK_NOTE_MAX,
  homeTaskFileProblem,
  HomeTaskProblem,
  loadHomeTask,
  relativeText,
  submitHomeTask,
  uploadHomeTaskFile,
  type HomeTaskPage,
  type UploadedFile,
} from '@/lib/homeTask'

/** A file in the hand-in list: kept from before, uploading, or uploaded. */
type FileEntry =
  | { key: string; kind: 'kept'; itemId: string; name: string; size: number | null; type: string | null }
  | { key: string; kind: 'uploading'; name: string; size: number; pct: number; abort: AbortController }
  | { key: string; kind: 'done'; file: UploadedFile }

interface LinkEntry {
  key: string
  url: string
  label: string
  invalid?: boolean
}

let seq = 0
const newKey = () => `k${++seq}`

const H2 = 'font-poppins text-[15px] font-semibold tracking-[-0.02em] text-[#1F2230]'

export default function PublicHomeTask() {
  const { code = '' } = useParams()
  const [page, setPage] = useState<HomeTaskPage | null>(null)
  const [missing, setMissing] = useState(false)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const loading = !page && !missing && !failed
  const timedOut = useLoadTimeout(loading, attempt)

  useEffect(() => {
    let live = true
    setFailed(false)
    loadHomeTask(code)
      .then((p) => live && setPage(p))
      .catch((e) => {
        if (!live) return
        if (e instanceof HomeTaskProblem && e.status === 404) setMissing(true)
        else setFailed(true)
      })
    return () => {
      live = false
    }
  }, [code, attempt])

  if (missing) return <PublicMissing onceKey="public-home-task-missing" />
  if (failed || timedOut) return <PublicLoadFailed what="this home task" timedOut={timedOut && !failed} onRetry={() => setAttempt((a) => a + 1)} />
  if (!page) return <PublicPageSkeleton />

  return (
    <PublicPageShell agencyName={page.brand.agency_name} logoUrl={page.brand.logo_url} pageKind="Home task" width={760}>
      <HomeTaskBody code={code} page={page} onPage={setPage} />
    </PublicPageShell>
  )
}

function HomeTaskBody({ code, page, onPage }: { code: string; page: HomeTaskPage; onPage: (p: HomeTaskPage) => void }) {
  const [editing, setEditing] = useState(page.state === 'open')
  const briefFiles: PublicFile[] = page.brief_files.map((f) => ({ ...f, created_at: new Date().toISOString() }))

  const header = (
    <header>
      <div className="font-inter text-[11.5px] font-medium uppercase tracking-[0.08em] text-[#8B8F9E]">
        {page.stage_name} · {page.job_title}
      </div>
      <h1 className="mt-2 font-poppins text-[26px] font-semibold leading-tight tracking-[-0.04em] text-[#1F2230] line-clamp-3">
        {page.first_name ? `${page.first_name}, here’s your home task` : 'Your home task'}
        <span className="text-virgilio-purple">.</span>
      </h1>
      <DueLine page={page} />
    </header>
  )

  if (page.state === 'closed') {
    return (
      <>
        {header}
        <div className="mt-6">
          <TerminalCard
            tone="neutral"
            title="This home task is closed"
            body={
              page.submitted_at
                ? 'Your work reached the team. This link no longer takes changes.'
                : 'This link no longer takes work. If you think that’s a mistake, reply to the email that brought you here.'
            }
          />
        </div>
      </>
    )
  }

  return (
    <>
      {header}

      {page.brief && (
        <section className="mt-6">
          <h2 className={H2}>The brief</h2>
          <SafeHtml
            content={page.brief}
            className="prose-gio mt-2 font-inter text-[14px] leading-[1.65] text-[#3A3D48] [&_a]:text-virgilio-purple [&_a]:underline [&_h2]:mt-4 [&_h2]:font-poppins [&_h2]:text-[15px] [&_h2]:font-semibold [&_h3]:mt-3 [&_h3]:font-semibold [&_li]:ml-5 [&_ol]:list-decimal [&_p]:mt-2 [&_ul]:list-disc"
          />
        </section>
      )}

      {briefFiles.length > 0 && (
        <div className="mt-5">
          <PublicFilesCard files={briefFiles} title="Files for the task" />
        </div>
      )}

      <section className="mt-6 border-t border-[#F1F0EC] pt-6">
        {page.submitted_at && !editing ? (
          <HandedIn page={page} onChange={page.state === 'replace' ? () => setEditing(true) : undefined} />
        ) : (
          <HandInForm
            code={code}
            page={page}
            onDone={(p) => {
              onPage(p)
              setEditing(false)
            }}
            onCancel={page.submitted_at ? () => setEditing(false) : undefined}
          />
        )}
      </section>
    </>
  )
}

function DueLine({ page }: { page: HomeTaskPage }) {
  if (page.state === 'closed') return null
  if (!page.due_at) {
    return <p className="mt-3 font-inter text-[13px] text-[#5A6072]">No deadline. Hand it in when it’s ready.</p>
  }
  const past = new Date(page.due_at).getTime() < Date.now()
  return (
    <p className="mt-3 flex items-center gap-2 font-inter text-[13px] text-[#5A6072]">
      <CalendarClock className="h-4 w-4 shrink-0 text-[#8B8F9E]" aria-hidden />
      <span>
        Due <span className="font-medium text-[#1F2230]">{dueText(page.due_at)}</span>
        <span className={past ? 'text-[#B45309]' : undefined}> · {relativeText(page.due_at)}</span>
      </span>
    </p>
  )
}

function HandedIn({ page, onChange }: { page: HomeTaskPage; onChange?: () => void }) {
  const when = page.updated_submission_at || page.submitted_at
  const files: PublicFile[] = page.items
    .filter((i): i is Extract<HomeTaskPage['items'][number], { kind: 'file' }> => i.kind === 'file')
    .map((i) => ({ id: i.id, name: i.name || 'File', type: i.type, size: i.size, url: i.url, created_at: when || new Date().toISOString() }))
  const links = page.items.filter((i): i is Extract<HomeTaskPage['items'][number], { kind: 'link' }> => i.kind === 'link')
  return (
    <div>
      <div className="flex items-start gap-3 rounded-xl bg-[#E9F8F1] px-4 py-3">
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#0E9F6E]" aria-hidden />
        <div className="min-w-0 font-inter text-[13px] leading-[1.55] text-[#1F2230]">
          <div className="font-medium">
            {page.updated_submission_at ? 'Updated' : 'Handed in'} {when ? dueText(when) : ''}
            {page.submitted_late ? ' · after the deadline' : ''}
          </div>
          <div className="text-[#3A3D48]">
            {page.state === 'replace'
              ? page.due_at
                ? `You can change it until ${dueText(page.due_at)}, or until the team reviews it.`
                : 'You can change it until the team reviews it.'
              : 'The team has it now. It can’t be changed any more.'}
          </div>
        </div>
      </div>

      <div className="mt-4">
        <PublicFilesCard files={files} title="Your files" />
        {links.length > 0 && (
          <ul className="mb-3.5 space-y-1.5 rounded-[14px] border border-[#E7E8EE] bg-white p-4">
            {links.map((l) => (
              <li key={l.id} className="flex min-w-0 items-center gap-2.5 font-inter text-[13px]">
                <Link2 className="h-4 w-4 shrink-0 text-[#8B8F9E]" aria-hidden />
                <a href={l.url} target="_blank" rel="noopener noreferrer" className="truncate text-virgilio-purple underline underline-offset-2">
                  {l.label || l.url}
                </a>
              </li>
            ))}
          </ul>
        )}
        {page.note && (
          <div className="rounded-[14px] border border-[#E7E8EE] bg-white p-4 font-inter text-[13px] leading-[1.6] text-[#3A3D48]">
            <div className="mb-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#8B8F9E]">Your note</div>
            <p className="whitespace-pre-wrap">{page.note}</p>
          </div>
        )}
      </div>

      {onChange && (
        <div className="mt-5">
          <Button variant="secondary" onClick={onChange}>
            Change what I handed in
          </Button>
        </div>
      )}
    </div>
  )
}

function HandInForm({
  code,
  page,
  onDone,
  onCancel,
}: {
  code: string
  page: HomeTaskPage
  onDone: (p: HomeTaskPage) => void
  onCancel?: () => void
}) {
  const takesFiles = page.accepts !== 'links'
  const takesLinks = page.accepts !== 'files'
  const formRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const [files, setFiles] = useState<FileEntry[]>(() =>
    page.items.flatMap((i) => (i.kind === 'file' ? [{ key: newKey(), kind: 'kept' as const, itemId: i.id, name: i.name || 'File', size: i.size, type: i.type }] : [])),
  )
  const [links, setLinks] = useState<LinkEntry[]>(() => {
    const kept = page.items.flatMap((i) => (i.kind === 'link' ? [{ key: newKey(), url: i.url, label: i.label || '' }] : []))
    return kept.length || !takesLinks ? kept : [{ key: newKey(), url: '', label: '' }]
  })
  const [note, setNote] = useState(page.note || '')
  const [dragOver, setDragOver] = useState(false)
  const [fileError, setFileError] = useState<string | null>(null)
  const [error, setError] = useState<SubmitError>(null)
  const [sending, setSending] = useState(false)

  // Leaving the page stops any upload still running.
  const filesRef = useRef(files)
  filesRef.current = files
  useEffect(() => () => filesRef.current.forEach((f) => f.kind === 'uploading' && f.abort.abort()), [])

  const uploading = files.some((f) => f.kind === 'uploading')

  const addFiles = useCallback(
    (list: FileList | File[] | null) => {
      if (!list) return
      const incoming = Array.from(list)
      setFileError(null)
      const room = HOME_TASK_MAX_FILES - files.length
      if (incoming.length > room) setFileError(`Up to ${HOME_TASK_MAX_FILES} files.`)
      for (const file of incoming.slice(0, Math.max(0, room))) {
        const problem = homeTaskFileProblem(file.name, file.size)
        if (problem) {
          setFileError(problem)
          continue
        }
        const key = newKey()
        const abort = new AbortController()
        setFiles((fs) => [...fs, { key, kind: 'uploading', name: file.name, size: file.size, pct: 0, abort }])
        uploadHomeTaskFile(code, file, (pct) => setFiles((fs) => fs.map((f) => (f.key === key && f.kind === 'uploading' ? { ...f, pct } : f))), abort.signal)
          .then((done) => setFiles((fs) => fs.map((f) => (f.key === key ? { key, kind: 'done', file: done } : f))))
          .catch((e) => {
            setFiles((fs) => fs.filter((f) => f.key !== key))
            if (!abort.signal.aborted) setFileError(e instanceof HomeTaskProblem ? e.message : `Couldn’t upload ${file.name}. Try again.`)
          })
      }
    },
    [code, files.length],
  )

  const removeFile = (key: string) =>
    setFiles((fs) => {
      const f = fs.find((x) => x.key === key)
      if (f?.kind === 'uploading') f.abort.abort()
      return fs.filter((x) => x.key !== key)
    })

  const filledLinks = useMemo(() => links.filter((l) => l.url.trim()), [links])
  const nothing = files.filter((f) => f.kind !== 'uploading').length === 0 && filledLinks.length === 0

  const send = async () => {
    if (sending || uploading) return
    setError(null)
    let bad = false
    const cleaned = links.map((l) => {
      if (!l.url.trim()) return { ...l, invalid: false }
      const url = cleanLink(l.url)
      if (!url) bad = true
      return { ...l, url: url ?? l.url, invalid: !url }
    })
    setLinks(cleaned)
    if (bad) {
      setError({ text: 'One of the links isn’t a web address. Check it and try again.' })
      shakeFirstInvalid(formRef.current)
      return
    }
    if (nothing) {
      setError({ text: takesFiles && takesLinks ? 'Add a file or a link first.' : takesFiles ? 'Add a file first.' : 'Add a link first.' })
      return
    }
    setSending(true)
    try {
      const next = await submitHomeTask(
        code,
        files.flatMap((f): Array<UploadedFile | { item_id: string }> => (f.kind === 'kept' ? [{ item_id: f.itemId }] : f.kind === 'done' ? [f.file] : [])),
        cleaned.filter((l) => l.url.trim()).map((l) => ({ url: l.url, label: l.label.trim() || null })),
        note,
      )
      onDone(next)
    } catch (e) {
      setError(
        e instanceof HomeTaskProblem && e.status && e.status < 500
          ? { text: e.message }
          : { text: 'Your work couldn’t be sent', retry: true },
      )
    } finally {
      setSending(false)
    }
  }

  return (
    <div ref={formRef}>
      <h2 className={H2}>{page.submitted_at ? 'Change what you handed in' : 'Hand in your work'}</h2>
      <p className="mt-1 font-inter text-[13px] text-[#5A6072]">
        {takesFiles && takesLinks
          ? 'Upload files, add links (a Google Doc, Figma, a deck), or both.'
          : takesFiles
            ? 'Upload your files.'
            : 'Add links to your work (a Google Doc, Figma, a deck).'}
      </p>

      {takesFiles && (
        <div className="mt-4">
          <input
            ref={inputRef}
            type="file"
            multiple
            accept={HOME_TASK_ACCEPT}
            className="sr-only"
            tabIndex={-1}
            onChange={(e) => {
              addFiles(e.target.files)
              e.target.value = ''
            }}
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault()
              setDragOver(true)
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDragOver(false)
              addFiles(e.dataTransfer.files)
            }}
            data-drag-over={dragOver || undefined}
            className="gio-dropzone flex w-full items-center gap-3 rounded-xl border border-dashed border-virgilio-border bg-[#FAFAF7] px-4 py-4 text-left data-[drag-over]:border-virgilio-purple data-[drag-over]:bg-[#F6F1FF]"
          >
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[#F1ECFE] text-virgilio-purple">
              <Upload className="h-4 w-4" aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="block font-inter text-[13.5px] font-medium text-[#1F2230]">Drop files here, or browse</span>
              <span className="block font-inter text-[12px] text-[#8B8F9E]">{HOME_TASK_FILE_HINT}</span>
            </span>
          </button>
          <p role="alert" className="gio-field-message font-inter text-[12.5px] text-[#C2372B]" data-state={fileError ? 'error' : undefined} key={fileError ?? ''}>
            {fileError}
          </p>

          {files.length > 0 && (
            <ul className="mt-1 space-y-2">
              {files.map((f) => (
                <li key={f.key} className="gio-open-space">
                  <FileRow entry={f} onRemove={() => removeFile(f.key)} />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {takesLinks && (
        <div className="mt-5">
          <div className="font-inter text-[13px] font-medium text-[#1F2230]">Links</div>
          <div className="mt-2 space-y-2">
            {links.map((l, i) => (
              <div key={l.key} className="flex items-start gap-2">
                <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[1fr_200px]">
                  <Input
                    value={l.url}
                    inputMode="url"
                    placeholder="https://"
                    aria-label={`Link ${i + 1}`}
                    aria-invalid={l.invalid || undefined}
                    onChange={(e) => setLinks((ls) => ls.map((x) => (x.key === l.key ? { ...x, url: e.target.value, invalid: false } : x)))}
                  />
                  <Input
                    value={l.label}
                    maxLength={200}
                    placeholder="What it is (optional)"
                    aria-label={`What link ${i + 1} is`}
                    onChange={(e) => setLinks((ls) => ls.map((x) => (x.key === l.key ? { ...x, label: e.target.value } : x)))}
                  />
                </div>
                <IconTip label="Remove link">
                  <button
                    type="button"
                    aria-label="Remove link"
                    onClick={() => setLinks((ls) => ls.filter((x) => x.key !== l.key))}
                    className="gio-pressable mt-1.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#8B8F9E] hover:bg-[#F1F0EC] hover:text-[#1F2230]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </IconTip>
              </div>
            ))}
          </div>
          {links.length < HOME_TASK_MAX_LINKS && (
            <Button variant="ghost" size="sm" className="mt-2" onClick={() => setLinks((ls) => [...ls, { key: newKey(), url: '', label: '' }])}>
              <Plus className="h-4 w-4" /> Add a link
            </Button>
          )}
        </div>
      )}

      <div className="mt-5">
        <label htmlFor="home-task-note" className="font-inter text-[13px] font-medium text-[#1F2230]">
          A note for the team <span className="font-normal text-[#8B8F9E]">(optional)</span>
        </label>
        <Textarea
          id="home-task-note"
          className="mt-2"
          value={note}
          maxLength={HOME_TASK_NOTE_MAX}
          placeholder="Anything they should know as they read it"
          onChange={(e) => setNote(e.target.value)}
        />
        <CharCounterLine count={note.length} max={HOME_TASK_NOTE_MAX} />
      </div>

      <div className="mt-4 min-h-[18px]">
        <SubmitErrorLine error={error} onRetry={send} retrying={sending} />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button onClick={send} loading={sending} disabled={uploading}>
          {page.submitted_at ? 'Save changes' : 'Hand in'}
        </Button>
        {onCancel && (
          <Button variant="ghost" onClick={onCancel} disabled={sending}>
            Cancel
          </Button>
        )}
        {uploading && <span className="font-inter text-[12px] text-[#8B8F9E]">Waiting for uploads to finish…</span>}
      </div>
    </div>
  )
}

function FileRow({ entry, onRemove }: { entry: FileEntry; onRemove: () => void }) {
  const name = entry.kind === 'done' ? entry.file.name : entry.name
  const size = entry.kind === 'done' ? entry.file.size : entry.size
  const type = entry.kind === 'done' ? entry.file.type : entry.kind === 'kept' ? entry.type : null
  const t = typeOf({ id: entry.key, name, type, size, url: null, created_at: '' })
  return (
    <div className="flex items-center gap-3 rounded-xl border border-virgilio-border bg-white px-3.5 py-3">
      <Tile t={t} size={36} ext={extOf(name)} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <span className="truncate font-inter text-[13px] font-medium text-[#1F2230]">{name}</span>
          {entry.kind === 'uploading' && (
            <span className="shrink-0 font-inter text-[12px] tabular-nums text-[#8B8F9E]">{Math.round(entry.pct)}%</span>
          )}
        </div>
        {entry.kind === 'uploading' ? (
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#ECEAE2]" aria-hidden>
            <div className="gio-progress-fill h-full w-full rounded-full bg-virgilio-purple" style={{ transform: `scaleX(${entry.pct / 100})` }} />
          </div>
        ) : (
          <div className="mt-0.5 flex items-center gap-1.5 font-inter text-[12px] text-[#8B8F9E]">
            <Check className="h-3.5 w-3.5 text-[#0E8A65]" aria-hidden />
            <span className="tabular-nums">{[entry.kind === 'kept' ? 'Handed in before' : 'Uploaded', fmtSize(size ?? null)].filter(Boolean).join(' · ')}</span>
          </div>
        )}
      </div>
      <IconTip label={entry.kind === 'uploading' ? 'Cancel upload' : 'Remove file'}>
        <button
          type="button"
          aria-label={entry.kind === 'uploading' ? 'Cancel upload' : 'Remove file'}
          onClick={onRemove}
          className="gio-pressable inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#8B8F9E] hover:bg-[#F1F0EC] hover:text-[#1F2230]"
        >
          <X className="h-4 w-4" />
        </button>
      </IconTip>
    </div>
  )
}

/**
 * Stage setup › Home task (2026-12-17), for Assessment stages: how the stage is
 * done (a home task, or a live session scheduled like an interview), the brief
 * and its files, what the candidate hands in and how long they have. Everything
 * saves as you go (§12 autosave); the candidate sees it on /task/<code>.
 */
import { useEffect, useRef, useState } from 'react'
import { Upload, X } from 'lucide-react'
import { toast } from 'sonner'

import { FormattedTextBox } from '@/components/ui/formatted-text'
import { SegmentLayer, useSegmentLayer } from '@/components/ui/segmented'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { IconTip } from '@/components/ui/tooltip'
import { Skeleton } from '@/components/ui/skeleton'
import { LoadError } from '@/components/empty/LoadError'
import { CandidateFileViewer, FileTypeTile, type ViewerFile } from '@/components/candidates/profile/CandidateFileViewer'
import { cn } from '@/lib/utils'
import { undoToast } from '@/lib/undoToast'
import { HOME_TASK_ACCEPT, HOME_TASK_FILE_HINT } from '@/lib/homeTask'
import { useBriefFiles, useHomeTaskSettings, type AssessmentMode, type BriefFile, type HomeTaskSubmit } from '@/lib/homeTaskTeam'

const DUE_OPTIONS = [1, 2, 3, 5, 7, 10, 14]

function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: Array<{ key: T; label: string }>; onChange: (v: T) => void; label: string }) {
  const segRef = useSegmentLayer<HTMLDivElement>()
  return (
    <div ref={segRef} role="radiogroup" aria-label={label} className="gio-seg flex w-full" style={{ background: '#ECEAE2', borderRadius: 8, padding: 2 }}>
      {options.map((o) => {
        const active = o.key === value
        return (
          <button
            key={o.key}
            type="button"
            role="radio"
            aria-checked={active}
            data-seg-option
            data-active={active || undefined}
            onClick={() => onChange(o.key)}
            className={cn('flex-1 font-poppins font-medium transition-colors', active ? 'text-[#1F2230]' : 'text-[#5A6072] hover:text-[#1F2230]')}
            style={{ fontSize: 12, padding: '6px 8px', borderRadius: 6, background: 'transparent' }}
          >
            {o.label}
          </button>
        )
      })}
      <SegmentLayer fill="#fff" shadow="0 1px 2px rgba(13,13,9,.12)" />
    </div>
  )
}

function Card({ children }: { children: React.ReactNode }) {
  return <div style={{ background: '#fff', border: '1px solid #E7E8EE', borderRadius: 12, padding: 18 }}>{children}</div>
}

function Label({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <>
      <div className="font-inter" style={{ fontSize: 12, fontWeight: 500, color: '#1F2230' }}>{children}</div>
      {hint && <p className="font-inter mt-0.5 mb-2" style={{ fontSize: 11.5, color: '#8B8F9E' }}>{hint}</p>}
    </>
  )
}

export function HomeTaskTab({ jhsId, jobId, onSaved }: { jhsId: string; jobId: string; onSaved?: () => void }) {
  const settings = useHomeTaskSettings(jhsId)
  const briefFiles = useBriefFiles(jhsId, jobId)
  const s = settings.data

  // The brief autosaves 600ms after typing stops.
  const [brief, setBrief] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>()
  useEffect(() => {
    if (s && brief === null) setBrief(s.brief)
  }, [s, brief])
  const save = (patch: Parameters<typeof settings.save.mutateAsync>[0]) =>
    settings.save.mutateAsync(patch).then(onSaved, () => toast.error('Couldn’t save this stage’s home task. Try again.'))
  const onBrief = (html: string) => {
    setBrief(html)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => void save({ brief: html }), 600)
  }
  useEffect(() => () => clearTimeout(timer.current), [])

  const inputRef = useRef<HTMLInputElement>(null)
  const [dragOver, setDragOver] = useState(false)
  const [uploading, setUploading] = useState(0)
  const [fileError, setFileError] = useState<string | null>(null)
  const [viewing, setViewing] = useState<number | null>(null)

  const addFiles = async (list: FileList | null) => {
    if (!list?.length) return
    setFileError(null)
    for (const f of Array.from(list)) {
      setUploading((n) => n + 1)
      try {
        await briefFiles.upload(f)
      } catch (e) {
        setFileError(e instanceof Error && e.message.length < 140 ? e.message : `Couldn’t upload ${f.name}. Try again.`)
      } finally {
        setUploading((n) => n - 1)
      }
    }
  }

  const remove = async (f: BriefFile) => {
    try {
      await briefFiles.setRemoved(f, true)
      undoToast(`${f.file_name} removed from the brief`, () => briefFiles.setRemoved(f, false))
    } catch {
      toast.error(`Couldn’t remove ${f.file_name}. Try again.`)
    }
  }

  if (settings.isError) return <LoadError what="this stage’s home task" timedOut={false} onRetry={() => settings.refetch()} compact />
  if (!s || brief === null) {
    return (
      <div className="space-y-3" aria-busy="true">
        <Skeleton className="h-[86px] w-full rounded-xl" />
        <Skeleton className="h-[260px] w-full rounded-xl" />
      </div>
    )
  }

  const viewerFiles: ViewerFile[] = briefFiles.files.map((f) => ({
    id: f.id,
    file_name: f.file_name,
    file_type: f.mime_type,
    file_size_bytes: f.size_bytes,
    created_at: f.created_at,
    file_url: f.storage_path,
  }))

  return (
    <div className="flex flex-col gap-5">
      <section>
        <Card>
          <Label hint="A home task gives the candidate a private link to read the brief and hand in their work. A live session is scheduled like an interview.">
            How it’s done
          </Label>
          <Seg
            label="How it’s done"
            value={s.mode}
            options={[
              { key: 'home_task', label: 'Home task' },
              { key: 'live', label: 'Live session' },
            ]}
            onChange={(mode: AssessmentMode) => void save({ mode })}
          />
        </Card>
      </section>

      {s.mode === 'home_task' && (
        <>
          <section>
            <Card>
              <Label hint="What the candidate should do. They read it on their home task page.">The brief</Label>
              <FormattedTextBox value={brief} onChange={onBrief} ariaLabel="The brief" headings minHeight={160} placeholder="Describe the task, what a good answer covers and how long it should take." />

              <div className="mt-4">
                <Label hint="A case, a dataset or a template the candidate downloads.">Files for the task</Label>
                <input
                  ref={inputRef}
                  type="file"
                  multiple
                  accept={HOME_TASK_ACCEPT}
                  className="sr-only"
                  tabIndex={-1}
                  onChange={(e) => {
                    void addFiles(e.target.files)
                    e.target.value = ''
                  }}
                />
                {briefFiles.files.length > 0 && (
                  <ul className="mb-2 space-y-1.5">
                    {briefFiles.files.map((f, i) => (
                      <li key={f.id} className="gio-open-space">
                        <div className="flex items-center gap-2.5 rounded-lg border border-[#E7E8EE] px-2.5 py-2">
                          <button type="button" onClick={() => setViewing(i)} className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
                            <FileTypeTile file={viewerFiles[i]} size={26} />
                            <span className="truncate font-inter text-[12.5px] font-medium text-[#1F2230]">{f.file_name}</span>
                          </button>
                          <IconTip label="Remove file">
                            <button
                              type="button"
                              aria-label="Remove file"
                              onClick={() => void remove(f)}
                              className="gio-pressable inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#8B8F9E] hover:bg-[#F1F0EC] hover:text-[#1F2230]"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </IconTip>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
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
                    void addFiles(e.dataTransfer.files)
                  }}
                  data-drag-over={dragOver || undefined}
                  className="gio-dropzone flex w-full items-center gap-3 rounded-lg border border-dashed border-[#E0DDD3] bg-[#FAFAF7] px-3 py-2.5 text-left data-[drag-over]:border-virgilio-purple data-[drag-over]:bg-[#F6F1FF]"
                >
                  {uploading > 0 ? <span className="gio-spinner h-4 w-4 shrink-0" aria-hidden /> : <Upload className="h-4 w-4 shrink-0 text-[#5A6072]" aria-hidden />}
                  <span className="min-w-0">
                    <span className="block font-inter text-[12.5px] font-medium text-[#1F2230]">{uploading > 0 ? 'Uploading…' : 'Drop files here, or browse'}</span>
                    <span className="block truncate font-inter text-[11px] text-[#8B8F9E]">{HOME_TASK_FILE_HINT}</span>
                  </span>
                </button>
                <p role="alert" className="gio-field-message font-inter text-[12px] text-[#C2372B]" data-state={fileError ? 'error' : undefined} key={fileError ?? ''}>
                  {fileError}
                </p>
              </div>
            </Card>
          </section>

          <section>
            <Card>
              <Label hint="Files they upload, links to their work (a Google Doc, Figma, a deck), or either.">What they hand in</Label>
              <Seg
                label="What they hand in"
                value={s.submit}
                options={[
                  { key: 'both', label: 'Files or links' },
                  { key: 'files', label: 'Files' },
                  { key: 'links', label: 'Links' },
                ]}
                onChange={(submit: HomeTaskSubmit) => void save({ submit })}
              />

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-inter" style={{ fontSize: 12, fontWeight: 500, color: '#1F2230' }}>Deadline</div>
                  <p className="font-inter mt-0.5" style={{ fontSize: 11.5, color: '#8B8F9E' }}>
                    Counted from when the link is sent. Late work is still taken and marked late.
                  </p>
                </div>
                <Select value={s.dueDays === null ? 'none' : String(s.dueDays)} onValueChange={(v) => void save({ dueDays: v === 'none' ? null : Number(v) })}>
                  <SelectTrigger className="w-[170px]" aria-label="Deadline">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DUE_OPTIONS.map((d) => (
                      <SelectItem key={d} value={String(d)}>
                        {d} {d === 1 ? 'day' : 'days'} after sending
                      </SelectItem>
                    ))}
                    <SelectItem value="none">No deadline</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </Card>
          </section>
        </>
      )}

      <CandidateFileViewer
        files={viewerFiles}
        index={viewing}
        onIndex={setViewing}
        onClose={() => setViewing(null)}
        signedUrl={(f) => briefFiles.openLink(briefFiles.files.find((b) => b.id === f.id)!).catch(() => null)}
        onDownload={async (f) => {
          const url = await briefFiles.openLink(briefFiles.files.find((b) => b.id === f.id)!).catch(() => null)
          if (url) window.location.assign(`${url}&download=${encodeURIComponent(f.file_name)}`)
        }}
      />
    </div>
  )
}

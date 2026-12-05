import { useEffect, useMemo, useState } from 'react'
import { Check, ChevronDown, FilePen, Plus } from 'lucide-react'

import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { SegmentLayer, useSegmentLayer } from '@/components/ui/segmented'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Switch } from '@/components/ui/switch'
import { uid, useSampleValues, type TplDraft } from '@/lib/sign/templates'
import { blankWritten, writtenInOrder, type LexicalJson } from '@/lib/sign/written'
import { FieldsEditor } from './FieldsEditor'
import { WrittenPane } from './WrittenPane'
import { formatUses, useWrittenTags, writtenPreviewInput } from './writtenTags'
import type { WrittenRail } from './PagesRail'

/** A page to bring into view: in the written Preview, or on the uploaded pages (n makes a repeat click count). */
export type PageFocus = { kind: 'written' | 'upload'; page: number; n: number }

/**
 * The Document step (§3, 2026-10-17), full width. Written in Gio and the
 * uploaded pages each have their own pane; with both, tabs switch between
 * them in envelope order. The written pane can show its Preview, filled in
 * with the latest offer on the linked form.
 */
export function DocumentStep({
  d,
  set,
  docId,
  onDocId,
}: {
  d: TplDraft
  set: (fn: (d: TplDraft) => TplDraft) => void
  /** The written document open here (the wizard keeps it, so Edit on the Info step can pick one). */
  docId: string | null
  onDocId: (id: string) => void
}) {
  const hasWritten = d.use_written
  const hasUploads = d.use_uploads && d.docs.length > 0
  const both = hasWritten && hasUploads
  const [tab, setTab] = useState<'written' | 'uploads'>(hasWritten ? 'written' : 'uploads')
  const [view, setView] = useState<'edit' | 'preview'>('edit')
  const segRef = useSegmentLayer<HTMLDivElement>()

  useEffect(() => {
    if (tab === 'written' && !hasWritten) setTab('uploads')
    if (tab === 'uploads' && !hasUploads && hasWritten) setTab('written')
  }, [tab, hasWritten, hasUploads])

  // Write in Gio starts with a blank document to write in.
  const none = hasWritten && !d.written.length
  useEffect(() => {
    if (!none) return
    set((x) =>
      x.written.length
        ? x
        : { ...x, written: [blankWritten(x, uid(), x.kind === 'candidate' ? 'Offer letter' : 'Agreement')] },
    )
  }, [none, set])

  const docs = writtenInOrder(d)
  const doc = docs.find((w) => w.id === docId) ?? docs[0] ?? null
  // Another document written in Gio (2026-12-05): blank and unnamed, opened here to be named and written.
  const writeAnother = () => {
    const w = blankWritten(d, uid())
    set((x) => ({ ...x, written: [...x.written, w] }))
    onDocId(w.id)
    setView('edit')
  }
  const formId = d.kind === 'candidate' ? d.offer_form_id : null
  // Sample values for every format any written document uses (the rail previews them all).
  const uses = useMemo(() => {
    const all = new Map<string, [string, string]>()
    for (const w of d.written) for (const u of formatUses(w.content)) all.set(u.join('|'), u)
    return [...all.values()]
  }, [d.written])
  const sampleQ = useSampleValues(formId, uses)
  const sample = sampleQ.data ? { firstName: sampleQ.data.firstName, values: sampleQ.data.values } : null
  const previewLabel = sample ? `Preview with ${sample.firstName ? `${sample.firstName}’s` : 'the latest'} offer` : 'Preview'

  // The page rail's written pages: each document as it will print, a second after typing stops.
  const tags = useWrittenTags(d)
  type Snap = { id: string; name: string; content: LexicalJson }[]
  const snap = (): Snap => docs.map((w) => ({ id: w.id, name: w.name, content: w.content }))
  const [settled, setSettled] = useState<Snap>(snap)
  useEffect(() => {
    const t = setTimeout(() => setSettled(snap()), 1000)
    return () => clearTimeout(t)
  }, [d.written]) // eslint-disable-line react-hooks/exhaustive-deps
  const written: WrittenRail[] = hasWritten
    ? settled
        .filter((w) => d.written.some((x) => x.id === w.id))
        .map((w) => ({ id: w.id, name: docs.find((x) => x.id === w.id)?.name ?? w.name, input: writtenPreviewInput(w, d.roles, tags, sample) }))
    : []
  const [focus, setFocus] = useState<PageFocus | null>(null)
  const [writtenPage, setWrittenPage] = useState<number | null>(null)
  const openWritten = (id: string, page: number) => {
    onDocId(id)
    setTab('written')
    setView('preview')
    setFocus((f) => ({ kind: 'written', page, n: (f?.n ?? 0) + 1 }))
  }
  const openUpload = (page: number) => {
    setTab('uploads')
    setFocus((f) => ({ kind: 'upload', page, n: (f?.n ?? 0) + 1 }))
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex min-h-[48px] shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-t border-virgilio-border bg-white px-4 py-2">
        {both && (
          <>
            <Tabs value={tab} onValueChange={(v) => setTab(v as 'written' | 'uploads')}>
              <TabsList>
                <TabsTrigger value="written">
                  <span className="tabular-nums">1 · Written in Gio{docs.length > 1 ? ` (${docs.length})` : ''}</span>
                </TabsTrigger>
                <TabsTrigger value="uploads">
                  <span className="tabular-nums">2 · Uploaded ({d.docs.length})</span>
                </TabsTrigger>
              </TabsList>
            </Tabs>
            <p className="font-inter text-[12px] text-text-tertiary">All go out in one envelope, in this order. Coverage counts fields from both.</p>
          </>
        )}
        {tab === 'written' && doc && (
          // Which written document is open, and New document (2026-12-05).
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Written document"
                className="gio-pressable inline-flex h-8 max-w-[260px] items-center gap-1.5 rounded-lg border border-virgilio-border bg-white px-2.5 font-inter text-[12.5px] font-medium text-text-primary hover:bg-[#FAFAF7] data-[state=open]:bg-[#F1F0EC]"
              >
                <FilePen className="h-4 w-4 shrink-0 text-text-tertiary" aria-hidden />
                <span className="truncate">{doc.name.trim() || 'Untitled document'}</span>
                {docs.length > 1 && <span className="shrink-0 tabular-nums text-text-tertiary">{docs.findIndex((w) => w.id === doc.id) + 1} of {docs.length}</span>}
                <ChevronDown className="h-4 w-4 shrink-0 text-text-tertiary" aria-hidden />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-[272px]">
              {docs.map((w) => (
                <DropdownMenuItem key={w.id} onSelect={() => onDocId(w.id)}>
                  <FilePen />
                  <span className="truncate">{w.name.trim() || 'Untitled document'}</span>
                  <span className="gio-mrow-check">{w.id === doc.id && <Check className="h-4 w-4" strokeWidth={2} aria-hidden />}</span>
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem disabled={d.docs.length + d.written.length >= 50} onSelect={writeAnother}>
                <Plus />
                <span className="truncate">New document</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        <span className="flex-1" />
        {tab === 'written' && doc && (
          // Gio Docs' Small text, for the whole document: smaller here and in the PDF (body 9.5pt).
          <label className="flex cursor-pointer items-center gap-2 font-inter text-[12.5px] font-medium text-text-secondary">
            <Switch
              checked={!!doc.content.gio?.small}
              onCheckedChange={(on) =>
                set((x) => ({
                  ...x,
                  written: x.written.map((w) => (w.id === doc.id ? { ...w, content: { ...w.content, gio: { ...w.content.gio, small: on || undefined } } } : w)),
                }))
              }
              aria-label="Small text"
            />
            Small text
          </label>
        )}
        {tab === 'written' && doc && (
          <div ref={segRef} role="radiogroup" aria-label="Edit or preview" className="gio-seg inline-flex gap-1 rounded-[10px] bg-[#ECEAE2] p-1">
            {(['edit', 'preview'] as const).map((v) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={view === v}
                data-seg-option
                data-active={view === v || undefined}
                onClick={() => setView(v)}
                className="gio-pressable inline-flex items-center rounded-[7px] px-3 py-1.5 font-poppins text-[12px]"
                style={{ fontWeight: view === v ? 600 : 500, color: view === v ? '#1F2230' : '#5A6072' }}
              >
                {v === 'edit' ? 'Edit' : previewLabel}
              </button>
            ))}
            <SegmentLayer fill="#fff" shadow="0 1px 2px rgba(13,13,9,.12)" />
          </div>
        )}
      </div>
      <div className="min-h-0 flex-1">
        {tab === 'written' && doc ? (
          <WrittenPane
            key={doc.id}
            d={d}
            set={set}
            doc={doc}
            preview={view === 'preview'}
            sample={sample}
            rail={{ written, active: view === 'preview' && writtenPage != null ? { kind: 'written', id: doc.id, page: writtenPage } : null, onWritten: openWritten, onUpload: openUpload }}
            focus={focus?.kind === 'written' ? focus : null}
            onPage={setWrittenPage}
          />
        ) : hasUploads ? (
          <FieldsEditor d={d} set={set} written={written} onWritten={openWritten} focus={focus?.kind === 'upload' ? focus : null} />
        ) : null}
      </div>
    </div>
  )
}

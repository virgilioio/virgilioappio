/**
 * The scorecard sheet's Home task tab (2026-12-17): what the candidate handed
 * in for this stage, beside the scorecard, with the brief they were given.
 * Files open in the candidate file viewer; links in a new tab.
 */
import { useMemo, useState } from 'react'
import { ChevronDown, Link2 } from 'lucide-react'

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { SafeHtml } from '@/components/ui/safe-html'
import { Skeleton } from '@/components/ui/skeleton'
import { CandidateFileViewer, FileTypeTile, type ViewerFile } from '@/components/candidates/profile/CandidateFileViewer'
import { useCandidateAttachments } from '@/hooks/useCandidateAttachments'
import { dueText } from '@/lib/homeTask'
import { homeTaskStatus, useHomeTask, useHomeTaskSettings, type HomeTask } from '@/lib/homeTaskTeam'

const LABEL = 'font-poppins font-semibold text-[10.5px] uppercase tracking-[0.06em] text-[hsl(var(--menu-group-color))]'

function statusText(t: HomeTask): string {
  const s = homeTaskStatus(t)
  if (s === 'submitted' || s === 'late') {
    return `Handed in ${dueText(t.submitted_at!)}${s === 'late' ? ', after the deadline' : ''}${t.updated_submission_at ? ` · changed ${dueText(t.updated_submission_at)}` : ''}`
  }
  if (s === 'overdue') return `Due ${dueText(t.due_at!)}. Nothing handed in yet.`
  if (s === 'opened') return `Opened ${dueText(t.opened_at!)}. Nothing handed in yet.`
  if (s === 'sent') return `Sent ${dueText(t.sent_at!)}. Nothing handed in yet.`
  if (s === 'closed') return 'This home task is closed.'
  return 'The home task hasn’t been sent yet.'
}

export function HomeTaskSubmissionPanel({ associationId, jhsId, candidateId }: { associationId: string; jhsId: string; candidateId: string }) {
  const { data: task, isPending } = useHomeTask(associationId, jhsId)
  const settings = useHomeTaskSettings(jhsId)
  const { downloadAttachment } = useCandidateAttachments(candidateId)
  const [viewing, setViewing] = useState<number | null>(null)
  const [briefOpen, setBriefOpen] = useState(false)

  const files = useMemo(() => (task?.items ?? []).filter((i) => i.kind === 'file' && i.attachment), [task])
  const links = useMemo(() => (task?.items ?? []).filter((i) => i.kind === 'link' && i.url), [task])
  const viewerFiles = files.map((i) => i.attachment!) as ViewerFile[]

  if (isPending) {
    return (
      <div className="space-y-3 p-6" aria-busy="true">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-14 w-full rounded-lg" />
        <Skeleton className="h-14 w-full rounded-lg" />
      </div>
    )
  }
  if (!task) return <p className="p-6 font-inter text-[13px] text-text-tertiary">There’s no home task for this stage.</p>

  return (
    <div className="space-y-5 p-6">
      <div>
        <div className={LABEL}>Home task</div>
        <p className="mt-1 font-inter text-[13px] text-text-secondary">{statusText(task)}</p>
      </div>

      {(files.length > 0 || links.length > 0) && (
        <ul className="space-y-2">
          {files.map((item, i) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => setViewing(i)}
                className="gio-pressable flex w-full items-center gap-3 rounded-xl border border-[#E7E8EE] bg-white px-3 py-2.5 text-left hover:bg-[#FBFAF7]"
              >
                <FileTypeTile file={item.attachment!} size={32} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-inter text-[13px] font-medium text-text-primary">{item.attachment!.file_name}</span>
                  {item.added_by && <span className="block font-inter text-[11.5px] text-text-tertiary">Added by the team</span>}
                </span>
              </button>
            </li>
          ))}
          {links.map((item) => (
            <li key={item.id}>
              <a
                href={item.url!}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 rounded-xl border border-[#E7E8EE] bg-white px-3 py-2.5 hover:bg-[#FBFAF7]"
              >
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F1ECFE] text-virgilio-purple">
                  <Link2 className="h-4 w-4" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-inter text-[13px] font-medium text-text-primary">{item.label || item.url}</span>
                  {item.label && <span className="block truncate font-inter text-[11.5px] text-text-tertiary">{item.url}</span>}
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}

      {task.note && (
        <div>
          <div className={LABEL}>Their note</div>
          <p className="mt-1.5 whitespace-pre-wrap font-inter text-[13px] leading-[1.6] text-text-secondary">{task.note}</p>
        </div>
      )}

      {settings.data?.brief && (
        <Collapsible open={briefOpen} onOpenChange={setBriefOpen}>
          <CollapsibleTrigger className="flex items-center gap-1.5 font-inter text-[12.5px] font-medium text-text-secondary hover:text-text-primary">
            <ChevronDown className="gio-disclosure-chevron h-4 w-4" data-state={briefOpen ? 'open' : 'closed'} aria-hidden />
            The brief they were given
          </CollapsibleTrigger>
          <CollapsibleContent>
            <SafeHtml content={settings.data.brief} className="mt-2 font-inter text-[13px] leading-[1.6] text-text-secondary [&_a]:text-virgilio-purple [&_a]:underline [&_li]:ml-5 [&_ol]:list-decimal [&_p]:mt-2 [&_ul]:list-disc" />
          </CollapsibleContent>
        </Collapsible>
      )}

      <CandidateFileViewer
        files={viewerFiles}
        index={viewing}
        onIndex={setViewing}
        onClose={() => setViewing(null)}
        onDownload={(a) => downloadAttachment(a.id, a.file_name)}
      />
    </div>
  )
}

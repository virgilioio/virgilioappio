/**
 * The client dossier's Home task section (2026-12-17): what the candidate
 * handed in for each home-task stage on this job that the team shows to the
 * client. Files open in the dossier's own viewer; links open in a new tab.
 */
import { ClipboardCheck, Link2 } from 'lucide-react'

import { PublicFilesCard, type PublicFile } from '@/components/public/PublicFiles'

export interface PublicHomeTask {
  id: string
  stage_name: string
  handed_in_at: string
  late: boolean
  note: string | null
  files: PublicFile[]
  links: Array<{ id: string; url: string; label: string | null }>
}

const HEADING: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  fontFamily: 'Inter, sans-serif',
  fontSize: 10,
  fontWeight: 600,
  textTransform: 'uppercase',
  letterSpacing: '0.1em',
  color: '#8B8F9E',
  margin: 0,
}

function day(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

export function PublicHomeTasks({ tasks }: { tasks: PublicHomeTask[] | undefined }) {
  if (!tasks?.length) return null
  return (
    <>
      {tasks.map((t) => (
        <section key={t.id} style={{ background: '#fff', border: '1px solid #E7E8EE', borderRadius: 14, padding: 16, marginBottom: 14 }}>
          <p style={HEADING}>
            <ClipboardCheck size={11} /> Home task
          </p>
          <div className="font-poppins" style={{ marginTop: 8, fontSize: 14, fontWeight: 600, color: '#1F2230', letterSpacing: '-0.02em' }}>
            {t.stage_name}
          </div>
          <div className="font-inter" style={{ marginTop: 2, fontSize: 11.5, color: '#8B8F9E' }}>
            Handed in {day(t.handed_in_at)}
            {t.late ? ' · after the deadline' : ''}
          </div>
          {t.note && (
            <p className="font-inter" style={{ margin: '10px 0 0', fontSize: 12.5, lineHeight: 1.55, color: '#3A3D48', whiteSpace: 'pre-wrap' }}>
              {t.note}
            </p>
          )}
          {t.links.length > 0 && (
            <ul style={{ listStyle: 'none', padding: 0, margin: '10px 0 0', display: 'grid', gap: 6 }}>
              {t.links.map((l) => (
                <li key={l.id} className="font-inter" style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, fontSize: 12.5 }}>
                  <Link2 size={14} color="#8B8F9E" style={{ flexShrink: 0 }} aria-hidden />
                  <a
                    href={l.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: '#6F3FF5', textDecoration: 'underline', textUnderlineOffset: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                  >
                    {l.label || l.url}
                  </a>
                </li>
              ))}
            </ul>
          )}
          {t.files.length > 0 && (
            <div style={{ marginTop: 8 }}>
              <PublicFilesCard files={t.files} bare />
            </div>
          )}
        </section>
      ))}
    </>
  )
}

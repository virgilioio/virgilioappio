import { ArrowUpRight, GraduationCap } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Loadable } from '@/components/ui/loadable';
import { Skeleton } from '@/components/ui/skeleton';
import {
  academyJoiningUrl,
  academySetup,
  academySetupUpdated,
  type AcademyHireView,
} from '@/lib/academyHire';

/**
 * The hired profile's Onboarding tab (2026-12-14, Gio Academy docs/ia-v2.md 4.9): one
 * card, "Setup in Gio Academy". The ATS's own checklist moved to Gio Academy as the
 * joiner's setup plan; this card says where that plan stands ("4 of 7 done · next: Create
 * Virgilio email", the work email, when they signed in) with Open in Gio Academy, and
 * until the hire is sent, "Send to Gio Academy to start their setup". A client's job has
 * no plan here. Nothing is edited on this side.
 */
interface OnboardingTabProps {
  view: AcademyHireView | null | undefined;
  loading?: boolean;
  firstName?: string;
  startDate?: string | null;
  onSend?: () => void;
  sending?: boolean;
}

const BORDER = '#E7E8EE';
const LINE = '#F1F0EC';

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2 border-b last:border-b-0" style={{ borderColor: LINE }}>
      <span className="font-inter uppercase shrink-0" style={{ fontSize: 10.5, letterSpacing: '0.06em', color: '#8B8F9E' }}>
        {label}
      </span>
      <span className="font-inter text-right min-w-0 truncate" style={{ fontSize: 12.5, color: '#1F2230' }}>
        {value}
      </span>
    </div>
  );
}

function fmtDay(iso?: string | null) {
  if (!iso) return null;
  try {
    return format(parseISO(iso), 'MMM d, yyyy');
  } catch {
    return null;
  }
}

export function OnboardingTab({ view, loading, firstName, startDate, onSend, sending }: OnboardingTabProps) {
  const name = firstName || 'The hire';
  const setup = academySetup(view);
  const updated = academySetupUpdated(view);
  const internal = view?.internal === true;
  const sent = !!view?.sentAt;
  const failing = sent && !view?.deliveredAt && !view?.joinedAt && !!view?.lastError;

  let subtitle: string;
  if (loading || !view) subtitle = '';
  else if (!internal) subtitle = 'For Virgilio’s own hires';
  else if (!sent) subtitle = 'Not sent yet';
  else if (failing) subtitle = 'Couldn’t reach Gio Academy yet · retrying';
  else if (setup?.allDone) subtitle = `All ${setup.total} setup items done`;
  else if (setup) subtitle = `${setup.done} of ${setup.total} setup items done`;
  else if (view.joinedAt) subtitle = 'In Gio Academy · no setup plan yet';
  else subtitle = 'Sent · Gio Academy is setting up their record';

  const skeleton = (
    <div className="px-5 py-4 space-y-3">
      <Skeleton className="h-3 w-56" />
      <Skeleton className="h-1.5 w-full" />
      <Skeleton className="h-3 w-40" />
      <Skeleton className="h-3 w-48" />
    </div>
  );

  return (
    <section className="bg-white rounded-[14px] border" style={{ borderColor: BORDER }}>
      <header className="flex items-start justify-between gap-3 px-5 py-4 border-b flex-wrap" style={{ borderColor: LINE }}>
        <div className="min-w-0">
          <h3 className="font-poppins font-semibold text-[#0d0d09]" style={{ fontSize: 15, letterSpacing: '-0.02em' }}>
            Setup in Gio Academy
          </h3>
          <p className="font-inter mt-0.5 min-h-[18px]" style={{ fontSize: 12, color: '#5A6072' }}>
            {subtitle}
          </p>
        </div>
        {internal && sent && (
          <Button variant="secondary" size="sm" icon={ArrowUpRight} asChild>
            <a href={academyJoiningUrl()} target="_blank" rel="noopener noreferrer">
              Open in Gio Academy
            </a>
          </Button>
        )}
        {internal && !sent && onSend && (
          <Button variant="primary" size="sm" icon={GraduationCap} onClick={onSend} loading={sending}>
            Send to Gio Academy
          </Button>
        )}
      </header>

      <Loadable loading={!!loading || !view} skeleton={skeleton}>
        {!view ? null : !internal ? (
          <p className="font-inter px-5 py-4" style={{ fontSize: 12.5, color: '#5A6072', lineHeight: 1.5 }}>
            Gio Academy sets up Virgilio’s own hires. This job is a client’s, so there is no setup plan here.
          </p>
        ) : !sent ? (
          <p className="font-inter px-5 py-4" style={{ fontSize: 12.5, color: '#5A6072', lineHeight: 1.5 }}>
            {onSend
              ? `Send ${name} to Gio Academy to start their setup: Gio Academy sets up their record and the plan of what Virgilio does before they start.`
              : `An admin or the job’s Recruiter sends ${name} to Gio Academy, which sets up their record and the plan of what Virgilio does before they start.`}
          </p>
        ) : (
          <div className="px-5 pt-4 pb-2">
            {setup && (
              <div className="mb-3">
                <div className="h-1.5 w-full rounded-full overflow-hidden" style={{ backgroundColor: '#ECEAE2' }}>
                  <span
                    className="gio-progress-fill block h-full w-full rounded-full"
                    style={{ backgroundColor: setup.allDone ? '#12B886' : '#0d0d09', transform: `scaleX(${setup.total ? setup.done / setup.total : 0})` }}
                  />
                </div>
                <p className="font-inter mt-2 min-h-[18px]" style={{ fontSize: 12.5, color: '#1F2230' }}>
                  {setup.allDone
                    ? 'Nothing left for Virgilio to do before they start.'
                    : setup.next
                      ? <><span style={{ color: '#5A6072' }}>Next:</span> {setup.next}</>
                      : null}
                </p>
              </div>
            )}
            <Row label="Sent" value={fmtDay(view.sentAt) ?? '—'} />
            <Row label="Work email" value={view.academyEmail ?? <span style={{ color: '#8B8F9E' }}>Not created yet</span>} />
            <Row
              label="Signed in"
              value={
                view.joinedAt
                  ? `${fmtDay(view.joinedAt)}${view.employeeCode ? ` · ${view.employeeCode}` : ''}`
                  : <span style={{ color: '#8B8F9E' }}>Not yet</span>
              }
            />
            {startDate && <Row label="Starts" value={fmtDay(startDate) ?? startDate} />}
            <p className="font-inter pt-2 pb-1 min-h-[18px]" style={{ fontSize: 11, color: '#8B8F9E' }}>
              {updated ?? (setup ? '' : 'Gio Academy says where the plan stands as it changes.')}
            </p>
          </div>
        )}
      </Loadable>
    </section>
  );
}

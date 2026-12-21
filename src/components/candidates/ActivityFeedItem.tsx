import { formatDistanceToNow } from 'date-fns';
import { Paperclip, Zap } from 'lucide-react';
import { Activity } from '@/hooks/useActivityFeed';
import { activityMetaFor, ACTIVITY_TONES, isAutomated, isSlackActivity } from '@/lib/activityRegistry';
import { scheduledWhen } from '@/lib/scheduledEmails';
import { SLACK_EVENT, TRIGGER_LABEL, type SlackEvent, type SlackTrigger } from '@/lib/slack';
import { ActivityEmailCard } from './ActivityEmailCard';

interface ActivityFeedItemProps {
  activity: Activity;
  isLast?: boolean;
  onEmailAction?: (emailLogId: string, mode: 'reply' | 'forward') => void | Promise<void>;
}

/** Plain lines — for the system's facts. */
function DetailLines({ lines }: { lines: (string | null | undefined)[] }) {
  const visible = lines.filter(Boolean) as string[];
  if (visible.length === 0) return null;
  return (
    <div className="mt-1.5 font-inter text-[11.5px] leading-[1.5] text-[#5A6072]">
      {visible.map((line, i) => (
        <div key={i}>{line}</div>
      ))}
    </div>
  );
}

/** Bordered card — for someone's words. */
function BodyBlock({ children }: { children: React.ReactNode }) {
  return (
    <div className="mt-2 rounded-[8px] border border-[#E7E8EE] bg-white px-3 py-2.5 font-inter text-[12.5px] leading-[1.55] text-[#1F2230] break-words">
      {children}
    </div>
  );
}

export function ActivityFeedItem({ activity, isLast, onEmailAction }: ActivityFeedItemProps) {
  const meta = activityMetaFor(activity);
  const Icon = meta.icon;
  const tone = ACTIVITY_TONES[meta.tone];

  // A Slack message (2026-10-28): by Gio, or by whoever pressed Send now,
  // Remind, Request scorecard or Send again.
  const slack = isSlackActivity(activity) ? (activity.metadata?.slack ?? {}) : null;
  const automated = !slack && isAutomated(activity);
  const automation = activity.automation || null;

  /**
   * The public dossier is an anonymous token link: we know the address we sent it
   * to, not the human who clicked. The actor string never pretends otherwise.
   */
  const sharedDossier = activity.activity_type.startsWith('client_dossier_');

  // A signer outside the team (the candidate signing in Gio Sign) is named by the database.
  const externalActor = activity.metadata?.external_actor && activity.metadata?.author_name

  const person = `${activity.author_first_name || ''} ${activity.author_last_name || ''}`.trim();
  // Done by Gio Helper, the Chrome side panel, for whoever asked it (2026-12-21).
  const viaHelper = activity.metadata?.via === 'gio_helper';
  const baseAuthor = slack
    ? person || 'Gio'
    : sharedDossier
    ? 'via the shared dossier'
    : externalActor
    ? String(activity.metadata?.author_name)
    : automated
    ? 'Gio'
    : (activity.author_first_name || activity.author_last_name)
      ? `${activity.author_first_name || ''} ${activity.author_last_name || ''}`.trim()
      : activity.metadata?.author_name
        || activity.author_email?.split('@')[0]
        || 'System';
  const helperFor = activity.author_first_name || person || activity.author_email?.split('@')[0] || '';
  const authorName = viaHelper && !slack && !sharedDossier && !externalActor && !automated
    ? (helperFor ? `Gio Helper for ${helperFor}` : 'Gio Helper')
    : baseAuthor;

  const md = activity.metadata || {};
  const email = activity.email || null;

  // ---- Title ------------------------------------------------------------
  let title: string = activity.title;
  const slackEvent = slack ? SLACK_EVENT[activity.metadata?.slack_event as SlackEvent] : null;
  if (slack) {
    title = slack.status === 'failed'
      ? 'Slack message didn’t go out'
      : slackEvent?.repeats ? 'Slack reminder sent' : 'Sent to Slack';
  } else if (email) {
    title = email.subject;
  } else if (activity.activity_type === 'candidate_stage_changed' && md.to_stage) {
    title = md.from_stage ? `${md.from_stage} → ${md.to_stage}` : `Moved to ${md.to_stage}`;
  }

  // ---- Detail lines (system facts) --------------------------------------
  const detailLines: (string | null)[] = [];
  if (slack) {
    detailLines.push(slack.automation_name || slackEvent?.when || null);
    if (activity.description) detailLines.push(activity.description);
  } else if (activity.activity_type === 'candidate_stage_changed') {
    if (md.job_title) detailLines.push(md.job_title);
  } else if (email) {
    // The card carries the participants; nothing to repeat here.
  } else if (activity.activity_type === 'candidate_email_scheduled') {
    // A scheduled email (2026-11-08): when it goes out, or why it won't, then the subject.
    const at = typeof md.scheduled_for === 'string' ? scheduledWhen(md.scheduled_for) : null;
    if (md.state === 'cancelled') {
      const why = md.cancel_reason === 'restored'
        ? `Cancelled when ${md.candidate_name || 'the candidate'} was restored`
        : `Cancelled${md.cancelled_by_name ? ` by ${md.cancelled_by_name}` : ''}`;
      detailLines.push(at ? `${why}. It was to go out ${at}.` : `${why}.`);
    } else if (md.state === 'failed') {
      detailLines.push(at ? `It was to go out ${at}.` : null);
    } else if (at) {
      detailLines.push(`Goes out ${at}`);
    }
    if (md.subject || activity.description) detailLines.push(`Subject: ${md.subject || activity.description}`);
  } else if (activity.activity_type === 'interview_rescheduled') {
    if (md.previous_time || md.new_time) {
      detailLines.push([md.previous_time, md.new_time].filter(Boolean).join(' → '));
    }
    if (activity.description) detailLines.push(activity.description);
  } else if (activity.description) {
    detailLines.push(activity.description);
  }

  // ---- Quoted content (someone's words) ---------------------------------
  const quoted: string | null =
    activity.activity_type === 'candidate_note_added'
      ? (md.note || md.content || activity.description || null)
      : activity.activity_type === 'candidate_stage_changed'
        ? (md.note || null)
        : sharedDossier
          ? (md.note || null)
        : activity.activity_type === 'scorecard_submitted'
          ? (md.feedback || md.summary || null)
          : null;

  const when = formatDistanceToNow(new Date(activity.created_at), { addSuffix: true });

  return (
    <div className={`relative flex gap-[14px] ${isLast ? 'pb-0' : 'pb-[18px]'}`}>
      {!isLast && (
        <div className="absolute left-[13px] top-[30px] bottom-0 w-px bg-[#E7E8EE]" />
      )}

      <div
        className="relative z-[1] flex h-7 w-7 shrink-0 items-center justify-center rounded-full"
        style={{ backgroundColor: tone.bg, color: tone.fg }}
      >
        <Icon size={13} strokeWidth={2.25} />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="font-inter text-[13px] font-medium text-[#1F2230] break-words">
            {title}
          </span>
          <span className="font-inter text-[11px] text-[#8B8F9E]">
            · {authorName} · {when}
          </span>
          {slack && TRIGGER_LABEL[slack.trigger as SlackTrigger] && (
            <span className="inline-flex items-center rounded-full bg-[#F1F0EC] px-[7px] py-[2px] font-inter text-[10.5px] font-semibold text-[#5A6072]">
              {TRIGGER_LABEL[slack.trigger as SlackTrigger]}
            </span>
          )}
          {automated && (
            <span
              className="inline-flex items-center gap-1 font-inter text-[10.5px] font-semibold"
              style={{
                backgroundColor: '#FEF3C7',
                color: '#8A5306',
                borderRadius: 999,
                padding: '2px 7px 2px 5px',
              }}
            >
              <Zap size={9} />
              {automation?.name ? `Automated · ${automation.name}` : 'Automated'}
            </span>
          )}
        </div>

        {automation?.step && (
          <div className="mt-0.5 font-inter text-[11px] text-[#8B8F9E]">{automation.step}</div>
        )}

        <DetailLines lines={detailLines} />

        {sharedDossier && Array.isArray(md.reasons) && md.reasons.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {(md.reasons as string[]).map((reason) => (
              <span
                key={reason}
                className="inline-flex items-center rounded-[5px] bg-[#F1F0EC] px-[7px] py-[2px] font-inter text-[10.5px] font-medium text-[#5A6072]"
              >
                {reason}
              </span>
            ))}
          </div>
        )}

        {quoted && <BodyBlock>{quoted}</BodyBlock>}

        {email && <ActivityEmailCard email={email} onAction={onEmailAction} />}

        {activity.activity_type === 'candidate_attachment_uploaded' && md.file_name && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-[6px] border border-[#E7E8EE] bg-white px-2 py-1 font-inter text-[11px] text-[#5A6072]">
              <Paperclip size={10} />
              {md.file_name}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

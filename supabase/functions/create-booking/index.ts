
// UTF-8 safe base64 — raw btoa() throws on characters above U+00FF
// (e.g. candidate names like "Abović"), which broke ICS generation.
function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { startInterval } from '../_shared/bookingSlots.ts';
import {
  candidateEventText,
  candidateInviteHtml,
  cleanFiles,
  inviteSubject,
  noteHtml,
  reminderApplies,
  type CandidateInvite,
} from '../_shared/interviewInvite.ts';
import { esc } from '../_shared/atsEmail.ts';
import {
  customerInvite,
  customerLabel,
  customerZone,
  interviewerEventText,
  type BookingCustomer,
} from '../_shared/customerInvite.ts';
import { customersFrom, customersOn, outsiders } from '../_shared/bookingPeople.ts';
import { createClient } from 'jsr:@supabase/supabase-js@2';

/** The interviewer's active teammate behind this request's own sign-in, or null (a public booking). */
async function signedInTeammate(supabase: any, req: Request, bookingConfigId: string): Promise<{ id: string; name: string } | null> {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (!token) return null;
  const { data, error } = await supabase.auth.getUser(token);
  const id = data?.user?.id;
  if (error || !id) return null;
  const { data: host } = await supabase
    .from('booking_configurations').select('user_id').eq('id', bookingConfigId).maybeSingle();
  if (!host?.user_id) return null;
  const { data: seats } = await supabase
    .from('members')
    .select('user_id, tenant_id')
    .in('user_id', [id, host.user_id])
    .eq('user_status', 'active');
  const workspaces = (who: string) => (seats ?? []).filter((m: any) => m.user_id === who).map((m: any) => m.tenant_id);
  const theirs = new Set(workspaces(host.user_id));
  if (!workspaces(id).some((w: string) => w && theirs.has(w))) return null;
  const { data: p } = await supabase.from('profiles').select('first_name, last_name').eq('user_id', id).maybeSingle();
  return { id, name: [p?.first_name, p?.last_name].filter(Boolean).join(' ').trim() };
}

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface DayConfig { enabled: boolean; start: string; end: string }
type WeeklySchedule = Record<string, DayConfig>;

function getWallClockInTz(date: Date, tz: string): { dayName: string; minutesFromMidnight: number } {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false,
  });
  const parts = fmt.formatToParts(date);
  const weekday = parts.find(p => p.type === 'weekday')?.value || '';
  let hour = parseInt(parts.find(p => p.type === 'hour')?.value || '0', 10);
  const minute = parseInt(parts.find(p => p.type === 'minute')?.value || '0', 10);
  if (hour === 24) hour = 0;
  const dayMap: Record<string, string> = {
    Sun: 'sunday', Mon: 'monday', Tue: 'tuesday', Wed: 'wednesday',
    Thu: 'thursday', Fri: 'friday', Sat: 'saturday',
  };
  return { dayName: dayMap[weekday] || weekday.toLowerCase(), minutesFromMidnight: hour * 60 + minute };
}

function parseHHMM(s: string): number {
  const [h, m] = s.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

interface ValidationParams {
  scheduledStart: Date;
  scheduledEnd: Date;
  effectiveTimezone: string;
  effectiveSchedule: WeeklySchedule;
  effectiveBuffer: number;
  effectiveMinNotice: number;
  effectiveMaxDays: number;
  effectiveDuration: number;
  /** 15, 30 or 60 when the link offers times on that grid; null for back to back. */
  effectiveInterval?: number | null;
}

function validateRequestedSlot(p: ValidationParams): { ok: true } | { ok: false; code: string; message: string } {
  const { scheduledStart, scheduledEnd, effectiveTimezone, effectiveSchedule,
    effectiveBuffer, effectiveMinNotice, effectiveMaxDays, effectiveDuration, effectiveInterval } = p;

  if (isNaN(scheduledStart.getTime()) || isNaN(scheduledEnd.getTime())) {
    return { ok: false, code: 'SLOT_INVALID', message: 'Invalid scheduled_start or scheduled_end.' };
  }

  const actualDurationMin = (scheduledEnd.getTime() - scheduledStart.getTime()) / 60000;
  if (Math.abs(actualDurationMin - effectiveDuration) > 1) {
    return { ok: false, code: 'SLOT_DURATION_MISMATCH',
      message: `Slot duration (${actualDurationMin}min) does not match event duration (${effectiveDuration}min).` };
  }

  const now = new Date();
  const minStart = new Date(now.getTime() + effectiveMinNotice * 60 * 60 * 1000);
  if (scheduledStart < minStart) {
    return { ok: false, code: 'SLOT_TOO_SOON',
      message: `Bookings require at least ${effectiveMinNotice} hours notice.` };
  }

  const maxStart = new Date(now.getTime() + effectiveMaxDays * 24 * 60 * 60 * 1000);
  if (scheduledStart > maxStart) {
    return { ok: false, code: 'SLOT_TOO_FAR',
      message: `Bookings cannot be scheduled more than ${effectiveMaxDays} days ahead.` };
  }

  const { dayName, minutesFromMidnight: startMin } = getWallClockInTz(scheduledStart, effectiveTimezone);
  const dayConfig = effectiveSchedule?.[dayName];
  if (!dayConfig || !dayConfig.enabled) {
    return { ok: false, code: 'SLOT_OUTSIDE_SCHEDULE',
      message: `The host is not available on ${dayName}.` };
  }

  const dayStart = parseHHMM(dayConfig.start);
  const dayEnd = parseHHMM(dayConfig.end);
  const endTzInfo = getWallClockInTz(scheduledEnd, effectiveTimezone);
  const endMin = endTzInfo.dayName === dayName ? endTzInfo.minutesFromMidnight : dayEnd + 1;

  if (startMin < dayStart || endMin > dayEnd) {
    return { ok: false, code: 'SLOT_OUTSIDE_SCHEDULE',
      message: `Slot is outside the host's working hours (${dayConfig.start}–${dayConfig.end} ${effectiveTimezone}).` };
  }

  // On a grid, a time is valid when it falls on it (counted from midnight, as offered).
  if (effectiveInterval) {
    if (startMin % effectiveInterval !== 0) {
      return { ok: false, code: 'SLOT_NOT_ALIGNED',
        message: `Slot does not align with the available time grid.` };
    }
    return { ok: true };
  }

  const stride = effectiveDuration + (effectiveBuffer || 0);
  if (stride > 0) {
    const offset = startMin - dayStart;
    if (offset % stride !== 0) {
      return { ok: false, code: 'SLOT_NOT_ALIGNED',
        message: `Slot does not align with the available time grid.` };
    }
  }

  return { ok: true };
}

async function getFreshCalendarAccessToken(supabase: any, userId: string) {
  const { data: calendarIdentity, error: identityError } = await supabase
    .from('calendar_identities')
    .select('*')
    .eq('user_id', userId)
    .eq('is_active', true)
    .maybeSingle();

  if (identityError || !calendarIdentity) {
    return {
      accessToken: null,
      calendarIdentity: null,
      errorCode: 'calendar_identity_missing',
      errorMessage: 'Google Calendar is not connected.',
    };
  }

  const expiresAt = new Date(calendarIdentity.token_expires_at);
  if (calendarIdentity.access_token && !Number.isNaN(expiresAt.getTime()) && expiresAt > new Date()) {
    return { accessToken: calendarIdentity.access_token, calendarIdentity };
  }

  const { data: decryptedToken, error: decryptError } = await supabase.rpc('decrypt_refresh_token', {
    encrypted_token: calendarIdentity.encrypted_refresh_token,
  });

  if (decryptError || !decryptedToken) {
    const errorMessage = 'Failed to refresh Google Calendar token';
    await supabase
      .from('calendar_identities')
      .update({ sync_status: 'expired', sync_error_message: errorMessage })
      .eq('id', calendarIdentity.id);
    return {
      accessToken: null,
      calendarIdentity,
      errorCode: 'calendar_token_decrypt_failed',
      errorMessage,
    };
  }

  const tokenRefreshResponse = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: Deno.env.get('GOOGLE_CLIENT_ID') ?? '',
      client_secret: Deno.env.get('GOOGLE_CLIENT_SECRET') ?? '',
      refresh_token: decryptedToken,
      grant_type: 'refresh_token',
    }),
  });

  if (!tokenRefreshResponse.ok) {
    const body = await tokenRefreshResponse.text();
    const errorMessage = body.includes('invalid_grant')
      ? 'Google access was revoked or expired. Please reconnect Google Workspace.'
      : `Token refresh failed: ${tokenRefreshResponse.status}`;
    console.error('[create-booking] Token refresh failed:', body);
    await supabase
      .from('calendar_identities')
      .update({ sync_status: 'expired', sync_error_message: errorMessage })
      .eq('id', calendarIdentity.id);
    return {
      accessToken: null,
      calendarIdentity,
      errorCode: 'calendar_token_refresh_failed',
      errorMessage,
    };
  }

  const refreshData = await tokenRefreshResponse.json();
  const accessToken = refreshData.access_token as string;
  const tokenExpiresAt = new Date(Date.now() + Number(refreshData.expires_in ?? 3600) * 1000).toISOString();
  await supabase
    .from('calendar_identities')
    .update({
      access_token: accessToken,
      token_expires_at: tokenExpiresAt,
      sync_status: 'healthy',
      sync_error_message: null,
      last_sync_at: new Date().toISOString(),
    })
    .eq('id', calendarIdentity.id);

  return {
    accessToken,
    calendarIdentity: {
      ...calendarIdentity,
      access_token: accessToken,
      token_expires_at: tokenExpiresAt,
      sync_status: 'healthy',
      sync_error_message: null,
    },
  };
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Defensive parse: surface clear 400 (with logs) instead of an unhandled SyntaxError
    let payload: any;
    try {
      payload = await req.json();
    } catch (parseErr) {
      console.error(
        '[create-booking] Invalid/empty JSON body. content-length=',
        req.headers.get('content-length'),
        'content-type=',
        req.headers.get('content-type'),
        'err=',
        (parseErr as Error)?.message,
      );
      return new Response(JSON.stringify({ error: 'Empty or invalid request body' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const {
      booking_config_id,
      booking_config_ids = null, // Group booking: array of config IDs (AND mode)
      candidate_name,
      candidate_email: rawCandidateEmail,
      candidate_phone,
      candidate_timezone,
      scheduled_start,
      scheduled_end,
      notes,
      send_invitation = true, // Default to true for backward compatibility
      // Internal booking context (optional)
      job_id,
      candidate_id,
      job_candidate_association_id,
      job_hiring_stage_id,
      booked_by_user_id,
      // Event type for slot validation overrides
      event_type_id = null,
      // Meeting location preferences
      meeting_type_preference = 'google_meet', // 'google_meet' or 'custom'
      custom_meeting_location = null,
      // Per-booking custom event title override (takes priority over config default)
      custom_event_title = null,
      // Guest emails for additional attendees
      guest_emails: rawGuestEmails = [],
      // Reschedule support: cancel old booking atomically
      reschedule_booking_id = null,
      reschedule_token = null,
    } = payload;

    // '' when Gio has no email for them: a teammate can still book it, with only the
    // interviewers invited (2026-12-29). Everything below reads '' as "nobody to email".
    const candidate_email = String(rawCandidateEmail ?? '').trim();

    // Sanitize guest emails: valid, lowercase, deduped, max 10
    const GUEST_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const typedGuests: string[] = Array.from(new Set(
      (Array.isArray(rawGuestEmails) ? rawGuestEmails : [])
        .filter((g: unknown) => typeof g === 'string')
        .map((g: string) => g.trim().toLowerCase())
        .filter((g: string) => g.length <= 255 && GUEST_RE.test(g) && g !== candidate_email.toLowerCase())
    )).slice(0, 10);

    // Validate custom location if specified
    if (meeting_type_preference === 'custom' && (!custom_meeting_location || custom_meeting_location.trim() === '')) {
      return new Response(JSON.stringify({
        error: 'Custom meeting location is required when meeting type is set to custom',
      }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log('[create-booking] Creating booking', candidate_email ? '' : '(no candidate email)');

    // The Schedule Interview sheet's own options (2026-12-28). This function is open to
    // the public booking page, so they count only for a signed-in, active teammate:
    // anyone else could otherwise send their own subject and files from our mailboxes.
    const teammate = 'invitation' in payload || !candidate_email ? await signedInTeammate(supabase, req, booking_config_ids?.[0] ?? booking_config_id) : null;
    const invitation = teammate && payload.invitation && typeof payload.invitation === 'object' ? payload.invitation : null;
    if (!candidate_email && (send_invitation || !teammate)) {
      return new Response(JSON.stringify({ error: 'Add an email address to send the invite.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    // Clashes are for the interviewers only: they name someone's calendar event.
    const clashNote: string = invitation && typeof invitation.clash === 'string' ? invitation.clash.trim().slice(0, 500) : '';
    const inviteFiles = invitation ? cleanFiles(invitation.files) : [];
    const withScorecardLink = invitation?.scorecard_link !== false;
    const withNoteTaker = invitation?.note_taker !== false;
    const wantsReminder = invitation?.reminder === true;
    // Whose note it is: a teammate's, unless they're moving an interview the candidate booked.
    const noteFrom: string | null = invitation && invitation.note_is_candidates !== true ? teammate?.name || 'the hiring team' : null;

    // The customer's people (2026-12-28): the sheet names saved contacts, as interviewers
    // or guests. A candidate who moves their own interview keeps everyone who was on it.
    let customers: BookingCustomer[] = [];
    let carriedGuests: string[] = [];
    if (invitation) {
      try {
        customers = await customersFrom(supabase, invitation.customers, job_id);
      } catch (peopleErr) {
        return new Response(JSON.stringify({ error: (peopleErr as Error).message }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
    } else if (reschedule_booking_id && reschedule_token) {
      const [people, { data: before }] = await Promise.all([
        customersOn(supabase, reschedule_booking_id),
        supabase.from('scheduled_bookings').select('guest_emails').eq('id', reschedule_booking_id).maybeSingle(),
      ]);
      customers = people;
      if (!typedGuests.length) carriedGuests = (before?.guest_emails ?? []).map((g: string) => g.toLowerCase());
    }
    const candidateAddress = candidate_email.toLowerCase();
    customers = customers.filter((c) => c.email !== candidateAddress);
    const customerEmails = new Set(customers.map((c) => c.email));
    // Guests who aren't saved contacts, then everyone (the booking lists them all, so
    // cancelling and rescheduling reach them).
    const otherGuests = [...typedGuests, ...carriedGuests].filter((g) => !customerEmails.has(g) && g !== candidateAddress);
    const guest_emails: string[] = Array.from(new Set([...otherGuests, ...customerEmails]));
    const customerInterviewers = customers.filter((c) => c.role === 'interviewer');

    // VALIDATION: Always resolve and use the correct association ID based on candidate_id + job_id
    let validatedAssociationId = job_candidate_association_id;

    if (job_id && candidate_id) {
      const { data: correctAssociation } = await supabase
        .from('job_candidate_associations')
        .select('id')
        .eq('job_id', job_id)
        .eq('candidate_id', candidate_id)
        .eq('status', 'active')
        .maybeSingle();

      if (correctAssociation) {
        if (job_candidate_association_id && job_candidate_association_id !== correctAssociation.id) {
          console.error(
            `[create-booking] CRITICAL: Association mismatch! ` +
            `Passed: ${job_candidate_association_id}, Correct: ${correctAssociation.id}. ` +
            `Candidate: ${candidate_id}, Job: ${job_id}. Using correct association.`
          );
        }
        validatedAssociationId = correctAssociation.id;
      } else {
        console.warn(
          `[create-booking] No active association found for candidate ${candidate_id} / job ${job_id}. ` +
          `Using passed association ${job_candidate_association_id || 'null'}`
        );
      }
    }

    // ==========================================================
    // CONTEXT INFERENCE: if we know the candidate but no pipeline
    // stage was passed, infer job + stage when it is unambiguous
    // (exactly one active association with a current stage).
    // ==========================================================
    let effectiveJobId = job_id;
    let effectiveStageId = job_hiring_stage_id;

    if (candidate_id && !effectiveStageId) {
      const { data: activeAssociations } = await supabase
        .from('job_candidate_associations')
        .select('id, job_id, current_stage_id')
        .eq('candidate_id', candidate_id)
        .eq('status', 'active');

      const associationCount = activeAssociations?.length || 0;

      if (associationCount === 1 && activeAssociations![0].current_stage_id) {
        const sole = activeAssociations![0];
        effectiveJobId = sole.job_id;
        effectiveStageId = sole.current_stage_id;
        validatedAssociationId = sole.id;
        console.log('[create-booking] Inferred pipeline context from sole active association', {
          candidate_id,
          job_id: effectiveJobId,
          job_hiring_stage_id: effectiveStageId,
        });
      } else {
        console.log('[create-booking] No unambiguous pipeline context to infer', {
          candidate_id,
          association_count: associationCount,
        });
      }
    }

    // Fetch stage name and job title if this is an internal booking
    let stageName = 'Interview';
    let jobTitle = '';
    let isJobSpecificBooking = false;

    if (effectiveStageId) {
      isJobSpecificBooking = true;
      const { data: stageData } = await supabase
        .from('job_hiring_stages')
        .select('custom_stage_name, stage:job_stages(stage_name)')
        .eq('id', effectiveStageId)
        .single();

      // A stage renamed in the job's plan goes by that name, as on every screen.
      stageName = stageData?.custom_stage_name || stageData?.stage?.stage_name || stageName;
    }

    if (effectiveJobId) {
      isJobSpecificBooking = true;
      const { data: jobData } = await supabase
        .from('jobs')
        .select('title')
        .eq('id', effectiveJobId)
        .single();
      
      if (jobData?.title) {
        jobTitle = ` - ${jobData.title}`;
      }
    }


    // ==========================================================
    // GROUP BOOKING resolution: when booking_config_ids is passed,
    // validate every config is active and pick a deterministic primary.
    // ==========================================================
    const isGroupBooking = Array.isArray(booking_config_ids) && booking_config_ids.length > 1;
    let groupConfigs: any[] = [];
    let groupAttendeeProfiles: Array<{ user_id: string; email: string; first_name: string; last_name: string }> = [];
    let primaryBookingConfigId: string = booking_config_id;

    if (isGroupBooking) {
      const { data: gConfigs, error: gErr } = await supabase
        .from('booking_configurations')
        .select('*')
        .in('id', booking_config_ids)
        .eq('is_active', true);

      if (gErr || !gConfigs || gConfigs.length !== booking_config_ids.length) {
        console.error('[create-booking] Group config lookup failed or incomplete:', gErr, 'expected', booking_config_ids.length, 'got', gConfigs?.length);
        return new Response(JSON.stringify({
          error: 'One or more interviewer booking configurations are unavailable.',
        }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      groupConfigs = gConfigs;
      // Deterministic primary: first id in the array passed by the client
      primaryBookingConfigId = booking_config_ids[0];

      const userIds = groupConfigs.map(c => c.user_id);
      const { data: profilesData } = await supabase
        .from('profiles')
        .select('user_id, email, first_name, last_name')
        .in('user_id', userIds);
      groupAttendeeProfiles = (profilesData || []) as any;

      console.log('[create-booking] Group booking with', groupConfigs.length, 'interviewers. Primary:', primaryBookingConfigId);
    }

    // Load PRIMARY booking config (single-host or group primary)
    const { data: config, error: configError } = await supabase
      .from('booking_configurations')
      .select('*')
      .eq('id', primaryBookingConfigId)
      .eq('is_active', true)
      .single();

    if (configError || !config) {
      console.error('[create-booking] Config error:', configError);
      return new Response(JSON.stringify({
        error: 'Booking configuration not found',
      }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ============================================================
    // SLOT VALIDATION — authoritative server-side guard.
    // Bypassed only for internal scheduling (recruiter manually books).
    // ============================================================
    const isInternalScheduling = !!booked_by_user_id;
    // The event type the booker picked: its rules validate the slot, and on a
    // general link its name (or custom title) names the meeting (2026-10-13).
    let eventType: any = null;
    if (event_type_id && !isGroupBooking) {
      const { data: et } = await supabase
        .from('booking_event_types')
        .select('*')
        .eq('id', event_type_id)
        .eq('booking_config_id', booking_config_id)
        .eq('is_active', true)
        .maybeSingle();
      eventType = et;
      if (!eventType) {
        console.warn('[create-booking] event_type_id provided but not found/active:', event_type_id);
      }
    }
    if (!isInternalScheduling) {

      const effectiveTimezone = eventType?.timezone || config.timezone;
      const effectiveSchedule = (eventType?.weekly_schedule || config.weekly_schedule) as WeeklySchedule;
      const effectiveBuffer = eventType?.buffer_time_minutes ?? config.buffer_time_minutes ?? 0;
      const effectiveMinNotice = eventType?.min_notice_hours ?? config.min_notice_hours ?? 24;
      const effectiveMaxDays = eventType?.max_days_ahead ?? config.max_days_ahead ?? 30;
      const effectiveDuration = eventType?.duration_minutes ?? config.duration_minutes;
      // An event type's start times win when set (0 = back to back); otherwise the link's.
      const effectiveInterval = startInterval(
        eventType?.start_interval_minutes !== undefined && eventType?.start_interval_minutes !== null
          ? eventType.start_interval_minutes
          : config.start_interval_minutes,
      );

      const validation = validateRequestedSlot({
        scheduledStart: new Date(scheduled_start),
        scheduledEnd: new Date(scheduled_end),
        effectiveTimezone,
        effectiveSchedule,
        effectiveBuffer,
        effectiveMinNotice,
        effectiveMaxDays,
        effectiveDuration,
        effectiveInterval,
      });

      if (!validation.ok) {
        console.warn('[create-booking] Slot validation rejected:', validation.code, validation.message, {
          scheduled_start, scheduled_end, effectiveTimezone, effectiveDuration,
          effectiveBuffer, effectiveMinNotice, effectiveMaxDays,
          event_type_id, booking_config_id,
        });
        return new Response(JSON.stringify({
          error: validation.message,
          code: validation.code,
        }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      console.log('[create-booking] Slot validated against', eventType ? 'event type' : 'config', 'rules.');
    } else {
      console.log('[create-booking] Internal scheduling — skipping slot validation.');
    }

    // Fetch profile separately
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('user_id, first_name, last_name, email')
      .eq('user_id', config.user_id)
      .single();

    if (profileError || !profile) {
      console.error('[create-booking] Profile error:', profileError);
      return new Response(JSON.stringify({
        error: 'Interviewer profile not found',
      }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ==========================================================
    // TITLE and wording (2026-10-13). Interviews are scheduled from jobs;
    // general booking links book meetings. A meeting is named by the event type
    // the booker picked: its custom title when one was set on purpose, otherwise
    // "{event type name} · {booker's name}". The title is never taken from the
    // public request, and it is stored on the booking for later emails.
    // ==========================================================
    const isMeeting = !isJobSpecificBooking && !isInternalScheduling;
    const kind = isMeeting ? 'meeting' : 'interview';
    const Kind = isMeeting ? 'Meeting' : 'Interview';
    const fillTitle = (t: string) => t.replace(/{candidate_name}/g, candidate_name);
    let priorTitle: string | null = null;
    if (reschedule_booking_id && isMeeting && !eventType) {
      const { data: prior } = await supabase
        .from('scheduled_bookings')
        .select('event_title')
        .eq('id', reschedule_booking_id)
        .maybeSingle();
      priorTitle = prior?.event_title || null;
    }
    const teamNames = isGroupBooking
      ? [`${profile.first_name} ${profile.last_name}`, ...groupAttendeeProfiles
          .filter(p => p.user_id !== config.user_id)
          .map(p => `${p.first_name} ${p.last_name}`)]
      : [`${profile.first_name} ${profile.last_name}`];
    // Who the candidate meets: the team, then the customer's interviewers.
    const hostNames = [...teamNames, ...customerInterviewers.map((c) => c.name)];
    // Anyone from outside reads the shared calendar event, so it leaves out the
    // candidate's contact details and our own links (the interviewers' emails keep them).
    const outsideGuests = isMeeting ? new Set<string>() : await outsiders(supabase, guest_emails, config.user_id);
    let interviewTitle: string;
    if (isJobSpecificBooking) {
      interviewTitle = `${stageName} with ${candidate_name}${jobTitle}`;
    } else if (isInternalScheduling) {
      // A recruiter scheduling from a profile can still name it.
      interviewTitle = fillTitle(custom_event_title || config.custom_event_title || 'Interview with {candidate_name}');
    } else {
      const customTitle = (eventType?.custom_event_title || '').trim();
      const typeName = (eventType?.title || '').trim();
      const configTitle = (config.custom_event_title || '').trim();
      interviewTitle = customTitle
        ? fillTitle(customTitle)
        : typeName
          ? `${typeName} · ${candidate_name}`
          : priorTitle
            ? priorTitle
            : configTitle
              ? fillTitle(configTitle)
              : `Meeting with ${hostNames.join(' & ')} · ${candidate_name}`;
    }
    // What the emails call it: the stage and job for a job interview, the title otherwise.
    const headline = isJobSpecificBooking ? `${stageName}${jobTitle}` : interviewTitle;
    const headlineWithName = isJobSpecificBooking ? `${stageName} with ${candidate_name}${jobTitle}` : interviewTitle;
    const durationMinutes = Math.max(1, Math.round((new Date(scheduled_end).getTime() - new Date(scheduled_start).getTime()) / 60000));
    console.log('[create-booking] Title:', interviewTitle, '(meeting:', isMeeting, ', event type:', eventType?.id || null, ')');

    // Resolve booker email (recruiter who manually scheduled). Included as
    // attendee on the interviewer event so they see the meeting on their own calendar.
    let bookerEmail: string | null = null;
    if (booked_by_user_id) {
      const { data: bookerProfile } = await supabase
        .from('profiles')
        .select('email')
        .eq('user_id', booked_by_user_id)
        .maybeSingle();
      const candidateEmail = bookerProfile?.email?.toLowerCase() || null;
      const interviewerEmails = new Set<string>([
        profile.email.toLowerCase(),
        ...groupAttendeeProfiles.map(p => p.email?.toLowerCase()).filter(Boolean) as string[],
      ]);
      if (candidateEmail && !interviewerEmails.has(candidateEmail)) {
        bookerEmail = bookerProfile!.email;
      }
    }

    // Fetch and refresh calendar token if needed. Public booking links must not
    // create ATS-only phantom bookings when Google access is revoked.
    let calendarSyncError: { code: string; message: string } | null = null;
    const tokenResult = await getFreshCalendarAccessToken(supabase, config.user_id);
    let accessToken: string | null = tokenResult.accessToken;
    let calendarIdentity: any = tokenResult.calendarIdentity;

    if (!accessToken || !calendarIdentity) {
      calendarSyncError = {
        code: tokenResult.errorCode || 'calendar_unavailable',
        message: tokenResult.errorMessage || 'Google Calendar is not connected. Please reconnect Google Workspace.',
      };

      if (!isInternalScheduling) {
        return new Response(JSON.stringify({
          error: 'This booking calendar is temporarily unavailable. Please contact the recruiter.',
          code: calendarSyncError.code,
          details: calendarSyncError.message,
        }), {
          status: 409,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      console.warn('[create-booking] Proceeding without calendar integration for internal scheduling:', calendarSyncError);
    }

    // If rescheduling, cancel the old booking first
    let rescheduledFromStart: string | null = null;
    if (reschedule_booking_id) {
      console.log('[create-booking] Rescheduling: cancelling old booking', reschedule_booking_id);

      // Validate token if provided (public reschedule)
      if (reschedule_token) {
        const { data: tokenData } = await supabase
          .from('booking_link_tokens')
          .select('candidate_id, jhs_id')
          .eq('token', reschedule_token)
          .gt('expires_at', new Date().toISOString())
          .maybeSingle();

        if (!tokenData) {
          return new Response(JSON.stringify({ error: 'Invalid or expired reschedule token' }), {
            status: 403,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
      }

      // Fetch old booking
      const { data: oldBooking } = await supabase
        .from('scheduled_bookings')
        .select('id, google_event_id, candidate_google_event_id, interviewer_id, status, scheduled_start')
        .eq('id', reschedule_booking_id)
        .eq('status', 'confirmed')
        .maybeSingle();

      rescheduledFromStart = oldBooking?.scheduled_start ?? null;

      if (oldBooking) {
        // Delete old Google Calendar events if they exist
        if (oldBooking.google_event_id && accessToken) {
          try {
            await fetch(
              `https://www.googleapis.com/calendar/v3/calendars/primary/events/${oldBooking.google_event_id}`,
              { method: 'DELETE', headers: { Authorization: `Bearer ${accessToken}` } }
            );
            if (oldBooking.candidate_google_event_id) {
              await fetch(
                `https://www.googleapis.com/calendar/v3/calendars/primary/events/${oldBooking.candidate_google_event_id}`,
                { method: 'DELETE', headers: { Authorization: `Bearer ${accessToken}` } }
              );
            }
            console.log('[create-booking] Old calendar events deleted');
          } catch (calErr) {
            console.error('[create-booking] Error deleting old calendar events:', calErr);
          }
        }

        // Mark old booking as cancelled
        await supabase
          .from('scheduled_bookings')
          .update({
            status: 'cancelled',
            cancelled_at: new Date().toISOString(),
            cancellation_reason: 'Rescheduled by candidate',
          })
          .eq('id', reschedule_booking_id);

        console.log('[create-booking] Old booking cancelled for reschedule');
      }
    }

    // Check if slot is still available across ALL involved configs (group-aware).
    // Strict overlap (existing_start < new_end AND existing_end > new_start). Back-to-back is OK.
    // For internal scheduling (recruiter books manually) this is advisory only — overbooking is allowed.
    const conflictConfigIds = isGroupBooking ? booking_config_ids : [booking_config_id];
    const { data: conflictingBookings } = await supabase
      .from('scheduled_bookings')
      .select('id, booking_config_id')
      .in('booking_config_id', conflictConfigIds)
      .eq('status', 'confirmed')
      .lt('scheduled_start', scheduled_end)
      .gt('scheduled_end', scheduled_start)
      .limit(5);

    if (conflictingBookings && conflictingBookings.length > 0) {
      if (isInternalScheduling) {
        console.warn(
          '[create-booking] Internal scheduling over existing booking(s) — allowed. Overlapping ids:',
          conflictingBookings.map((b: any) => b.id).join(', '),
        );
      } else {
        return new Response(JSON.stringify({
          error: 'This time slot is no longer available. Please select another time.',
        }), {
          status: 409,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
    }


    // Create Google Calendar events (two separate events approach)
    let googleEventId = null;
    let candidateGoogleEventId = null;
    let googleMeetLink = null;

    // Construct candidate profile URL for scorecard submission
    const frontendUrl = Deno.env.get('FRONTEND_URL') || 'https://app.gogio.io';
    const candidateProfileUrl = (effectiveJobId && candidate_id) 
      ? `${frontendUrl}/jobs/${effectiveJobId}?candidate=${candidate_id}`
      : null;

    // Generate unique transcript ingest code (8 alphanumeric chars)
    // Only generate for job-specific bookings (not simple/generic bookings)
    const generateIngestCode = (): string => {
      const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
      let code = '';
      for (let i = 0; i < 8; i++) {
        code += chars.charAt(Math.floor(Math.random() * chars.length));
      }
      return code;
    };
    
    // Simple bookings (Calendly-like) don't get transcript ingest, nor does an interview
    // scheduled with the note-taker switched off: without the address Gio neither waits
    // for a recap nor looks for the meeting in Fireflies (interview_notes_lookup_sweep).
    const usesNoteTaker = isJobSpecificBooking && withNoteTaker;
    const transcriptIngestCode = usesNoteTaker ? generateIngestCode() : null;
    const transcriptIngestEmail = usesNoteTaker ? `int_${transcriptIngestCode}@ingest.gogio.io` : null;
    console.log('[create-booking] Transcript ingest:', transcriptIngestEmail ?? 'disabled');
    const scorecardUrl = withScorecardLink ? candidateProfileUrl : null;
    // Google's own "email me 24 hours before" is only for the calendar's owner. When the
    // sheet decides about reminders, Gio sends them (interview-reminders), never both.
    const googleReminders = {
      useDefault: false,
      overrides: [
        ...(invitation ? [] : [{ method: 'email', minutes: 24 * 60 }]),
        { method: 'popup', minutes: 30 },
      ],
    };

    if (!accessToken || !calendarIdentity) {
      console.warn('[create-booking] No interviewer OAuth token or calendar identity — skipping Google Calendar event creation. Ingest email will NOT be on the invite. accessToken present:', !!accessToken, 'calendarIdentity present:', !!calendarIdentity);
    }

    if (accessToken && calendarIdentity) {
      try {
        // 1. Create interviewer's calendar event (always created)
        console.log('[create-booking] Creating interviewer\'s Google Calendar event...');

        const interviewerEventResponse = await fetch(
          'https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1',
          {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              summary: interviewTitle,
              description: interviewerEventText({
                isMeeting,
                candidateName: candidate_name,
                candidateEmail: candidate_email,
                candidatePhone: candidate_phone,
                notes,
                location: meeting_type_preference === 'custom' ? custom_meeting_location : null,
                scorecardUrl,
                transcriptEmail: transcriptIngestEmail,
                shared: outsideGuests.size > 0,
              }),
              start: {
                dateTime: scheduled_start,
                timeZone: config.timezone,
              },
              end: {
                dateTime: scheduled_end,
                timeZone: config.timezone,
              },
              attendees: [
                { email: profile.email }, // Primary interviewer
                // Additional group interviewers (excluding primary)
                ...(isGroupBooking
                  ? groupAttendeeProfiles
                      .filter(p => p.email && p.email !== profile.email)
                      .map(p => ({ email: p.email }))
                  : []),
                // Only add transcript ingest for job-specific bookings
                ...(transcriptIngestEmail ? [{ email: transcriptIngestEmail, responseStatus: 'accepted' }] : []),
                // Add guest emails as attendees
                ...(guest_emails || []).map((ge: string) => ({ email: ge })),
                // Booker (recruiter who manually scheduled), so it shows on their calendar
                ...(bookerEmail ? [{ email: bookerEmail, responseStatus: 'accepted' }] : []),
              ],
              conferenceData: meeting_type_preference === 'google_meet' ? {
                createRequest: {
                  requestId: crypto.randomUUID(),
                  conferenceSolutionKey: { type: 'hangoutsMeet' },
                },
              } : undefined,
              reminders: googleReminders,
            }),
          }
        );

        if (!interviewerEventResponse.ok) {
          const errorText = await interviewerEventResponse.text();
          console.error('[create-booking] Interviewer calendar event creation failed:', interviewerEventResponse.status, errorText);
          calendarSyncError = {
            code: 'calendar_event_creation_failed',
            message: `Calendar event creation failed: ${interviewerEventResponse.status}`,
          };
          
          await supabase
            .from('calendar_identities')
            .update({ 
              sync_status: 'error', 
              sync_error_message: `Calendar event creation failed: ${interviewerEventResponse.status}`,
            })
            .eq('id', calendarIdentity.id);

          console.warn('[create-booking] Proceeding with booking creation without calendar event');
        } else {
        const interviewerEventData = await interviewerEventResponse.json();
          googleEventId = interviewerEventData.id;
          googleMeetLink = interviewerEventData.hangoutLink || interviewerEventData.conferenceData?.entryPoints?.[0]?.uri || null;
          const conferenceData = interviewerEventData.conferenceData; // Capture full conference data for candidate event
          
          console.log('[create-booking] Interviewer calendar event created successfully:', googleEventId);

          // Re-assert ingest attendee acceptance via PATCH (Google sometimes downgrades responseStatus on insert)
          if (transcriptIngestEmail && googleEventId) {
            try {
              const patchResponse = await fetch(
                `https://www.googleapis.com/calendar/v3/calendars/primary/events/${googleEventId}?sendUpdates=externalOnly`,
                {
                  method: 'PATCH',
                  headers: {
                    'Authorization': `Bearer ${accessToken}`,
                    'Content-Type': 'application/json',
                  },
                  body: JSON.stringify({
                    attendees: [
                      { email: profile.email },
                      ...(isGroupBooking
                        ? groupAttendeeProfiles
                            .filter(p => p.email && p.email !== profile.email)
                            .map(p => ({ email: p.email }))
                        : []),
                      { email: transcriptIngestEmail, responseStatus: 'accepted' },
                      ...(guest_emails || []).map((ge: string) => ({ email: ge })),
                      ...(bookerEmail ? [{ email: bookerEmail, responseStatus: 'accepted' }] : []),
                    ],
                  }),
                }
              );
              if (!patchResponse.ok) {
                const patchErr = await patchResponse.text();
                console.warn('[create-booking] Ingest acceptance PATCH failed:', patchResponse.status, patchErr);
              } else {
                console.log('[create-booking] Re-asserted ingest email acceptance via PATCH');
              }
            } catch (patchEx) {
              console.warn('[create-booking] Ingest acceptance PATCH threw:', patchEx);
            }
          }

          await supabase
            .from('calendar_identities')
            .update({ 
              sync_status: 'healthy',
              sync_error_message: null,
              last_sync_at: new Date().toISOString(),
            })
            .eq('id', calendarIdentity.id);

          // 2. Create candidate's calendar event (only if send_invitation is true)
          if (send_invitation && googleMeetLink) {
            try {
              console.log('[create-booking] Creating candidate\'s Google Calendar event...');

              const candidateEventResponse = await fetch(
                'https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1',
                {
                  method: 'POST',
                  headers: {
                    'Authorization': `Bearer ${accessToken}`,
                    'Content-Type': 'application/json',
                  },
                  body: JSON.stringify({
                    summary: interviewTitle,
                    description: candidateEventText({
                      hosts: hostNames,
                      isMeeting,
                      place: { kind: 'meet', url: googleMeetLink },
                      note: notes,
                    }),
                    start: {
                      dateTime: scheduled_start,
                      timeZone: candidate_timezone,
                    },
                    end: {
                      dateTime: scheduled_end,
                      timeZone: candidate_timezone,
                    },
                    attendees: [
                      { email: candidate_email }, // Only candidate
                    ],
                    reminders: googleReminders,
                    ...(conferenceData && { conferenceData }), // Attach Google Meet to candidate's event
                  }),
                }
              );

              if (!candidateEventResponse.ok) {
                const errorText = await candidateEventResponse.text();
                console.error('[create-booking] Candidate calendar event creation failed:', candidateEventResponse.status, errorText);
                calendarSyncError = {
                  code: 'candidate_calendar_event_creation_failed',
                  message: `Candidate calendar event creation failed: ${candidateEventResponse.status}`,
                };
              } else {
                const candidateEventData = await candidateEventResponse.json();
                candidateGoogleEventId = candidateEventData.id;
                console.log('[create-booking] Candidate calendar event created successfully:', candidateGoogleEventId);
              }
            } catch (error) {
              console.error('[create-booking] Error creating candidate calendar event:', error);
              calendarSyncError = {
                code: 'candidate_calendar_event_creation_error',
                message: error instanceof Error ? error.message : 'Candidate calendar event creation failed',
              };
            }
          } else {
            console.log('[create-booking] Skipping candidate calendar event (send_invitation=false or no Meet link)');
          }
        }
      } catch (error) {
        console.error('[create-booking] Google Calendar integration error:', error);
        calendarSyncError = {
          code: 'calendar_integration_error',
          message: error instanceof Error ? error.message : 'Google Calendar integration failed',
        };
      }
    } else {
      console.log('[create-booking] No calendar integration available, proceeding without calendar event');
    }

    if (!isInternalScheduling && !googleEventId) {
      return new Response(JSON.stringify({
        error: 'This booking calendar is temporarily unavailable. Please contact the recruiter.',
        code: calendarSyncError?.code || 'calendar_event_missing',
        details: calendarSyncError?.message || 'Google Calendar event could not be created.',
      }), {
        status: 409,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Generate unique ICS UID
    const bookingId = crypto.randomUUID();
    const icsUid = `booking-${bookingId}@gogio.io`;

    // Insert booking with all Phase 4 fields and two-event support
    const { data: booking, error: insertError } = await supabase
      .from('scheduled_bookings')
      .insert({
        id: bookingId,
        booking_config_id: primaryBookingConfigId,
        interviewer_id: config.user_id,
        organization_id: config.organization_id,
        candidate_name,
        candidate_email,
        candidate_phone,
        candidate_timezone,
        scheduled_start,
        scheduled_end,
        duration_minutes: durationMinutes,
        event_title: interviewTitle,
        event_type_id: eventType?.id ?? null,
        meeting_location: meeting_type_preference === 'google_meet' 
          ? (googleMeetLink || config.meeting_location) 
          : custom_meeting_location,
        meeting_type: meeting_type_preference,
        ics_uid: icsUid,
        notes,
        google_event_id: googleEventId, // Interviewer's event
        candidate_google_event_id: candidateGoogleEventId, // Candidate's event (null if not sent)
        google_meet_link: googleMeetLink,
        status: 'confirmed',
        // Confirmation tracking
        interviewer_confirmation_status: 'pending',
        candidate_confirmation_status: send_invitation ? 'pending' : null,
        candidate_confirmed_at: send_invitation ? new Date().toISOString() : null,
        // Internal booking context (using validated association ID)
        candidate_id: candidate_id || null,
        job_id: effectiveJobId || null,
        job_candidate_association_id: validatedAssociationId || null,
        job_hiring_stage_id: effectiveStageId || null,
        booked_by: booked_by_user_id || null,
        // Transcript ingest
        transcript_ingest_code: transcriptIngestCode,
        transcript_ingest_email: transcriptIngestEmail,
        // Guest emails
        guest_emails: guest_emails && guest_emails.length > 0 ? guest_emails : [],
        sync_errors: calendarSyncError ? [{
          at: new Date().toISOString(),
          source: 'create-booking',
          code: calendarSyncError.code,
          message: calendarSyncError.message,
        }] : [],
      })
      .select()
      .single();

    if (insertError) throw insertError;

    console.log('[create-booking] Booking created successfully:', booking.id);

    // Insert group attendees (one row per interviewer including primary)
    if (isGroupBooking && groupConfigs.length > 0) {
      const attendeeRows = groupConfigs.map((c: any) => ({
        booking_id: booking.id,
        user_id: c.user_id,
        role: 'interviewer' as const,
      }));
      const { error: attendeesError } = await supabase
        .from('scheduled_booking_attendees')
        .insert(attendeeRows);
      if (attendeesError) {
        console.error('[create-booking] Failed to insert group attendees:', attendeesError);
      } else {
        console.log('[create-booking] Inserted', attendeeRows.length, 'group attendees');
      }
    }

    if (customers.length > 0) {
      const { error: customersError } = await supabase
        .from('scheduled_booking_contacts')
        .insert(customers.map((c) => ({ booking_id: booking.id, ...c })));
      if (customersError) console.error('[create-booking] Failed to record the customer\'s people:', customersError);
    }

    // The day-before reminder (interview-reminders sends it, from the booking as it is
    // then). A candidate who reschedules from their link keeps the one they had.
    try {
      let reminder = wantsReminder ? { to_candidate: !!send_invitation } : null;
      if (!reminder && !invitation && reschedule_booking_id) {
        const { data: prior } = await supabase
          .from('interview_reminders')
          .select('to_candidate')
          .eq('booking_id', reschedule_booking_id)
          .maybeSingle();
        reminder = prior ?? null;
      }
      if (reminder && reminderApplies(scheduled_start)) {
        const { error: reminderError } = await supabase
          .from('interview_reminders')
          .insert({ booking_id: bookingId, to_candidate: reminder.to_candidate });
        if (reminderError) throw reminderError;
      }
    } catch (reminderErr) {
      console.error('[create-booking] Failed to queue the reminder:', reminderErr);
    }

    // Generate ICS file content
    const formatDateForICS = (date: Date): string => {
      return date.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    };

    const escapeICSText = (text: string): string => {
      return text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
    };

    // Helper: format names list as "Alice, Bob & Carol"
    const formatNamesList = (names: string[]): string => {
      const filtered = names.filter(Boolean);
      if (filtered.length === 0) return '';
      if (filtered.length === 1) return filtered[0];
      if (filtered.length === 2) return `${filtered[0]} & ${filtered[1]}`;
      return `${filtered.slice(0, -1).join(', ')} & ${filtered[filtered.length - 1]}`;
    };


    // Internal ICS (interviewers + guests). Only include candidate if send_invitation is true.
    const icsAttendees = [
      ...(send_invitation 
        ? [`ATTENDEE;CN=${escapeICSText(candidate_name)};RSVP=TRUE:mailto:${candidate_email}`]
        : []),
      ...(isGroupBooking
        ? groupAttendeeProfiles
            .filter(p => p.user_id !== profile.user_id && p.email)
            .map(p => `ATTENDEE;CN=${escapeICSText(`${p.first_name} ${p.last_name}`)};RSVP=TRUE:mailto:${p.email}`)
        : []),
      ...(guest_emails || []).map((ge: string) => `ATTENDEE;RSVP=TRUE:mailto:${ge}`),
    ].join('\r\n');
    const icsAttendeesLine = icsAttendees ? icsAttendees + '\r\n' : '';

    // Candidate-scoped ICS: never exposes the internal attendee list
    const candidateIcsAttendeesLine =
      `ATTENDEE;CN=${escapeICSText(candidate_name)};RSVP=TRUE:mailto:${candidate_email}` + '\r\n';

    const buildIcs = (attendeesLine: string) => [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//GoGio//Interview Scheduler//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:REQUEST',
      'BEGIN:VEVENT',
      `UID:${icsUid}`,
      `DTSTAMP:${formatDateForICS(new Date())}`,
      `DTSTART:${formatDateForICS(new Date(scheduled_start))}`,
      `DTEND:${formatDateForICS(new Date(scheduled_end))}`,
      `SUMMARY:${escapeICSText(interviewTitle)}`,
      `DESCRIPTION:${escapeICSText(`Scheduled via Gio ATS\n\n${isMeeting || noteFrom ? 'Notes' : 'Candidate Notes'}:\n${notes || 'None'}`)}`,
      `LOCATION:${escapeICSText(
        meeting_type_preference === 'google_meet' 
          ? (googleMeetLink || config.meeting_location || '') 
          : (custom_meeting_location || '')
      )}`,
      `ORGANIZER;CN=${escapeICSText(`${profile.first_name} ${profile.last_name}`)}:mailto:${profile.email}`,
      attendeesLine,
      'STATUS:CONFIRMED',
      'SEQUENCE:0',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const internalIcsBase64 = utf8ToBase64(buildIcs(icsAttendeesLine));
    const candidateIcsBase64 = utf8ToBase64(buildIcs(candidateIcsAttendeesLine));
    // Google already delivers the real invite for the candidate's own event —
    // attaching another ICS would show up as a second, duplicate invitation.
    const candidateNeedsIcs = !candidateGoogleEventId;


    // Send confirmation email to candidate (only if send_invitation is true)
    let candidateEmailFailed = false;
    const customersFailed: string[] = [];
    if (send_invitation) {
      try {
        // The same builder draws the sheet's Preview (_shared/interviewInvite.ts).
        const place: CandidateInvite['place'] = googleMeetLink
          ? { kind: 'meet', url: googleMeetLink }
          : custom_meeting_location || config.meeting_location
            ? { kind: 'text', text: custom_meeting_location || config.meeting_location }
            : null;
        const invite: CandidateInvite = {
          candidateName: candidate_name,
          headline,
          isMeeting,
          hosts: hostNames,
          start: scheduled_start,
          timeZone: candidate_timezone,
          minutes: durationMinutes,
          place,
          note: notes,
          noteFrom,
          googleInvite: !candidateNeedsIcs,
        };
        const attachments = [
          ...inviteFiles,
          ...(candidateNeedsIcs
            ? [{ filename: `${kind}.ics`, content: candidateIcsBase64, content_type: 'text/calendar' }]
            : []),
        ];

        const { error: sendError } = await supabase.functions.invoke('send-user-email', {
          body: {
            from_email: profile.email,
            to: [candidate_email],
            subject: inviteSubject(invite, invitation?.subject),
            body_html: candidateInviteHtml(invite),
            ...(attachments.length ? { attachments } : {}),
          },
        });
        if (sendError) throw sendError;

        console.log('[create-booking] Candidate confirmation email sent');
      } catch (emailError) {
        candidateEmailFailed = true;
        console.error('[create-booking] Failed to send candidate email:', emailError);
      }
    } else {
      console.log('[create-booking] Skipping candidate email (send_invitation=false)');
    }

    // Send notification email to interviewer(s)
    try {
      const { createEmailTemplate, formatEmailList } = await import('../_shared/emailTemplate.ts');
      const formattedDateInterviewer = new Date(scheduled_start).toLocaleString('en-US', { 
        weekday: 'long', 
        year: 'numeric', 
        month: 'long', 
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        timeZone: config.timezone,
      });

      const candidateDetails = [
        `<strong>Name:</strong> ${candidate_name}`,
        candidate_email
          ? `<strong>Email:</strong> <a href="mailto:${candidate_email}">${candidate_email}</a>`
          : '<strong>Email:</strong> Not in Gio yet',
      ];

      if (candidate_phone) {
        candidateDetails.push(`<strong>Phone:</strong> ${candidate_phone}`);
      }

      const candidateNotificationNote = send_invitation 
        ? '' 
        : '<p style="margin-top: 16px; padding: 12px; background-color: #fef3c7; border-left: 4px solid: #f59e0b; color: #92400e;"><strong>Note:</strong> ' + (candidate_email
            ? 'The candidate has not been notified yet. You may need to send them the interview details separately.'
            : 'Gio has no email address for the candidate, so they have not been told. Someone needs to give them the interview details.') + '</p>';

      // Build the recipient list. Primary first, then group attendees (de-duped, with email).
      type InterviewerRecipient = { email: string; first_name: string; last_name: string; user_id: string };
      const interviewerRecipients: InterviewerRecipient[] = isGroupBooking
        ? [
            { email: profile.email, first_name: profile.first_name, last_name: profile.last_name, user_id: profile.user_id },
            ...groupAttendeeProfiles
              .filter(p => p.user_id !== profile.user_id && p.email)
              .map(p => ({ email: p.email, first_name: p.first_name, last_name: p.last_name, user_id: p.user_id })),
          ]
        : [{ email: profile.email, first_name: profile.first_name, last_name: profile.last_name, user_id: profile.user_id }];

      for (const recipient of interviewerRecipients) {
        const interviewDetails = [
          `<strong>Date & Time:</strong> ${formattedDateInterviewer}`,
          `<strong>Duration:</strong> ${durationMinutes} minutes`,
        ];

        const coInterviewerNames = [
          ...teamNames.filter(n => n !== `${recipient.first_name} ${recipient.last_name}`),
          ...customerInterviewers.map((c) => esc(customerLabel(c))),
        ];
        if (coInterviewerNames.length > 0) {
          interviewDetails.push(`<strong>${isMeeting ? 'Co-hosts' : 'Co-interviewers'}:</strong> ${formatNamesList(coInterviewerNames)}`);
        }

        if (googleMeetLink) {
          interviewDetails.push(`<strong>Location:</strong> <a href="${googleMeetLink}">Google Meet (Click to Join)</a>`);
        } else if (config.meeting_location) {
          interviewDetails.push(`<strong>Location:</strong> ${config.meeting_location}`);
        }

        const interviewerContent = `
          <p>${isMeeting ? `${candidate_name} booked a meeting with you: <strong>${interviewTitle}</strong>.` : 'A candidate has scheduled an interview with you!'}</p>
          ${candidateNotificationNote}
          <div class="divider"></div>
          <p><strong>${isMeeting ? 'Booked by' : 'Candidate Information'}:</strong></p>
          ${formatEmailList(candidateDetails)}
          <p style="margin-top: 24px;"><strong>${Kind} Details:</strong></p>
          ${formatEmailList(interviewDetails)}
          ${clashNote ? `<p style="margin-top: 24px;"><strong>Clash:</strong><br/>${noteHtml(clashNote)}</p>` : ''}
          ${notes ? `<p style="margin-top: 24px;"><strong>${isMeeting ? 'Notes' : noteFrom ? `${esc(noteFrom)}'s note to ${esc(candidate_name)}` : 'Candidate Notes'}:</strong><br/>${noteHtml(notes)}</p>` : ''}
          ${scorecardUrl ? `
            <div style="margin-top: 24px; padding: 16px; background-color: #f0f9ff; border-left: 4px solid #3b82f6; border-radius: 4px;">
              <p style="margin: 0; color: #1e40af;"><strong>📝 Submit Scorecard:</strong></p>
              <p style="margin: 8px 0 0 0;">
                <a href="${scorecardUrl}" style="color: #2563eb; text-decoration: none; font-weight: 500;">
                  View candidate profile and submit your scorecard →
                </a>
              </p>
            </div>
          ` : ''}
          <p style="margin-top: 24px;">The calendar invite is attached. ${googleEventId ? `This ${kind} has also been added to your Google Calendar.` : ''}</p>
        `;

        const interviewerEmailBody = createEmailTemplate({
          recipientName: recipient.first_name,
          preheaderText: isMeeting ? `${candidate_name} booked ${interviewTitle}` : `New interview scheduled with ${candidate_name}`,
          title: isMeeting ? `New meeting: ${interviewTitle}` : `New interview: ${headlineWithName}`,
          eyebrow: isMeeting ? 'Meeting booked' : 'Interview scheduled',
          product: 'Scheduling',
          content: interviewerContent,
          ctaText: candidateProfileUrl ? 'View the candidate' : 'Open Gio ATS',
          ctaUrl: candidateProfileUrl || `${frontendUrl}/settings`,
        });

        await supabase.functions.invoke('send-user-email', {
          body: {
            from_email: 'noreply@app.gogio.io',
            to: [recipient.email],
            subject: isMeeting ? `New Meeting Booked: ${interviewTitle}` : `New Interview Scheduled: ${headlineWithName}`,
            body_html: interviewerEmailBody,
            attachments: [{
              filename: `${kind}.ics`,
              content: internalIcsBase64,
              content_type: 'text/calendar',
            }],
          },
        });
      }

      console.log('[create-booking] Interviewer notification email(s) sent to', interviewerRecipients.length, 'recipient(s)');
    } catch (emailError) {
      console.error('[create-booking] Failed to send interviewer email:', emailError);
    }

    // The customer's people: their own invite, by name and in their own time zone.
    const ownIcs = (email: string, name?: string) =>
      utf8ToBase64(buildIcs(`ATTENDEE;${name ? `CN=${escapeICSText(name)};` : ''}RSVP=TRUE:mailto:${email}\r\n`));
    for (const c of customers) {
      try {
        const m = customerInvite({
          recipientName: c.name.trim().split(/\s+/)[0] || 'there',
          role: c.role,
          candidateName: candidate_name,
          headline,
          others: hostNames.filter((n) => n !== c.name),
          start: scheduled_start,
          timeZone: customerZone(c.time_zone, candidate_timezone),
          minutes: durationMinutes,
          place: googleMeetLink
            ? { kind: 'meet', url: googleMeetLink }
            : custom_meeting_location || config.meeting_location
              ? { kind: 'text', text: custom_meeting_location || config.meeting_location }
              : null,
          note: notes,
          noteFrom,
        });
        const { error: sendError } = await supabase.functions.invoke('send-user-email', {
          body: {
            to: [c.email],
            subject: m.subject,
            body_html: m.html,
            attachments: [{ filename: `${kind}.ics`, content: ownIcs(c.email, c.name), content_type: 'text/calendar' }],
          },
        });
        if (sendError) throw sendError;
      } catch (customerErr) {
        customersFailed.push(c.name);
        console.error('[create-booking] Failed to email a customer:', customerErr);
      }
    }

    // Send ICS invite emails to the other guests
    if (otherGuests.length > 0) {
      try {
        const { createEmailTemplate, formatEmailList } = await import('../_shared/emailTemplate.ts');

        const formattedDateGuest = new Date(scheduled_start).toLocaleString('en-US', {
          weekday: 'long',
          year: 'numeric',
          month: 'long',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
          timeZone: candidate_timezone,
          // Name the zone: the candidate may be scheduled from another country.
          timeZoneName: 'short',
        });

        const guestMeetingDetails = [
          `<strong>Date & Time:</strong> ${formattedDateGuest}`,
          `<strong>Duration:</strong> ${durationMinutes} minutes`,
          `<strong>${isMeeting ? 'Booked by' : 'Candidate'}:</strong> ${candidate_name}`,
          `<strong>${isMeeting ? 'Host' : 'Interviewer'}:</strong> ${hostNames.map(esc).join(' & ')}`,
        ];

        if (googleMeetLink) {
          guestMeetingDetails.push(`<strong>Join via:</strong> <a href="${googleMeetLink}">Google Meet</a>`);
        } else if (custom_meeting_location) {
          guestMeetingDetails.push(`<strong>Location:</strong> ${custom_meeting_location}`);
        } else if (config.meeting_location) {
          guestMeetingDetails.push(`<strong>Location:</strong> ${config.meeting_location}`);
        }

        const guestEmailContent = `
          <p>You've been invited to ${isMeeting ? 'a meeting' : 'an interview'}${isMeeting ? `: <strong>${interviewTitle}</strong>` : ''}.</p>
          <div class="divider"></div>
          <p><strong>${Kind} Details:</strong></p>
          ${formatEmailList(guestMeetingDetails)}
          ${notes ? `<p style="margin-top: 16px;"><strong>Notes:</strong><br/>${noteHtml(notes)}</p>` : ''}
          <p style="margin-top: 24px;">A calendar invite is attached to this email.</p>
        `;

        for (const guestEmail of new Set(otherGuests)) {
          try {
            const guestEmailBody = createEmailTemplate({
              recipientName: 'there',
              preheaderText: `${Kind} invite for ${formattedDateGuest}`,
              title: `You're invited: ${headline}`,
              eyebrow: `${Kind} invitation`,
              product: 'Scheduling',
              content: guestEmailContent,
            });

            await supabase.functions.invoke('send-user-email', {
              body: {
                to: [guestEmail],
                subject: `${Kind} Invite: ${headlineWithName}`,
                body_html: guestEmailBody,
                attachments: [{
                  filename: `${kind}.ics`,
                  // Outside the team, the calendar file leaves out the candidate's address.
                  content: outsideGuests.has(guestEmail) ? ownIcs(guestEmail) : internalIcsBase64,
                  content_type: 'text/calendar',
                }],
              },
            });
            console.log('[create-booking] Guest email sent to:', guestEmail);
          } catch (guestError) {
            console.error('[create-booking] Failed to send guest email to', guestEmail, ':', guestError);
          }
        }
      } catch (guestSetupError) {
        console.error('[create-booking] Failed to set up guest emails:', guestSetupError);
      }
    }

    // Log activity
    try {
      const isReschedule = !!reschedule_booking_id;
      const activityMetadata: Record<string, any> = {
        booking_id: bookingId,
        candidate_email: candidate_email || null,
        scheduled_start,
        scheduled_end,
      };

      // Add internal booking context to metadata if present
      if (effectiveJobId) activityMetadata.job_id = effectiveJobId;
      if (candidate_id) activityMetadata.candidate_id = candidate_id;
      if (effectiveStageId) activityMetadata.job_hiring_stage_id = effectiveStageId;

      if (isReschedule) {
        activityMetadata.previous_booking_id = reschedule_booking_id;
        activityMetadata.previous_scheduled_start = rescheduledFromStart;
        activityMetadata.rescheduled_by = booked_by_user_id || 'candidate';
      }

      const fmt = (iso: string | null) =>
        iso ? new Date(iso).toLocaleString() : 'the previous time';

      const activityTitle = isMeeting
        ? isReschedule
          ? `Meeting rescheduled by ${candidate_name}: ${interviewTitle}`
          : `Meeting booked by ${candidate_name}: ${interviewTitle}`
        : isReschedule
        ? booked_by_user_id
          ? `Interview rescheduled for ${candidate_name}`
          : `Interview rescheduled by ${candidate_name}`
        : booked_by_user_id
          ? `Interview scheduled for ${candidate_name}`
          : `Interview scheduled with ${candidate_name}`;

      const activityDescription = isMeeting
        ? isReschedule
          ? `${interviewTitle} moved from ${fmt(rescheduledFromStart)} to ${fmt(scheduled_start)}`
          : `${candidate_name} booked ${interviewTitle} for ${new Date(scheduled_start).toLocaleString()}`
        : isReschedule
        ? `Interview moved from ${fmt(rescheduledFromStart)} to ${fmt(scheduled_start)}`
        : `Candidate ${candidate_name} booked an interview for ${new Date(scheduled_start).toLocaleString()}`;

      await supabase.rpc('log_activity', {
        p_user_id: booked_by_user_id || config.user_id,
        p_organization_id: config.organization_id,
        p_activity_type: isReschedule ? 'interview_rescheduled' : 'interview_scheduled',
        p_title: activityTitle,
        p_description: activityDescription,
        p_metadata: activityMetadata,
        p_entity_type: candidate_id ? 'candidate' : null,
        p_entity_id: candidate_id || null,
      });
    } catch (activityError) {
      console.error('[create-booking] Failed to log activity:', activityError);
    }


    return new Response(JSON.stringify({
      success: true,
      booking_id: booking.id,
      ics_uid: icsUid,
      google_event_created: !!googleEventId,
      google_event_id: googleEventId,
      google_meet_link: googleMeetLink,
      event_title: interviewTitle,
      candidate_email_failed: candidateEmailFailed,
      customers_failed: customersFailed,
      warning: googleEventId ? null : 'Booking created but calendar event could not be created',
      confirmation_message: 'Booking confirmed! Check your email for details.',
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error: any) {
    console.error('[create-booking] Error:', error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

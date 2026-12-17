import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { createSecureCorsHeaders, handleSecureCorsPreFlight, withRequestCors } from "../_shared/cors.ts";
import { z } from "npm:zod@3.23.8";

const corsHeaders = createSecureCorsHeaders();

const MAX_ATTACHMENT_SIZE = 10 * 1024 * 1024; // 10MB per attachment
const MAX_TOTAL_SIZE = 25 * 1024 * 1024; // 25MB total (Gmail limit)

const SendEmailSchema = z.object({
  from_email: z.string().email(),
  to: z.array(z.string().email()).min(1),
  cc: z.array(z.string().email()).optional(),
  bcc: z.array(z.string().email()).optional(),
  subject: z.string().min(1).max(998),
  body_text: z.string().optional(),
  body_html: z.string().optional(),
  attachments: z.array(z.object({
    filename: z.string(),
    content: z.string(), // base64
    content_type: z.string(),
  })).optional(),
  candidate_id: z.string().uuid().optional(),
  job_id: z.string().uuid().optional(),
  in_reply_to_message_id: z.string().optional(), // For threading replies
  // Contextual booking link context
  jhs_id: z.string().uuid().optional(), // job_hiring_stage_id for contextual booking links
  association_id: z.string().uuid().optional(), // job_candidate_association_id
});

type SendEmailRequest = z.infer<typeof SendEmailSchema>;

async function refreshAccessToken(supabase: any, identity: any): Promise<string> {
  const { data: decryptedToken, error: decryptError } = await supabase
    .rpc('decrypt_refresh_token', { encrypted_token: identity.refresh_token_encrypted });

  if (decryptError || !decryptedToken) {
    await supabase
      .from('user_mail_identities')
      .update({ sync_status: 'expired', sync_error: 'Failed to refresh Google token' })
      .eq('id', identity.id);
    throw new Error('Failed to decrypt refresh token');
  }

  const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: Deno.env.get('GOOGLE_CLIENT_ID')!,
      client_secret: Deno.env.get('GOOGLE_CLIENT_SECRET')!,
      refresh_token: decryptedToken,
      grant_type: 'refresh_token',
    }),
  });

  if (!tokenResponse.ok) {
    const error = await tokenResponse.text();
    console.error('Token refresh failed:', error);
    await supabase
      .from('user_mail_identities')
      .update({
        sync_status: 'expired',
        sync_error: error.includes('invalid_grant')
          ? 'Google access was revoked or expired. Please reconnect Google Workspace.'
          : `Token refresh failed: ${tokenResponse.status}`,
      })
      .eq('id', identity.id);
    throw new Error('Failed to refresh access token');
  }

  const tokens = await tokenResponse.json();

  // Update the identity with new access token
  await supabase
    .from('user_mail_identities')
    .update({
      access_token: tokens.access_token,
      token_expires_at: new Date(Date.now() + tokens.expires_in * 1000).toISOString(),
      sync_status: 'active',
      sync_error: null,
    })
    .eq('id', identity.id);

  return tokens.access_token;
}

function buildRFC822Email(request: SendEmailRequest, threadId?: string, inReplyTo?: string, references?: string, replyToAddresses?: string[]): string {
  const boundary = `boundary_${Date.now()}_${Math.random().toString(36).substring(7)}`;
  const lines: string[] = [];

  // Headers
  lines.push(`From: ${request.from_email}`);
  lines.push(`To: ${request.to.join(', ')}`);
  if (request.cc?.length) lines.push(`Cc: ${request.cc.join(', ')}`);
  if (request.bcc?.length) lines.push(`Bcc: ${request.bcc.join(', ')}`);
  lines.push(`Subject: ${request.subject}`);
  if (replyToAddresses?.length) {
    lines.push(`Reply-To: ${replyToAddresses.join(', ')}`);
  }
  
  // Add threading headers for replies
  if (inReplyTo) {
    lines.push(`In-Reply-To: ${inReplyTo}`);
  }
  if (references) {
    lines.push(`References: ${references}`);
  }
  
  lines.push(`MIME-Version: 1.0`);
  lines.push(`Content-Type: multipart/mixed; boundary="${boundary}"`);
  lines.push('');

  // Text/HTML parts
  if (request.body_text || request.body_html) {
    const altBoundary = `alt_${boundary}`;
    lines.push(`--${boundary}`);
    lines.push(`Content-Type: multipart/alternative; boundary="${altBoundary}"`);
    lines.push('');

    if (request.body_text) {
      lines.push(`--${altBoundary}`);
      lines.push(`Content-Type: text/plain; charset=UTF-8`);
      lines.push('');
      lines.push(request.body_text);
      lines.push('');
    }

    if (request.body_html) {
      lines.push(`--${altBoundary}`);
      lines.push(`Content-Type: text/html; charset=UTF-8`);
      lines.push('');
      lines.push(request.body_html);
      lines.push('');
    }

    lines.push(`--${altBoundary}--`);
  }

  // Attachments
  if (request.attachments?.length) {
    for (const attachment of request.attachments) {
      lines.push(`--${boundary}`);
      lines.push(`Content-Type: ${attachment.content_type}`);
      lines.push(`Content-Disposition: attachment; filename="${attachment.filename}"`);
      lines.push(`Content-Transfer-Encoding: base64`);
      lines.push('');
      lines.push(attachment.content);
      lines.push('');
    }
  }

  lines.push(`--${boundary}--`);

  return lines.join('\r\n');
}

function base64UrlEncode(str: string): string {
  const encoder = new TextEncoder();
  const data = encoder.encode(str);
  // Encode in chunks — spreading the whole byte array into String.fromCharCode
  // blows the argument/stack limit once attachments push the message past a few
  // tens of KB (RangeError: Maximum call stack size exceeded).
  const CHUNK = 8192;
  let binary = '';
  for (let i = 0; i < data.length; i += CHUNK) {
    binary += String.fromCharCode(...data.subarray(i, i + CHUNK));
  }
  const base64 = btoa(binary);
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}


/**
 * Get or create an ingest email address for reply tracking
 * This is used to Bcc candidate emails so replies are captured via webhook
 */
async function getOrCreateIngestEmail(
  supabase: any,
  candidateId: string,
  jobId: string
): Promise<string | null> {
  // 1. Check if association already has an ingest address
  const { data: association, error } = await supabase
    .from('job_candidate_associations')
    .select('id, email_ingest_code, email_ingest_address')
    .eq('candidate_id', candidateId)
    .eq('job_id', jobId)
    .single();

  if (error || !association) {
    console.log('No job_candidate_association found for reply tracking');
    return null;
  }

  // 2. Return existing address if already set
  if (association.email_ingest_address) {
    return association.email_ingest_address;
  }

  // 3. Generate new 8-character code
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let code = '';
  for (let i = 0; i < 8; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  const ingestEmail = `jc_${code}@ingest.gogio.io`;

  // 4. Save to database
  const { error: updateError } = await supabase
    .from('job_candidate_associations')
    .update({
      email_ingest_code: code,
      email_ingest_address: ingestEmail,
    })
    .eq('id', association.id);

  if (updateError) {
    console.error('Failed to save ingest email:', updateError);
    return null;
  }

  console.log('Created ingest email for reply tracking:', ingestEmail);
  return ingestEmail;
}

/**
 * Encode booking context to a URL-safe base64 string for contextual booking links (legacy fallback)
 */
function encodeBookingContext(context: {
  jobId: string;
  candidateId: string;
  jhsId: string;
  associationId: string;
  candidateName?: string;
  candidateEmail?: string;
  jobTitle?: string;
}): string {
  try {
    const json = JSON.stringify(context);
    // Use base64url encoding (URL-safe) over UTF-8 bytes — btoa alone throws
    // on non-Latin1 characters (e.g. accented candidate names).
    const bytes = new TextEncoder().encode(json);
    let binary = '';
    const CHUNK = 0x8000;
    for (let i = 0; i < bytes.length; i += CHUNK) {
      binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
    }
    return btoa(binary)
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  } catch (e) {
    console.error('Failed to encode booking context:', e);
    return '';
  }
}

/**
 * Generate a short 8-character alphanumeric token
 */
function generateShortToken(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let token = '';
  const array = new Uint8Array(8);
  crypto.getRandomValues(array);
  for (let i = 0; i < 8; i++) {
    token += chars[array[i] % chars.length];
  }
  return token;
}

/**
 * Create or retrieve a short booking token
 * IMPORTANT: This function validates and resolves the correct association_id
 * to prevent data integrity issues from mismatched associations
 */
async function getOrCreateBookingToken(
  supabase: any,
  shortCode: string,
  context: {
    jobId: string;
    candidateId: string;
    jhsId: string;
    associationId: string;
    candidateName?: string;
    candidateEmail?: string;
    jobTitle?: string;
    stageName?: string;
  },
  userId: string
): Promise<string | null> {
  try {
    // VALIDATION: Resolve and validate the correct association ID based on candidate_id + job_id
    let validatedAssociationId = context.associationId;

    if (context.jobId && context.candidateId) {
      const { data: correctAssociation } = await supabase
        .from('job_candidate_associations')
        .select('id')
        .eq('job_id', context.jobId)
        .eq('candidate_id', context.candidateId)
        .eq('status', 'active')
        .maybeSingle();

      if (correctAssociation) {
        if (context.associationId && context.associationId !== correctAssociation.id) {
          console.error(
            `[send-user-email] CRITICAL: Token association mismatch! ` +
            `Passed: ${context.associationId}, Correct: ${correctAssociation.id}. ` +
            `Candidate: ${context.candidateId}, Job: ${context.jobId}. Using correct association.`
          );
        }
        validatedAssociationId = correctAssociation.id;
      } else if (context.associationId) {
        console.warn(
          `[send-user-email] No active association found for candidate ${context.candidateId} / job ${context.jobId}. ` +
          `Using passed association ${context.associationId}`
        );
      }
    }

    // Check for existing valid token using validated association
    const { data: existingToken } = await supabase
      .from('booking_link_tokens')
      .select('token')
      .eq('job_id', context.jobId)
      .eq('candidate_id', context.candidateId)
      .eq('association_id', validatedAssociationId)
      .eq('short_code', shortCode)
      .gt('expires_at', new Date().toISOString())
      .maybeSingle();

    if (existingToken?.token) {
      return existingToken.token;
    }

    // Generate a new unique token
    let token = generateShortToken();
    let attempts = 0;
    const maxAttempts = 5;

    while (attempts < maxAttempts) {
      const { data: collision } = await supabase
        .from('booking_link_tokens')
        .select('token')
        .eq('token', token)
        .maybeSingle();

      if (!collision) break;
      token = generateShortToken();
      attempts++;
    }

    if (attempts >= maxAttempts) {
      console.error('Failed to generate unique token after max attempts');
      return null;
    }

    // Insert the new token with validated association ID
    const { error: insertError } = await supabase
      .from('booking_link_tokens')
      .insert({
        token,
        job_id: context.jobId,
        candidate_id: context.candidateId,
        jhs_id: context.jhsId || null,
        association_id: validatedAssociationId,
        candidate_name: context.candidateName || null,
        candidate_email: context.candidateEmail || null,
        job_title: context.jobTitle || null,
        stage_name: context.stageName || null,
        short_code: shortCode,
        created_by: userId,
      });

    if (insertError) {
      console.error('Failed to insert booking token:', insertError);
      return null;
    }

    return token;
  } catch (e) {
    console.error('Error creating booking token:', e);
    return null;
  }
}

/**
 * Collapse accidental double braces in a template string
 * "Hi {{{{first_name}}}}" -> "Hi {{first_name}}"
 */
function collapseDoubleBraces(template: string): string {
  if (!template) return '';
  
  let result = template;
  let prevResult = '';
  
  // Loop until no changes (handles {{{{{{key}}}}}} etc.)
  while (result !== prevResult) {
    prevResult = result;
    result = result.replace(/\{\{\{\{/g, '{{');
    result = result.replace(/\}\}\}\}/g, '}}');
  }
  
  return result;
}

/**
 * Convert plain text with newlines to proper HTML paragraphs
 * This ensures emails render with proper paragraph breaks
 */
function textToHtml(text: string): string {
  if (!text) return '';
  
  // If already contains HTML paragraph tags, return as-is
  if (/<p[\s>]/i.test(text) || /<br\s*\/?>/i.test(text)) {
    return text;
  }
  
  // Normalize line endings
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  
  // Split by double newlines (paragraphs)
  const paragraphs = normalized.split(/\n\n+/);
  
  return paragraphs
    .map(p => {
      // Replace single newlines within paragraphs with <br>
      const withBreaks = p.trim().replace(/\n/g, '<br>');
      return withBreaks ? `<p>${withBreaks}</p>` : '';
    })
    .filter(Boolean)
    .join('\n');
}

async function replacePlaceholders(
  text: string,
  candidate: any,
  job: any,
  user: any,
  bookingUrl: string | null,
  stageBookingUrl?: string | null,
  context?: { clientName?: string | null; organizationName?: string | null; stageName?: string | null; interviewDatetime?: string | null; interviewDate?: string | null; interviewTime?: string | null; salaryRange?: string | null; assessmentLink?: string | null }
): Promise<string> {
  // Step 1: Collapse any accidental double braces from legacy content
  let result = collapseDoubleBraces(text);
  
  // Step 2: Sanitize HTML entities
  result = result
    .replace(/&nbsp;/g, ' ')
    .replace(/\u00A0/g, ' ');
  
  // Step 3: Build placeholder data map
  const data: Record<string, string> = {};
  
  if (candidate) {
    data['candidate.name'] = candidate.candidate_name || '';
    data['candidate.full_name'] = candidate.candidate_name || '';
    data['candidate.first_name'] = candidate.candidate_name?.split(' ')[0] || '';
    data['candidate.email'] = candidate.email || '';
    data['candidate.phone'] = candidate.phone || '';
    data['candidate.location'] = [candidate.location_city, candidate.location_state, candidate.location_country]
      .filter(Boolean)
      .join(', ') || '';
  }
  
  if (job) {
    data['job.title'] = job.title || '';
    data['job.department'] = job.department || '';
    data['job.location'] = job.location || '';
    data['department.name'] = job.department || '';
    data['job.salary_range'] = context?.salaryRange || '';
  }

  // Client = the CRM company the job is for; organization = the workspace/tenant
  data['client.name'] = context?.clientName || '';
  data['organization.name'] = context?.organizationName || '';
  data['stage.name'] = context?.stageName || '';
  data['interview.datetime'] = context?.interviewDatetime || '';
  data['interview.date'] = context?.interviewDate || '';
  data['interview.time'] = context?.interviewTime || '';
  
  if (user) {
    const fullName = [user.first_name, user.last_name].filter(Boolean).join(' ');
    data['sender.name'] = fullName || user.email || '';
    data['sender.email'] = user.email || '';
    data['sender.first_name'] = user.first_name || '';
    data['sender.last_name'] = user.last_name || '';
    data['sender.title'] = user.title || '';
    data['sender.phone'] = user.phone || '';
    data['sender.linkedin'] = user.linkedin_url || '';
    data['recruiter.first_name'] = user.first_name || '';
    data['recruiter.name'] = fullName || user.email || '';
  }
  
  if (bookingUrl) {
    data['sender.booking_link'] = bookingUrl;
  }
  
  // Stage booking link: uses assigned interviewer's config, falls back to sender's
  if (stageBookingUrl) {
    data['stage.booking_link'] = stageBookingUrl;
  } else if (bookingUrl) {
    // Fallback to sender's booking link if no stage-specific one
    data['stage.booking_link'] = bookingUrl;
  }
  data['scheduling.link'] = data['stage.booking_link'] || data['sender.booking_link'] || '';
  // Home task (2026-12-17): the candidate's private link for this stage's task.
  data['stage.assessment_link'] = context?.assessmentLink || '';
  
  // Step 4: Replace all placeholder tokens using whitespace-tolerant regex
  // This matches {{ key }}, {{key}}, {{ key}}, etc.
  result = result.replace(/\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g, (match, key) => {
    const normalizedKey = key.trim();
    return data[normalizedKey] !== undefined ? data[normalizedKey] : '';
  });
  
  return result;
}

const handler = async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return handleSecureCorsPreFlight(req);
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      throw new Error('No authorization header');
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    
    // Check if request is from service role (automation/cron jobs)
    const isServiceRole = authHeader.includes(supabaseServiceKey);
    
    const supabase = createClient(
      supabaseUrl, 
      isServiceRole ? supabaseServiceKey : supabaseAnonKey,
      {
        global: { headers: { Authorization: authHeader } },
      }
    );

    // For service role calls, we skip user session check
    // For user calls, we validate the session
    let user = null;
    let organizationId = null;
    
    if (!isServiceRole) {
      const { data: { user: authUser }, error: userError } = await supabase.auth.getUser();
      if (userError || !authUser) {
        throw new Error('Unauthorized');
      }
      user = authUser;
    }

    // Parse and validate request
    const body = await req.json();
    const request = SendEmailSchema.parse(body);

    // Validate attachment sizes
    if (request.attachments?.length) {
      let totalSize = 0;
      for (const attachment of request.attachments) {
        const size = (attachment.content.length * 3) / 4; // Approximate base64 decoded size
        if (size > MAX_ATTACHMENT_SIZE) {
          throw new Error(`Attachment ${attachment.filename} exceeds 10MB limit`);
        }
        totalSize += size;
      }
      if (totalSize > MAX_TOTAL_SIZE) {
        throw new Error('Total attachments size exceeds 25MB limit');
      }
    }

    // Check if any recipient is suppressed
    const allRecipients = [
      ...request.to,
      ...(request.cc || []),
      ...(request.bcc || [])
    ];
    
    for (const recipient of allRecipients) {
      const { data: isSuppressed, error: suppressError } = await supabase
        .rpc('is_email_suppressed', { p_email: recipient });
      
      if (suppressError) {
        console.error('Error checking suppression:', suppressError);
      } else if (isSuppressed) {
        throw new Error(`Cannot send to ${recipient}: email is suppressed (bounced, complained, or unsubscribed)`);
      }
    }

    // Get tenant and verify from_email
    let memberData = null;
    let identity = null;
    let tenantId = null;
    
    if (isServiceRole) {
      // For service role: verify the from_email exists and is active
      // Step 1: Get the mail identity
      const { data: mailIdentity, error: identityError } = await supabase
        .from('user_mail_identities')
        .select('*')
        .eq('email_address', request.from_email)
        .eq('is_active', true)
        .single();
      
      if (identityError || !mailIdentity) {
        throw new Error('From email is not a valid connected identity');
      }
      
      // Step 2: Verify the user is a member and get tenant_id and organization_id
      const { data: member, error: memberError } = await supabase
        .from('members')
        .select('tenant_id, user_id, organization_id')
        .eq('user_id', mailIdentity.user_id)
        .eq('user_status', 'active')
        .single();
      
      if (memberError || !member) {
        throw new Error('User is not a member');
      }
      
      identity = mailIdentity;
      tenantId = member.tenant_id;
      user = { id: member.user_id }; // Set user for logging purposes
      memberData = member; // Assign to outer memberData so organization_id is available for email logging
      
    } else {
      // For user calls: verify tenant and from_email ownership
      const { data: member, error: memberError } = await supabase
        .from('members')
        .select('tenant_id, organization_id')
        .eq('user_id', user.id)
        .eq('user_status', 'active')
        .single();

      if (memberError) {
        throw new Error('Failed to fetch user tenant');
      }
      
      memberData = member;
      tenantId = member.tenant_id;

      // Verify from_email belongs to user
      const { data: mailIdentity, error: identityError } = await supabase
        .from('user_mail_identities')
        .select('*')
        .eq('user_id', user.id)
        .eq('email_address', request.from_email)
        .eq('is_active', true)
        .single();

      if (identityError || !mailIdentity) {
        throw new Error('From email is not a connected identity for this user');
      }
      
      identity = mailIdentity;
    }

    // Check rate limits for tenant (for both service role and user calls)
    const { data: rateLimitCheck, error: rateLimitError } = await supabase
      .rpc('check_email_rate_limit', { p_tenant_id: tenantId });
    
    if (rateLimitError) {
      console.error('Rate limit check error:', rateLimitError);
      throw new Error('Failed to check rate limits');
    }
    
    if (!rateLimitCheck.allowed) {
      const retryAfter = rateLimitCheck.retry_after || 3600;
      const reason = rateLimitCheck.reason === 'hourly_limit_exceeded' 
        ? 'Hourly email limit exceeded (50/hour)'
        : 'Daily email limit exceeded (500/day)';
      
      return new Response(
        JSON.stringify({ 
          error: reason,
          retry_after: retryAfter,
          hourly_remaining: rateLimitCheck.hourly_remaining || 0,
          daily_remaining: rateLimitCheck.daily_remaining || 0,
        }),
        {
          status: 429,
          headers: { 
            'Content-Type': 'application/json',
            'Retry-After': retryAfter.toString(),
            ...corsHeaders 
          },
        }
      );
    }
    
    console.log('Rate limit check passed. Remaining:', {
      hourly: rateLimitCheck.hourly_remaining,
      daily: rateLimitCheck.daily_remaining,
    });

    // Check if token needs refresh (expires within 5 minutes)
    let accessToken = identity.access_token;
    const expiresAt = new Date(identity.token_expires_at);
    if (expiresAt.getTime() - Date.now() < 5 * 60 * 1000) {
      console.log('Refreshing access token for identity:', identity.id);
      accessToken = await refreshAccessToken(supabase, identity);
    }

    // Fetch candidate data if provided
    let candidateData = null;
    if (request.candidate_id) {
      const { data: candidate } = await supabase
        .from('candidates')
        .select('candidate_name, email, phone, location_city, location_state, location_country')
        .eq('id', request.candidate_id)
        .single();
      
      if (candidate) {
        candidateData = candidate;
      }
    }

    // Fetch job data if provided
    let jobData = null;
    let clientName: string | null = null;
    if (request.job_id) {
      const { data: job } = await supabase
        .from('jobs')
        .select('title, department, location, organization_id')
        .eq('id', request.job_id)
        .single();
      
      if (job) {
        jobData = job;

        // Resolve the client company (CRM organization) for {{client.name}}
        if ((job as any).organization_id) {
          const { data: clientOrg } = await supabase
            .from('organizations')
            .select('name')
            .eq('id', (job as any).organization_id)
            .maybeSingle();
          clientName = clientOrg?.name ?? null;
        }
      }
    }

    // Workspace (tenant) name for {{organization.name}}
    let workspaceName: string | null = null;
    if (tenantId) {
      const { data: tenantRow } = await supabase
        .from('tenants')
        .select('name')
        .eq('id', tenantId)
        .maybeSingle();
      workspaceName = tenantRow?.name ?? null;
    }

    // Get user profile for sender placeholders
    const { data: userProfile } = await supabase
      .from('profiles')
      // Title, phone and LinkedIn too: {{sender.title}}, {{sender.phone}} and {{sender.linkedin}} (2026-11-06).
      .select('first_name, last_name, email, title, phone, linkedin_url')
      .eq('user_id', user.id)
      .single();

    // Get booking configuration for booking link placeholder
    let bookingUrl: string | null = null;
    const frontendUrl = Deno.env.get('FRONTEND_URL') || 'https://app.gogio.io';
    
    const { data: bookingConfig } = await supabase
      .from('booking_configurations')
      .select('short_code')
      .eq('user_id', user.id)
      .eq('is_active', true)
      .single();
    
    if (bookingConfig?.short_code) {
      // Generate contextual booking link if job+candidate context is provided
      if (request.job_id && request.candidate_id && request.jhs_id && request.association_id) {
        const context = {
          jobId: request.job_id,
          candidateId: request.candidate_id,
          jhsId: request.jhs_id,
          associationId: request.association_id,
          candidateName: candidateData?.candidate_name,
          candidateEmail: candidateData?.email,
          jobTitle: jobData?.title,
        };
        
        // Try to create a short token first
        const shortToken = await getOrCreateBookingToken(supabase, bookingConfig.short_code, context, user.id);
        
        if (shortToken) {
          bookingUrl = `${frontendUrl}/schedule/${bookingConfig.short_code}?t=${shortToken}`;
          console.log('Generated short booking link for candidate:', request.candidate_id);
        } else {
          // Fallback to legacy base64 encoding
          const encodedContext = encodeBookingContext(context);
          bookingUrl = `${frontendUrl}/schedule/${bookingConfig.short_code}?ctx=${encodedContext}`;
          console.log('Generated legacy booking link for candidate:', request.candidate_id);
        }
      } else {
        // Fallback to generic booking link
        bookingUrl = `${frontendUrl}/schedule/${bookingConfig.short_code}`;
      }
    }

    // Get stage interviewer booking link if jhs_id is provided
    let stageBookingUrl: string | null = null;
    if (request.jhs_id) {
      console.log('Looking up stage interviewer assignments for jhs_id:', request.jhs_id);
      
      // Get stage interviewer assignments with priority
      const { data: assignments } = await supabase
        .from('stage_interviewer_assignments')
        .select('member_id, assignment_type')
        .eq('job_hiring_stage_id', request.jhs_id);

      if (assignments && assignments.length > 0) {
        const memberIds = assignments.map(a => a.member_id);
        
        // Get member user IDs
        const { data: members } = await supabase
          .from('members')
          .select('id, user_id')
          .in('id', memberIds);

        if (members && members.length > 0) {
          const userIds = members.map(m => m.user_id).filter(Boolean);
          
          // Get active booking configs for these users
          const { data: interviewerConfigs } = await supabase
            .from('booking_configurations')
            .select('user_id, short_code')
            .in('user_id', userIds)
            .eq('is_active', true);

          if (interviewerConfigs && interviewerConfigs.length > 0) {
            // Priority order: required > optional > manual > backup
            const priorityMap: Record<string, number> = { required: 1, optional: 2, manual: 3, backup: 4 };
            
            const prioritized = assignments
              .map(a => {
                const member = members.find(m => m.id === a.member_id);
                const config = interviewerConfigs.find(c => c.user_id === member?.user_id);
                if (!config) return null;
                return { 
                  shortCode: config.short_code, 
                  priority: priorityMap[a.assignment_type] || 99 
                };
              })
              .filter((item): item is { shortCode: string; priority: number } => item !== null)
              .sort((a, b) => a.priority - b.priority);

            if (prioritized.length > 0 && prioritized[0].shortCode) {
              // Generate contextual link with interviewer's short code
              if (request.job_id && request.candidate_id && request.association_id) {
                const context = {
                  jobId: request.job_id,
                  candidateId: request.candidate_id,
                  jhsId: request.jhs_id,
                  associationId: request.association_id,
                  candidateName: candidateData?.candidate_name,
                  candidateEmail: candidateData?.email,
                  jobTitle: jobData?.title,
                };
                
                // Try to create a short token first
                const shortToken = await getOrCreateBookingToken(supabase, prioritized[0].shortCode, context, user.id);
                
                if (shortToken) {
                  stageBookingUrl = `${frontendUrl}/schedule/${prioritized[0].shortCode}?t=${shortToken}`;
                  console.log('Generated short stage booking link with short_code:', prioritized[0].shortCode);
                } else {
                  // Fallback to legacy base64 encoding
                  const encodedContext = encodeBookingContext(context);
                  stageBookingUrl = `${frontendUrl}/schedule/${prioritized[0].shortCode}?ctx=${encodedContext}`;
                  console.log('Generated legacy stage booking link with short_code:', prioritized[0].shortCode);
                }
              } else {
                stageBookingUrl = `${frontendUrl}/schedule/${prioritized[0].shortCode}`;
              }
            }
          }
        }
      }
    }

    // Handle reply threading
    let threadId: string | undefined;
    let inReplyTo: string | undefined;
    let references: string | undefined;
    
    if (request.in_reply_to_message_id) {
      const { data: originalEmail } = await supabase
        .from('email_logs')
        .select('thread_id, rfc822_message_id, references_header')
        .eq('id', request.in_reply_to_message_id)
        .single();
      
      if (originalEmail) {
        threadId = originalEmail.thread_id;
        // The reply headers name the message's real Message-ID (2026-10-30; they used Gmail's
        // internal id, so replies threaded in Gmail only). Gmail still threads by threadId when
        // the original has no Message-ID on record yet.
        const messageId = originalEmail.rfc822_message_id || undefined;
        inReplyTo = messageId;
        references = messageId
          ? (originalEmail.references_header ? `${originalEmail.references_header} ${messageId}` : messageId)
          : undefined;
      }
    }

    // Extra context: stage name, next interview, salary range (best effort)
    let stageName: string | null = null;
    let interviewDatetime: string | null = null;
    let interviewDate: string | null = null;
    let interviewTime: string | null = null;
    let salaryRange: string | null = null;
    try {
      if (request.jhs_id) {
        const { data: jhs } = await supabase.from('job_hiring_stages')
          .select('custom_stage_name, job_stages(stage_name)').eq('id', request.jhs_id).maybeSingle();
        stageName = (jhs as any)?.custom_stage_name || (jhs as any)?.job_stages?.stage_name || null;
      }
      if (request.association_id) {
        const { data: booking } = await supabase.from('scheduled_bookings')
          .select('scheduled_start, candidate_timezone').eq('job_candidate_association_id', request.association_id)
          .neq('status', 'cancelled').gte('scheduled_start', new Date().toISOString())
          .order('scheduled_start', { ascending: true }).limit(1).maybeSingle();
        if (booking?.scheduled_start) {
          const at = new Date(booking.scheduled_start);
          const timeZone = booking.candidate_timezone || 'UTC';
          interviewDatetime = new Intl.DateTimeFormat('en-US', {
            timeZone, weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
          }).format(at);
          interviewDate = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'long', month: 'long', day: 'numeric' }).format(at);
          interviewTime = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(at);
        }
      }
      if (request.job_id) {
        const { data: j } = await supabase.from('jobs').select('salary_min, salary_max, currency').eq('id', request.job_id).maybeSingle();
        if (j?.salary_min || j?.salary_max) {
          const fmt = (n: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: j.currency || 'USD', maximumFractionDigits: 0 }).format(n);
          salaryRange = j.salary_min && j.salary_max ? `${fmt(j.salary_min)} – ${fmt(j.salary_max)}` : fmt(j.salary_min || j.salary_max);
        }
      }
    } catch (ctxErr) {
      console.warn('Extra placeholder context failed:', ctxErr);
    }
    // Home task link (2026-12-17): only when the email uses it and names the
    // candidate's application and a home-task stage. Sending it starts the deadline.
    const usesAssessmentLink = /\{\{\s*stage\.assessment_link\s*\}\}/i.test(
      `${request.subject || ''} ${request.body_text || ''} ${request.body_html || ''}`,
    );
    let assessmentLink: string | null = null;
    let homeTaskId: string | null = null;
    if (usesAssessmentLink && request.association_id && request.jhs_id) {
      const { data: task } = await supabase
        .from('home_tasks')
        .select('id, code, closed_at')
        .eq('association_id', request.association_id)
        .eq('jhs_id', request.jhs_id)
        .maybeSingle();
      if (task && !task.closed_at) {
        const appUrl = (Deno.env.get('FRONTEND_URL') || 'https://app.gogio.io').replace(/\/$/, '');
        assessmentLink = `${appUrl}/task/${task.code}`;
        homeTaskId = task.id;
      }
    }
    const placeholderCtx = { clientName, organizationName: workspaceName, stageName, interviewDatetime, interviewDate, interviewTime, salaryRange, assessmentLink };

    // Replace placeholders in subject and body
    const processedSubject = await replacePlaceholders(request.subject, candidateData, jobData, userProfile || user, bookingUrl, stageBookingUrl, placeholderCtx);
    const processedBodyText = request.body_text 
      ? await replacePlaceholders(request.body_text, candidateData, jobData, userProfile || user, bookingUrl, stageBookingUrl, placeholderCtx)
      : undefined;
    const processedBodyHtml = request.body_html
      ? textToHtml(await replacePlaceholders(request.body_html, candidateData, jobData, userProfile || user, bookingUrl, stageBookingUrl, placeholderCtx))
      : undefined;
    
    // Detect if a booking link placeholder was used in the original content
    const originalContent = `${request.subject || ''} ${request.body_text || ''} ${request.body_html || ''}`;
    const bookingLinkWasUsed = 
      /\{\{\s*stage\.booking_link\s*\}\}/i.test(originalContent) ||
      /\{\{\s*sender\.booking_link\s*\}\}/i.test(originalContent) ||
      /\{\{\s*scheduling\.link\s*\}\}/i.test(originalContent);
    
    // Update booking_link_sent_at if booking link was used and we have association context
    if (bookingLinkWasUsed && request.association_id) {
      console.log('Booking link detected in email, updating booking_link_sent_at for association:', request.association_id);
      
      const { error: updateError } = await supabase
        .from('job_candidate_associations')
        .update({ booking_link_sent_at: new Date().toISOString() })
        .eq('id', request.association_id);
        
      if (updateError) {
        console.error('Failed to update booking_link_sent_at:', updateError);
      } else {
        console.log('Successfully updated booking_link_sent_at for association:', request.association_id);
      }
    }
    
    const processedRequest = {
      ...request,
      subject: processedSubject,
      body_text: processedBodyText,
      body_html: processedBodyHtml,
    };

    // Add ingest email to Bcc AND Reply-To for reply tracking
    let replyToAddresses: string[] | undefined;
    if (request.candidate_id && request.job_id) {
      const ingestEmail = await getOrCreateIngestEmail(
        supabase,
        request.candidate_id,
        request.job_id
      );
      
      if (ingestEmail) {
        processedRequest.bcc = [...(processedRequest.bcc || []), ingestEmail];
        // Dual Reply-To: sender + ingest address (Greenhouse/Ashby pattern)
        replyToAddresses = [processedRequest.from_email, ingestEmail];
        console.log('Added ingest email to Bcc + Reply-To for reply tracking:', ingestEmail);
      }
    }

    // Build RFC822 email with threading headers and Reply-To
    const rfc822 = buildRFC822Email(processedRequest, threadId, inReplyTo, references, replyToAddresses);
    // Gmail rejects raw uploads above ~35MB — fail with a readable message.
    const GMAIL_MAX_RAW_BYTES = 35 * 1024 * 1024;
    if (rfc822.length > GMAIL_MAX_RAW_BYTES) {
      return new Response(
        JSON.stringify({
          error: 'Message too large to send. Total attachment size must stay under about 25MB.',
        }),
        { status: 413, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
      );
    }
    const encodedEmail = base64UrlEncode(rfc822);


    // Send via Gmail API
    const sendBody: any = { raw: encodedEmail };
    if (threadId) {
      sendBody.threadId = threadId;
    }
    
    const gmailResponse = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(sendBody),
    });

    if (!gmailResponse.ok) {
      const error = await gmailResponse.text();
      console.error('Gmail send failed:', error);
      
      // Log failed attempt
      await supabase.from('email_logs').insert({
        user_id: user.id,
        tenant_id: tenantId,
        organization_id: memberData.organization_id,
        mail_identity_id: identity.id,
        from_address: processedRequest.from_email,
        to_addresses: processedRequest.to,
        cc_addresses: processedRequest.cc || [],
        bcc_addresses: processedRequest.bcc || [],
        subject: processedRequest.subject,
        body_text: processedRequest.body_text,
        body_html: processedRequest.body_html,
        status: 'failed',
        error_message: error,
        candidate_id: processedRequest.candidate_id || null,
        job_id: processedRequest.job_id || null,
      });

      throw new Error('Failed to send email via Gmail');
    }

    const gmailData = await gmailResponse.json();

    // Log successful send
    const { data: logData, error: logError } = await supabase
      .from('email_logs')
      .insert({
        user_id: user.id,
        tenant_id: tenantId,
        organization_id: memberData.organization_id,
        mail_identity_id: identity.id,
        direction: 'sent',
        from_address: processedRequest.from_email,
        to_addresses: processedRequest.to,
        cc_addresses: processedRequest.cc || [],
        bcc_addresses: processedRequest.bcc || [],
        subject: processedRequest.subject,
        body_text: processedRequest.body_text,
        body_html: processedRequest.body_html,
        status: 'sent',
        provider_message_id: gmailData.id,
        thread_id: gmailData.threadId,
        in_reply_to: inReplyTo || null,
        sent_at: new Date().toISOString(),
        candidate_id: processedRequest.candidate_id || null,
        job_id: processedRequest.job_id || null,
        attachments: processedRequest.attachments || [],
      })
      .select()
      .single();

    if (logError) {
      console.error('Failed to log email:', logError);
    }

    // Log to activity feed if candidate_id is provided
    if (processedRequest.candidate_id) {
      const activityTitle = `Email sent: ${processedRequest.subject}`;
      const activityDescription = `Email sent to ${processedRequest.to.join(', ')}${processedRequest.cc?.length ? ` (CC: ${processedRequest.cc.join(', ')})` : ''}`;
      
      const automationCtx = (body as any)?.automation && typeof (body as any).automation === 'object'
        ? (body as any).automation
        : null;

      const { error: activityError } = await supabase.rpc('log_activity', {
        p_user_id: user.id,
        p_organization_id: memberData.organization_id,
        p_activity_type: automationCtx ? 'candidate_email_automated' : 'candidate_email_sent',
        p_title: activityTitle,
        p_description: activityDescription,
        p_metadata: {
          email_log_id: logData?.id,
          ...(processedRequest.job_id ? { job_id: processedRequest.job_id } : {}),
          ...(processedRequest.association_id ? { association_id: processedRequest.association_id } : {}),
          message_id: gmailData.id,
          thread_id: gmailData.threadId,
          subject: processedRequest.subject,
          to: processedRequest.to,
          cc: processedRequest.cc,
          has_attachments: (processedRequest.attachments?.length || 0) > 0,
          ...(automationCtx
            ? {
                automation: {
                  name: automationCtx.name || 'Automation',
                  ...(automationCtx.step ? { step: automationCtx.step } : {}),
                  ...(automationCtx.trigger ? { trigger: automationCtx.trigger } : {}),
                },
              }
            : {}),
        },
        p_entity_type: 'candidate',
        p_entity_id: processedRequest.candidate_id,
      });

      if (activityError) {
        console.error('Failed to log email activity:', activityError);
        // Don't throw - email was sent successfully, just activity logging failed
      } else {
        console.log('Email activity logged successfully');
      }
    }

    console.log('Email sent successfully:', gmailData.id);

    // The home task link went out: its deadline starts now (once per task).
    // home_task_mark_sent_as is the service role's: the sender could read the
    // task above, so the server records the send on their behalf.
    if (homeTaskId) {
      const admin = createClient(supabaseUrl, supabaseServiceKey);
      const { error: sentErr } = await admin.rpc('home_task_mark_sent_as', { _task: homeTaskId, _user: user?.id ?? null });
      if (sentErr) console.error('Failed to mark the home task sent:', sentErr.code);
    }

    return new Response(
      JSON.stringify({
        success: true,
        message_id: gmailData.id,
        thread_id: gmailData.threadId,
        log_id: logData?.id,
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      }
    );
  } catch (error: any) {
    console.error('Error in send-user-email:', error);
    
    const status = error.message.includes('Unauthorized') ? 401 
      : error.message.includes('not a connected identity') ? 403
      : error.message.includes('email is suppressed') ? 400
      : error.name === 'ZodError' ? 400
      : 500;

    return new Response(
      JSON.stringify({ 
        error: error.message,
        details: error.name === 'ZodError' ? error.errors : undefined,
      }),
      {
        status,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      }
    );
  }
};

serve(withRequestCors(handler));

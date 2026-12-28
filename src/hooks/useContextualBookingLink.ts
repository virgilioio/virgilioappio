import { useMemo, useCallback, useState, useEffect, useRef } from 'react';
import { useBookingConfig, type BookingConfig } from './useBookingConfig';
import { 
  BookingContext, 
  createShortBookingToken, 
  generateShortBookingLink,
  generateContextualBookingLink 
} from '@/lib/bookingLinkUtils';
import { toast } from '@/hooks/use-toast';
import { supabase } from '@/lib/supabaseClient';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { primeClipboard, copyToClipboardSilent } from '@/utils/clipboard';
import { useLatestBookingTokenStatus, latestTokenStatusKey } from './useLatestBookingTokenStatus';

interface UseContextualBookingLinkParams {
  jobId: string;
  candidateId: string;
  jhsId: string;
  associationId: string;
  candidateName?: string;
  candidateEmail?: string;
  jobTitle?: string;
  stageName?: string;
  /** Add interview (2026-12-28): the link is this person's booking page instead of
   *  the stage's interviewer's (or yours). No fallback: without an active booking
   *  page of theirs there is no link. */
  hostUserId?: string | null;
}

type AssignedInterviewerBooking = {
  bookingConfig: BookingConfig;
  fullName: string | null;
  displayName: string | null;
};

export function useContextualBookingLink(params: UseContextualBookingLinkParams | null) {
  const { config, isLoading: isLoadingUserConfig } = useBookingConfig();
  const [shortToken, setShortToken] = useState<string | null>(null);
  const [isCreatingToken, setIsCreatingToken] = useState(false);

  const { data: assignedInterviewer, isLoading: isLoadingAssignedInterviewer } = useQuery({
    queryKey: ['assigned-interviewer-booking-config', params?.jhsId],
    enabled: !!params?.jhsId && !params?.hostUserId,
    queryFn: async (): Promise<AssignedInterviewerBooking | null> => {
      if (!params?.jhsId) return null;

      const { data: assignments, error: assignmentsError } = await supabase
        .from('stage_interviewer_assignments')
        .select('member_id, assignment_type')
        .eq('job_hiring_stage_id', params.jhsId);

      if (assignmentsError) throw assignmentsError;
      if (!assignments || assignments.length === 0) return null;

      const memberIds = assignments.map((assignment) => assignment.member_id);
      const { data: members, error: membersError } = await supabase
        .from('members')
        .select('id, user_id')
        .in('id', memberIds);

      if (membersError) throw membersError;

      const userIds = members?.map((member) => member.user_id).filter(Boolean) as string[];
      if (!userIds || userIds.length === 0) return null;

      const { data: bookingConfigs, error: bookingError } = await supabase
        .from('booking_configurations')
        .select('id, user_id, short_code, display_name, is_active')
        .in('user_id', userIds)
        .eq('is_active', true);

      if (bookingError) throw bookingError;
      if (!bookingConfigs || bookingConfigs.length === 0) return null;

      const { data: profiles, error: profilesError } = await supabase
        .from('profiles')
        .select('user_id, first_name, last_name')
        .in('user_id', userIds);

      if (profilesError) throw profilesError;

      const priorityMap: Record<string, number> = {
        required: 1,
        optional: 2,
        manual: 3,
        backup: 4,
      };

      const prioritized = assignments
        .map((assignment) => {
          const member = members?.find((m) => m.id === assignment.member_id);
          const bookingConfig = bookingConfigs?.find((item) => item.user_id === member?.user_id);
          const profile = profiles?.find((p) => p.user_id === member?.user_id);

          if (!bookingConfig) return null;

          const fullName = `${profile?.first_name || ''} ${profile?.last_name || ''}`.trim();

          return {
            bookingConfig: bookingConfig as BookingConfig,
            fullName: fullName || null,
            displayName: bookingConfig.display_name || null,
            priority: priorityMap[assignment.assignment_type] || 99,
          };
        })
        .filter(Boolean)
        .sort((a, b) => (a!.priority || 99) - (b!.priority || 99));

      return prioritized[0] as AssignedInterviewerBooking | null;
    },
  });

  const hostUserId = params?.hostUserId ?? null;
  const { data: hostBooking, isLoading: isLoadingHost } = useQuery({
    queryKey: ['host-booking-config', hostUserId],
    enabled: !!hostUserId,
    queryFn: async (): Promise<AssignedInterviewerBooking | null> => {
      const [{ data: cfg, error }, { data: profile }] = await Promise.all([
        supabase
          .from('booking_configurations')
          .select('id, user_id, short_code, display_name, is_active')
          .eq('user_id', hostUserId!)
          .eq('is_active', true)
          .order('created_at', { ascending: true })
          .limit(1)
          .maybeSingle(),
        supabase.from('profiles').select('first_name, last_name').eq('user_id', hostUserId!).maybeSingle(),
      ]);
      if (error) throw error;
      if (!cfg) return null;
      const fullName = `${profile?.first_name || ''} ${profile?.last_name || ''}`.trim();
      return { bookingConfig: cfg as BookingConfig, fullName: fullName || null, displayName: null };
    },
  });

  // The link's person: the one asked for, else the stage's interviewer, else you.
  const owner = hostUserId ? hostBooking ?? null : assignedInterviewer ?? null;

  // Get the active config (assigned interviewer's or user's)
  const activeConfig = useMemo(() => {
    if (hostUserId) return hostBooking?.bookingConfig?.short_code ? hostBooking.bookingConfig : null;
    return assignedInterviewer?.bookingConfig?.short_code
      ? assignedInterviewer.bookingConfig
      : config;
  }, [hostUserId, hostBooking?.bookingConfig, assignedInterviewer?.bookingConfig, config]);

  // Build the context object - use primitive values to prevent infinite loop
  const context = useMemo<BookingContext | null>(() => {
    if (!params || !activeConfig?.short_code) return null;
    
    return {
      jobId: params.jobId,
      candidateId: params.candidateId,
      jhsId: params.jhsId,
      associationId: params.associationId,
      candidateName: params.candidateName,
      candidateEmail: params.candidateEmail,
      jobTitle: params.jobTitle,
      stageName: params.stageName,
    };
  }, [
    params?.jobId,
    params?.candidateId,
    params?.jhsId,
    params?.associationId,
    params?.candidateName,
    params?.candidateEmail,
    params?.jobTitle,
    params?.stageName,
    activeConfig?.short_code,
  ]);

  // Ref to track which context we're currently creating a token for
  const tokenContextKeyRef = useRef<string | null>(null);

  // Create short token when context is ready
  useEffect(() => {
    if (!context || !activeConfig?.short_code) {
      setShortToken(null);
      tokenContextKeyRef.current = null;
      return;
    }

    // Create a unique key for this context to prevent duplicate calls
    const contextKey = `${context.jobId}-${context.candidateId}-${context.jhsId}-${activeConfig.short_code}`;
    
    // Skip if we're already processing this exact context
    if (tokenContextKeyRef.current === contextKey) {
      return;
    }
    
    tokenContextKeyRef.current = contextKey;

    // Create the short token
    const createToken = async () => {
      setIsCreatingToken(true);
      try {
        const token = await createShortBookingToken({
          shortCode: activeConfig.short_code,
          context,
        });
        setShortToken(token);
      } catch (e) {
        console.error('Failed to create short token:', e);
        setShortToken(null);
      } finally {
        setIsCreatingToken(false);
      }
    };

    createToken();
  }, [context, activeConfig?.short_code]);

  // Generate the contextual link (short if available, fallback to base64)
  const contextualLink = useMemo(() => {
    if (!activeConfig?.short_code) return null;

    // If we have a short token, use it
    if (shortToken) {
      return generateShortBookingLink({
        shortCode: activeConfig.short_code,
        token: shortToken,
      });
    }

    // Fallback to legacy base64 encoding while token is being created
    if (context) {
      return generateContextualBookingLink({
        shortCode: activeConfig.short_code,
        context,
      });
    }

    return null;
  }, [activeConfig?.short_code, shortToken, context]);

  const queryClient = useQueryClient();
  const { data: tokenStatusMap } = useLatestBookingTokenStatus({
    jobId: params?.jobId,
    candidateId: params?.candidateId,
    associationId: params?.associationId,
    jhsId: params?.jhsId,
  });

  const tokenStatus = useMemo(() => {
    if (!activeConfig?.short_code || !tokenStatusMap) {
      return { status: 'none' as const, expiresAt: null, token: null };
    }
    const entry = tokenStatusMap.byShortCode[activeConfig.short_code];
    if (entry) return entry;
    if (tokenStatusMap.hasPastBooking) {
      return { status: 'expired' as const, expiresAt: tokenStatusMap.pastBookingEndsAt, token: null };
    }
    return { status: 'none' as const, expiresAt: null, token: null };
  }, [activeConfig?.short_code, tokenStatusMap]);


  const copyToClipboard = useCallback(async () => {
    if (!activeConfig?.short_code) {
      toast({
        title: 'Error',
        description:
          'No booking link available for the assigned interviewer or your account. Please configure booking settings first.',
        variant: 'destructive',
      });
      return false;
    }

    // Prime clipboard immediately while user gesture is still valid
    await primeClipboard();

    // If the cached link is stale (expired token / past booking), mint a fresh token now
    // so the URL we hand to the user is guaranteed to open the booking page.
    let linkToCopy = contextualLink;
    if (context && (tokenStatus.status === 'expired' || !shortToken)) {
      try {
        const fresh = await createShortBookingToken({
          shortCode: activeConfig.short_code,
          context,
        });
        if (fresh) {
          setShortToken(fresh);
          tokenContextKeyRef.current = `${context.jobId}-${context.candidateId}-${context.jhsId}-${activeConfig.short_code}`;
          linkToCopy = generateShortBookingLink({ shortCode: activeConfig.short_code, token: fresh });
        }
      } catch (e) {
        console.error('Failed to mint fresh token before copy:', e);
      }
    }

    if (!linkToCopy) {
      toast({
        title: 'Error',
        description: 'Could not generate a booking link. Please try again.',
        variant: 'destructive',
      });
      return false;
    }

    try {
      const success = await copyToClipboardSilent(linkToCopy);
      if (success) {
        toast({
          title: 'Link Copied',
          description: owner?.displayName || owner?.fullName
            ? `Booking link for ${owner.displayName || owner.fullName} copied to clipboard.`
            : 'Booking link copied to clipboard. Share it with the candidate.',
        });
        if (params) {
          queryClient.invalidateQueries({
            queryKey: latestTokenStatusKey({
              jobId: params.jobId,
              candidateId: params.candidateId,
              associationId: params.associationId,
              jhsId: params.jhsId,
            }),
          });
        }

        return true;
      } else {
        toast({
          title: 'Copy the link manually',
          description: linkToCopy,
          duration: 15000,
        });
        return false;
      }
    } catch (e) {
      toast({
        title: 'Copy the link manually',
        description: linkToCopy,
        duration: 15000,
      });
      return false;
    }
  }, [owner?.displayName, owner?.fullName, contextualLink, context, activeConfig?.short_code, tokenStatus.status, shortToken, params?.jobId, params?.candidateId, params?.associationId, params?.jhsId, queryClient]);


  const renewLink = useCallback(async (): Promise<string | null> => {
    if (!activeConfig?.short_code || !context) return null;
    try {
      const fresh = await createShortBookingToken({
        shortCode: activeConfig.short_code,
        context,
        renew: true,
      });
      if (fresh) {
        setShortToken(fresh);
        tokenContextKeyRef.current = `${context.jobId}-${context.candidateId}-${context.jhsId}-${activeConfig.short_code}`;
        const url = generateShortBookingLink({ shortCode: activeConfig.short_code, token: fresh });
        try { await copyToClipboardSilent(url); } catch {}
        if (params) {
          queryClient.invalidateQueries({
            queryKey: latestTokenStatusKey({
              jobId: params.jobId,
              candidateId: params.candidateId,
              associationId: params.associationId,
              jhsId: params.jhsId,
            }),
          });
        }
        return url;
      }
    } catch (e) {
      console.error('Failed to renew booking link:', e);
    }
    return null;
  }, [activeConfig?.short_code, context, params?.jobId, params?.candidateId, params?.associationId, params?.jhsId, queryClient]);

  // Phones (2026-11-04): hand the link to the phone's share sheet (WhatsApp, Messages,
  // Mail…). A link that's still good goes straight away, while the tap still counts as
  // the user's; a stale one is minted first, as Copy does, and if the browser then
  // refuses to open the sheet the link is copied instead.
  const shareLink = useCallback(async (candidateFirstName?: string | null) => {
    if (!activeConfig?.short_code || typeof navigator === 'undefined' || typeof navigator.share !== 'function') return false;
    let link = contextualLink;
    if (!link || (context && (tokenStatus.status === 'expired' || !shortToken))) {
      try {
        const fresh = context ? await createShortBookingToken({ shortCode: activeConfig.short_code, context }) : null;
        if (fresh) {
          setShortToken(fresh);
          if (context) tokenContextKeyRef.current = `${context.jobId}-${context.candidateId}-${context.jhsId}-${activeConfig.short_code}`;
          link = generateShortBookingLink({ shortCode: activeConfig.short_code, token: fresh });
        }
      } catch (e) {
        console.error('Failed to mint fresh token before share:', e);
      }
    }
    if (!link) {
      toast({ title: 'Couldn\u2019t make the link', description: 'Try again in a moment.', variant: 'destructive' });
      return false;
    }
    const text = candidateFirstName
      ? `Hi ${candidateFirstName}, pick a time that works for you here:`
      : 'Pick a time that works for you here:';
    try {
      await navigator.share({ title: 'Book a time', text, url: link });
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return false;
      const copied = await copyToClipboardSilent(link);
      toast(copied ? { title: 'Link copied', description: 'Paste it wherever you like.' } : { title: 'Copy the link manually', description: link, duration: 15000 });
      return copied;
    }
    if (params) {
      queryClient.invalidateQueries({
        queryKey: latestTokenStatusKey({ jobId: params.jobId, candidateId: params.candidateId, associationId: params.associationId, jhsId: params.jhsId }),
      });
    }
    return true;
  }, [activeConfig?.short_code, contextualLink, context, tokenStatus.status, shortToken, params, queryClient]);

  return {
    contextualLink,
    copyToClipboard,
    shareLink,
    renewLink,
    hasBookingConfig: hostUserId
      ? !!hostBooking?.bookingConfig?.short_code
      : (!!assignedInterviewer?.bookingConfig?.short_code && assignedInterviewer.bookingConfig.is_active) ||
        (!!config?.short_code && config?.is_active),
    hasAssignedBookingConfig: !!assignedInterviewer?.bookingConfig?.short_code,
    hasUserBookingConfig: !!config?.short_code && config?.is_active,
    linkOwnerName: owner?.displayName || owner?.fullName || null,
    usingAssignedInterviewer: !!assignedInterviewer?.bookingConfig?.short_code,
    isLoading: (hostUserId ? isLoadingHost : isLoadingUserConfig || isLoadingAssignedInterviewer) || isCreatingToken,
    tokenStatus,
  };
}


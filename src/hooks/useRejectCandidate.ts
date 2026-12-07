import { useMutation, useQueryClient } from '@tanstack/react-query';
import { refreshQueue } from '@/lib/queueRefresh';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useSendEmail, SendEmailRequest } from '@/hooks/useSendEmail';
import { toast } from 'sonner';
import { rejectionScheduleIds, rejectionSendBody } from '@/lib/rejectionEmail';

export interface RejectCandidateInput {
  associationId: string;
  rejectionReasonId?: string;
  rejectionNotes?: string;
  sendEmail: boolean;
  emailData?: {
    fromEmail: string;
    toEmails: string[];
    subject: string;
    bodyHtml: string;
    candidateId?: string;
    jobId?: string;
  };
  scheduleFor?: Date; // If set, schedule the email instead of sending immediately
}

export function useRejectCandidate() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const sendEmailMutation = useSendEmail();

  return useMutation({
    mutationFn: async (input: RejectCandidateInput) => {
      const { associationId, rejectionReasonId, rejectionNotes, sendEmail, emailData, scheduleFor } = input;

      // Get tenant_id from the association's job
      const { data: association, error: assocError } = await supabase
        .from('job_candidate_associations')
        .select('job_id, candidate_id, current_stage_id, job:jobs!inner(tenant_id, organization_id)')
        .eq('id', associationId)
        .single();

      if (assocError) throw assocError;

      const tenantId = (association.job as any)?.tenant_id;
      const organizationId = (association.job as any)?.organization_id;

      // Update the association status to rejected with metadata
      const updateData: any = {
        status: 'rejected',
        rejection_reason_id: rejectionReasonId || null,
        rejection_notes: rejectionNotes || null,
        rejected_at: new Date().toISOString(),
        rejected_by: user?.id,
      };

      if (sendEmail && scheduleFor) {
        updateData.rejection_email_scheduled_for = scheduleFor.toISOString();
      }

      const { error: updateError } = await supabase
        .from('job_candidate_associations')
        .update(updateData)
        .eq('id', associationId);

      if (updateError) throw updateError;

      // Cancel any scheduled interviews for this candidate (best-effort)
      try {
        const { data: activeBookings } = await supabase
          .from('scheduled_bookings')
          .select('id, scheduled_end')
          .eq('candidate_id', association.candidate_id)
          .eq('job_id', association.job_id)
          .in('status', ['confirmed', 'rescheduled']);

        const now = Date.now();
        const futureBookings = (activeBookings ?? []).filter(
          b => b.scheduled_end && new Date(b.scheduled_end).getTime() > now
        );

        if (futureBookings.length) {
          await Promise.allSettled(
            futureBookings.map(booking =>
              supabase.functions.invoke('cancel-booking', {
                body: { booking_id: booking.id, reason: 'Candidate rejected' },
              })
            )
          );
        }
      } catch (cancelError) {
        console.error('Failed to cancel interviews on rejection:', cancelError);
      }

      // Handle email — failures here should not block UI progression
      let emailError: string | null = null;
      if (sendEmail && emailData) {
        // The template as written, with the stage and the application, so send-user-email
        // fills {{stage.name}} and the stage's booking link (src/lib/rejectionEmail.ts).
        const ids = {
          candidateId: emailData.candidateId ?? association.candidate_id,
          jobId: emailData.jobId ?? association.job_id,
          stageId: (association as { current_stage_id?: string | null }).current_stage_id ?? null,
          associationId,
        };
        try {
          if (scheduleFor) {
            // Schedule the email for later
            const { error: scheduleError } = await supabase
              .from('scheduled_emails')
              .insert({
                tenant_id: tenantId,
                organization_id: organizationId,
                scheduled_for: scheduleFor.toISOString(),
                email_type: 'rejection',
                from_email: emailData.fromEmail,
                to_emails: emailData.toEmails,
                subject: emailData.subject,
                body_html: emailData.bodyHtml,
                ...rejectionScheduleIds(ids),
                rejection_reason_id: rejectionReasonId,
                created_by: user?.id,
                status: 'pending',
              });

            if (scheduleError) {
              emailError = scheduleError.message;
            }
          } else {
            // Send immediately
            const request: SendEmailRequest = rejectionSendBody({
              fromEmail: emailData.fromEmail,
              to: emailData.toEmails,
              subject: emailData.subject,
              bodyHtml: emailData.bodyHtml,
              ...ids,
            });

            await sendEmailMutation.mutateAsync(request);

            // Mark email as sent on the association
            await supabase
              .from('job_candidate_associations')
              .update({ rejection_email_sent_at: new Date().toISOString() })
              .eq('id', associationId);
          }
        } catch (e: any) {
          console.error('Email send/schedule failed after rejection:', e);
          emailError = e?.message || 'Email delivery failed';
        }
      }

      return { success: true, emailError };
    },
    onSuccess: (_, variables) => {
      if (variables.sendEmail && variables.scheduleFor) {
        toast.success('Candidate rejected. Email scheduled.');
      } else if (variables.sendEmail) {
        toast.success('Candidate rejected and email sent.');
      } else {
        toast.success('Candidate rejected.');
      }

      // Invalidate relevant queries
      queryClient.invalidateQueries({ queryKey: ['job-candidates'] });
      refreshQueue(queryClient);
      queryClient.invalidateQueries({ queryKey: ['pipeline'] });
      queryClient.invalidateQueries({ queryKey: ['candidates'] });
    },
    onError: (error: Error) => {
      console.error('Failed to reject candidate:', error);
      toast.error(`Failed to reject candidate: ${error.message}`);
    },
  });
}

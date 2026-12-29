import { useEffect, useState, useRef, useMemo } from 'react'
import { contactListsWithPrimary } from '@/lib/contactLists'
import { CandidateProfileSkeleton } from './CandidateProfileSkeleton'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { Button } from '@/components/ui/button'
import { supabase } from '@/lib/supabaseClient'
import { useAuth } from '@/contexts/AuthContext'
import { usePermissions } from '@/hooks/usePermissions'
import { Badge } from '@/components/ui/badge'
import { formatSalaryExpectation } from '@/lib/candidateHelpers'
import { EnhancedSkillBadge } from '@/components/ui/enhanced-skill-badge'
import { CandidateAttachments } from '@/components/candidates/CandidateAttachments'
import { CommentsCard } from '@/components/candidates/comments/CommentsCard'
import { CandidateApplicationResponses } from '@/components/candidates/CandidateApplicationResponses'
import { ResumeTabCard } from '@/components/candidates/profile/ResumeTabCard'
import { CandidateUrls } from '@/components/candidates/CandidateUrls'
import type { CandidateWorkExperience } from '@/components/candidates/CandidateWorkExperience'
import { CandidateEducationComponent, CandidateEducation } from '@/components/candidates/CandidateEducationComponent'
import type { CandidateCertification } from '@/components/candidates/CandidateCertifications'
import { Edit, FileText, Clock, Download, ChevronLeft, ChevronRight, CheckCircle2, Circle, MoveRight, ThumbsDown, ThumbsUp, Star, Octagon, Mail, Phone, Copy, ExternalLink, Send, X, Check, RotateCcw, Activity, StickyNote, Sparkles, Calendar, Globe, Zap, Bell, MapPin, DollarSign, UserRound, Heart, XCircle, PartyPopper, Hourglass, Plus, ArrowRight, ArrowRightLeft,
  ListChecks,

} from 'lucide-react'
import { LinkedInFilled } from '@/components/icons/LinkedInFilled'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { Separator } from '@/components/ui/separator'
import { EmptyState, InlineEmpty } from '@/components/ui/empty-state'
import { SoftPaper } from '@/components/ui/EmptyIllustrations'

import { Link, useNavigate } from 'react-router-dom'
import { SafeHtml } from '@/components/ui/safe-html'
import { ProfileSummaryMarkdown } from '@/components/candidates/ProfileSummaryMarkdown'
import { getSkillColor } from '@/utils/skillColors'
import { ScorecardSheet } from '@/components/candidates/ScorecardSheet'
import { useMyScorecards } from '@/hooks/useScorecards'
import { retryInterviewNotes, useMyInterviewNotes } from '@/lib/interviewNotes'
import { useAllStageScorecards } from '@/hooks/useAllStageScorecards'
import { useAssociationScorecardSummary } from '@/hooks/useAssociationScorecardSummary'
import { useAssociationScorecards } from '@/hooks/useAssociationScorecards'

import { ExpandableScoreDisplay } from '@/components/candidates/ExpandableScoreDisplay'
import { StageBookingsList } from '@/components/candidates/StageBookingsList'
import CandidateFormSheet from '@/components/candidates/CandidateFormSheet'
import { toast } from '@/hooks/use-toast'
import CandidateNameCard from '@/components/candidates/CandidateNameCard'
import { copyToClipboard } from '@/utils/clipboard'
import { getEmailFromEntry, getPhoneFromEntry } from '@/utils/parseContactEntry'
import { formatE164Display, buildWhatsAppUrl } from '@/utils/phoneUtils'
import { WhatsAppIcon } from '@/components/icons/WhatsAppIcon'
import { useWhatsAppEnabled } from '@/hooks/useWhatsAppEnabled'
import { ProfileCard } from '@/components/candidates/profile/primitives/ProfileCard'
import { ContactPair, PhoneContactPair } from '@/components/candidates/profile/primitives/ContactPair'
import { renderTemplate, buildPlaceholderData, stripHtmlToPlainText } from '@/utils/templateUtils'
import { usePipelineActions } from '@/hooks/usePipelineActions'
import { useCandidateAttachments } from '@/hooks/useCandidateAttachments'
import { SidebarFileList } from '@/components/candidates/profile/tabs/SidebarFileList'
import { uploadLimit } from '@/lib/candidateFiles'
import { useCandidateResolver } from '@/hooks/useCandidateResolver'
import { triggerFitAnalysis } from '@/utils/triggerFitAnalysis'
import { useJobRole } from '@/hooks/useJobRole'
import { useJobManage } from '@/hooks/useJobManage'
import { useCanViewOffers } from '@/hooks/useCanViewOffers'

import MoveToPipelineMenu from '@/components/candidates/MoveToPipelineMenu'

import { AddOrTransferCandidateDialog } from '@/components/candidates/AddOrTransferCandidateDialog'
import { RequestReferencesSheet } from '@/components/references/RequestReferencesSheet'
import { CandidateReferenceCheckSection } from '@/components/references/CandidateReferenceCheckSection'
import { AgreementsCard } from '@/components/sign/AgreementsCard'
import { useJobClient } from '@/hooks/useJobClient'
import { useJobHiringPlan, JobStage } from '@/hooks/useJobHiringPlan'
import { cn, ensureAbsoluteUrl } from '@/lib/utils'
import { sourceLabel } from '@/lib/candidateLabels'
import { appliedViaFor } from '@/lib/applySource'
import { MinimizableEmailComposer } from '@/components/candidates/MinimizableEmailComposer'
import { fetchEmailForReply } from '@/lib/emailLog'
import { EmailHistoryCardEmail } from './EmailHistoryCard'
import { formatQuotedReply, formatForwardedMessage, getReplySubject, getForwardSubject } from '@/utils/emailFormatUtils'
import { ScheduleInterviewSheet } from './ScheduleInterviewSheet'
import { SimpleScheduleInterviewSheet } from './SimpleScheduleInterviewSheet'
import { GenerateBookingLinkButton } from '@/components/candidates/GenerateBookingLinkButton'
import { RejectionDialog } from './RejectionDialog'
import { StatusBanner } from './status/StatusBanner'
import { OfferBannerSmart } from './status/OfferBannerSmart'
import { useOfferApprovalSummary } from '@/hooks/useOfferApprovalSummary'
import { HiredBannerSmart } from './status/HiredBannerSmart'
import { RejectionDetailsTab } from './status/RejectionDetailsTab'
import { OnboardingTab } from './status/OnboardingTab'
import { HireSummaryCard, TimeToHireCard } from './status/HireSummaryCard'
import { OfferTimelineCard } from './status/OfferTimelineCard'
import { formatMovedHere } from './statusBannerUtils'
import { MinimizableOfferComposer } from './MinimizableOfferComposer'
import { CandidateInsightsTab } from './insights/CandidateInsightsTab'
import { CandidateDetailsCollapsible } from './CandidateDetailsCollapsible'
import { CandidateOfferDetails } from './CandidateOfferDetails'
import { CandidateOfferApprovals } from './CandidateOfferApprovals'
import { MarkHiredDialog } from './MarkHiredDialog'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useUserDisplayName } from '@/hooks/useUserDisplayNames'
import { academyHireLine, academySendHint, academySendMessage, useAcademyHire, useSendToAcademy } from '@/lib/academyHire'

import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from '@/components/ui/tooltip'

import { ProfileHeroCard } from '@/components/candidates/profile/ProfileHeroCard'
import { ProfileStageStrip } from '@/components/candidates/profile/ProfileStageStrip'
import { PhoneContactRow, PhoneStageSelect, ResumePhoneMenu } from '@/components/candidates/profile/PhoneProfileParts'
import { useIsMobile } from '@/hooks/use-mobile'
import { undoToast } from '@/lib/undoToast'
import { toast as sonnerToast } from 'sonner'

import { ProfileActionMenu, type ActionMenuItem } from '@/components/candidates/profile/ProfileActionMenu'
import { CandidateProfileDownloadDialog } from '@/components/candidates/CandidateProfileDownloadDialog'
import { ProfileApplicationCard } from '@/components/candidates/profile/ProfileApplicationCard'
import { ProfileTabs } from '@/components/candidates/profile/ProfileTabs'
import { CurrentStageCard } from '@/components/candidates/profile/CurrentStageCard'
import { ClientVerdictBanner } from '@/components/candidates/profile/ClientVerdictBanner'
import { useClientVerdict } from '@/hooks/useClientVerdict'
import { InterviewHistoryCard } from '@/components/candidates/profile/InterviewHistoryCard'
import { StageScorecardsCard, type ScorecardStageGroup } from '@/components/candidates/profile/StageScorecardsCard'
import { useApplicationScorecardRequirements } from '@/hooks/useApplicationScorecardRequirements'
import { ScorecardsTabContent, type SubmittedScorecardRow, type SubmittedVerdict } from '@/components/candidates/profile/tabs/ScorecardsTabContent'
import { useStagePendingPanelists } from '@/hooks/useStagePendingPanelists'
import { useStageScorecardRequirement } from '@/hooks/useStageScorecardRequirement'
import { requestScorecard } from '@/utils/requestScorecard'
import {
  JobOverviewSidebar,
  ResumeSidebar,
  ScorecardsSidebar,
} from '@/components/candidates/profile/tabs/SidebarRouter'
import { ActivityTabCard, ActivityTabSidebar } from '@/components/candidates/profile/tabs/ActivityTab'
import { useCandidateActivity } from '@/hooks/useCandidateActivity'
import { CandidateTagsBlock } from '@/components/candidates/profile/CandidateTagsBlock'
import { Upload } from 'lucide-react'
import { ProfileSummaryCard } from '@/components/candidates/profile/ProfileSummaryCard'
import { ClipboardCheck as ClipboardCheckIconAlias } from 'lucide-react'
import { useCandidateFitInsights } from '@/hooks/useCandidateFitInsights'
import { useCandidateUrls } from '@/hooks/useCandidateUrls'
import { checkScorecardGate } from '@/utils/scorecardGate'
import { confirmDestructive } from '@/components/ui/confirm-dialog'
import { ChangeHireCreditDialog } from './ChangeHireCreditDialog'
import { hireChangeMessage, hireCreditKey, useCanChangeHire, useHireCredit, usePeopleNames } from '@/lib/hireCredit'
import { Undo2, UserCog, MailX, GraduationCap } from 'lucide-react'
import { useRejectionEmail, rejectionEmailKey, rejectionEmailView, rejectionEmailSentence, rejectionEmailNotified, cancelScheduledEmail, uncancelScheduledEmail, scheduledEmailError, refreshScheduledEmailViews, scheduledWhen, type RejectionEmail } from '@/lib/scheduledEmails'
import { confirmDeleteResume, confirmReplaceResume } from '@/lib/removeOldResumes'
import { useResumeRefresh } from '@/hooks/useResumeRefresh'
import { ResumeStatusLine } from '@/components/candidates/profile/ResumeStatus'
import { closeJob } from '@/components/jobs/jobStatusActions'

interface StageScorecardProps {
  stageInstanceId: string;
  associationId: string;
  currentUserId?: string;
  onOpenFullSheet: (scorecardId: string) => void;
  onDismissAiDraft: (scorecardId: string) => Promise<void>;
  refreshNonce?: number;
}

function StageScorecards({ stageInstanceId, associationId, currentUserId, onOpenFullSheet, onDismissAiDraft, refreshNonce }: StageScorecardProps) {
  const { scorecards, loading, refetch } = useAllStageScorecards(stageInstanceId, associationId, refreshNonce);

  const handleDismiss = async (scorecardId: string) => {
    await onDismissAiDraft(scorecardId);
    refetch();
  };

  if (loading) {
    return <div className="text-sm text-text-tertiary">Loading scorecards...</div>;
  }

  return (
    <ExpandableScoreDisplay
      scorecards={scorecards}
      currentUserId={currentUserId}
      stageInstanceId={stageInstanceId}
      onOpenFullSheet={onOpenFullSheet}
      onDismissAiDraft={handleDismiss}
    />
  );
}

interface CandidateProfileSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  candidateId: string | null
  jobId: string
  hasPrev?: boolean
  hasNext?: boolean
  onNavigatePrev?: () => void
  onNavigateNext?: () => void
  onStageChanged?: () => void
  autoOpenScorecard?: boolean
  autoOpenScorecardStageId?: string | null
  autoOpenScorecardId?: string | null
  onScorecardOpened?: () => void
  onScorecardChange?: (scorecardId: string | null, stageInstanceId?: string | null) => void
  /** 1-based index in the candidate list, for "N of M" paginator. */
  currentIndex?: number | null
  totalCount?: number | null
  /** When true, render as a full route page inside Layout (no fixed overlay). */
  asPage?: boolean
}

/** Phones: Overview · Resume · Scorecards · Activity first, then Gio Fit and the status tabs. */
const PHONE_FIRST = ['job', 'resume', 'scorecards', 'activity']
function phoneTabOrder<T extends { value: string }>(isPhone: boolean, tabs: T[]): T[] {
  if (!isPhone) return tabs
  const first = PHONE_FIRST.map((v) => tabs.find((t) => t.value === v)).filter(Boolean) as T[]
  return [...first, ...tabs.filter((t) => !PHONE_FIRST.includes(t.value))]
}

export default function CandidateProfileSheet({ open, onOpenChange, candidateId, jobId, hasPrev, hasNext, onNavigatePrev, onNavigateNext, onStageChanged, autoOpenScorecard, autoOpenScorecardStageId, autoOpenScorecardId, onScorecardOpened, onScorecardChange, currentIndex, totalCount, asPage = false }: CandidateProfileSheetProps) {
  const summaryQueryClient = useQueryClient()
  const { canEditCandidates, isAdmin, isWorkspaceOwner, isPlatformAdmin } = usePermissions()
  const navigate = useNavigate()
  
  const { organizationId, user } = useAuth()
  const { isHiringManagerOnJob, isInterviewerOnJob, jobRole } = useJobRole(jobId)
  const { canManageJob } = useJobManage(jobId)
  // Who may close the job: the jobs update rule (admins, its Recruiter or Sourcer).
  const canCloseJob = canManageJob || jobRole === 'sourcer'
  const isRestrictedViewer = (isHiringManagerOnJob || isInterviewerOnJob) && !isAdmin && !isWorkspaceOwner && !isPlatformAdmin
  // Phones (below the shell's 640px line) get their own header, stage dropdown and tab order.
  const isPhone = useIsMobile()
  const [loading, setLoading] = useState(false)
  const [candidate, setCandidate] = useState<any | null>(null)
  const [jobCandidate, setJobCandidate] = useState<any | null>(null)
  const [jobCandidateId, setJobCandidateId] = useState<string | null>(null)
  const createdByUserId = (candidate as any)?.created_by || (jobCandidate as any)?.added_by || null
  const { name: createdByName } = useUserDisplayName(createdByUserId)

  const [job, setJob] = useState<any | null>(null)
  const [activeTab, setActiveTab] = useState<'job' | 'application' | 'resume' | 'fit' | 'scorecards' | 'activity' | 'offer' | 'rejection-details' | 'onboarding'>('job')
  const [rightActiveTab, setRightActiveTab] = useState<'chat' | 'feed' | 'notes' | 'emails' | 'reminders' | 'insights'>('insights')
  
  const [workExperience, setWorkExperience] = useState<CandidateWorkExperience[]>([])
  const [education, setEducation] = useState<CandidateEducation[]>([])
  const [certifications, setCertifications] = useState<CandidateCertification[]>([])
  const [editOpen, setEditOpen] = useState(false)
  const [downloadOpen, setDownloadOpen] = useState(false)
  const [addTransferOpen, setAddTransferOpen] = useState(false)
  const jobClient = useJobClient(jobId)
  const [refSheetOpen, setRefSheetOpen] = useState(false)
  const [refStageName, setRefStageName] = useState<string | null>(null)
  const [editLoading, setEditLoading] = useState(false)
  const { updateAssociationStatus, moveAssociationToStage, createAssociationAndMove } = usePipelineActions()
  const [associationId, setAssociationId] = useState<string | null>(null)
  const [associationStatus, setAssociationStatus] = useState<'active' | 'rejected' | 'hired' | 'offer' | null>(null)
  const [isFavorite, setIsFavorite] = useState(false)
  // When they applied through a form (null when added by the team): phones show the application first.
  const [assocAppliedAt, setAssocAppliedAt] = useState<string | null>(null)
  const [appliedVia, setAppliedVia] = useState<string | null>(null)
  const [currentStageId, setCurrentStageId] = useState<string | null>(null)
  const [enteredStageAt, setEnteredStageAt] = useState<string | null>(null)
  const [stageWindowStartAt, setStageWindowStartAt] = useState<string | null>(null)
  const [rejectionDetails, setRejectionDetails] = useState<{
    rejectedAt: string | null;
    rejectedByName: string | null;
    rejectionReason: { id: string; name: string; category: string } | null;
    rejectionNotes: string | null;
    rejectionEmailSentAt: string | null;
    rejectionEmailScheduledFor: string | null;
  } | null>(null)
  const [offerDetails, setOfferDetails] = useState<{
    offeredAt: string | null;
    offeredByName: string | null;
  } | null>(null)
  // Single source of truth for the offer approval run + canMarkHired
  const offerApproval = useOfferApprovalSummary(candidateId, jobId)
  // Offers are for admins, the job's Recruiter and Hiring manager (and its
  // approvers); everyone else sees the stage, never the offer.
  const { canViewOffers, isLoading: canViewOffersLoading } = useCanViewOffers(jobId)
  const tabFromLink = useRef(false)
  const [hiredDetails, setHiredDetails] = useState<{
    hiredAt: string | null;
    hiredByName: string | null;
    startDate: string | null;
    reqId: string | null;
  } | null>(null)
  const [viewingScorecardId, setViewingScorecardId] = useState<string | null>(null)
  const [viewingScorecard, setViewingScorecard] = useState<any>(null)
  const [movingStageId, setMovingStageId] = useState<string | null>(null)
  const [emailComposerOpen, setEmailComposerOpen] = useState(false)
  const [emailComposerMode, setEmailComposerMode] = useState<'compose' | 'reply' | 'forward'>('compose')
  const [emailComposerSubject, setEmailComposerSubject] = useState<string | undefined>(undefined)
  const [emailComposerBody, setEmailComposerBody] = useState<string | undefined>(undefined)
  const [emailComposerTo, setEmailComposerTo] = useState<string | undefined>(undefined)
  const [emailComposerCc, setEmailComposerCc] = useState<string | undefined>(undefined)
  const [emailComposerReplyToId, setEmailComposerReplyToId] = useState<string | undefined>(undefined)
  
  // Use the candidate resolver to get the correct ID for attachments
  const { independentCandidateId } = useCandidateResolver(candidateId)
  const { attachments, uploadAttachment: uploadResume, isUploading: isResumeUploading, deleteAttachment, downloadAttachment } = useCandidateAttachments(independentCandidateId || '')
  const [uploadingFiles, setUploadingFiles] = useState<string[]>([])
  const handleSidebarFiles = async (files: File[]) => {
    for (const f of files) {
      const limit = uploadLimit(f)
      if (f.size > limit.bytes) { toast({ title: 'File too large', description: `${f.name} is over ${limit.label}, the limit for ${limit.what}.`, variant: 'destructive' }); continue }
      setUploadingFiles((u) => [...u, f.name])
      try { await uploadResume(f, false) } catch { /* toast shown by hook */ } finally { setUploadingFiles((u) => u.filter((n) => n !== f.name)) }
    }
  }
  const { isEnabled: whatsAppEnabled, messageTemplate: whatsAppTemplate } = useWhatsAppEnabled()
  const [whatsAppTemplateSentAt, setWhatsAppTemplateSentAt] = useState<string | null>(null)

// Hiring plan stages for vertical accordion
const { loadHiringPlanInstances } = useJobHiringPlan()
const { insights: fitInsights } = useCandidateFitInsights(candidateId, jobId)
const { urls: candidateUrls } = useCandidateUrls(independentCandidateId || candidateId || '')
const daysInStage = useMemo(() => {
  if (!enteredStageAt) return null
  const ms = Date.now() - new Date(enteredStageAt).getTime()
  if (Number.isNaN(ms) || ms < 0) return 0
  return Math.floor(ms / 86_400_000)
}, [enteredStageAt])
// Activity feed — one source for the feed, the card subtitle, the sidebar and the tab badge.
const activity = useCandidateActivity(candidateId, jobId)

type PlanStageOption = { jhsId: string; stage: JobStage; position: number }
const [planStages, setPlanStages] = useState<PlanStageOption[]>([])
// Stages taken out of the plan (2026-12-02): never offered as a stage, but
// their interviews and scorecards stay on the profile under their names.
const [removedStages, setRemovedStages] = useState<PlanStageOption[]>([])
const [openStageId, setOpenStageId] = useState<string | null>(null)

// Scorecards
const { rows: myScorecards, byStage: myScorecardsByStage, upsertMyScorecard, refetch: refetchScorecards, deleteMyScorecard } = useMyScorecards(associationId)
const [scoreOpen, setScoreOpen] = useState(false)
// Interview notes step 5b: the Scorecards card's line under your name and its Retry.
const [scoreInitialTab, setScoreInitialTab] = useState<'resume' | 'transcript' | undefined>(undefined)
const myInterviewNotes = useMyInterviewNotes(associationId, user?.id)
const handleRetryNotes = async (bookingId: string) => {
  try {
    await retryInterviewNotes(bookingId)
  } catch (e) {
    sonnerToast(e instanceof Error ? e.message : "Couldn't ask Gio to redo the notes.")
  }
  await myInterviewNotes.refetch()
}
const [scoreStageInstId, setScoreStageInstId] = useState<string | null>(null)
const [scoreStageName, setScoreStageName] = useState<string | undefined>(undefined)
// Set from a `?focus=my-scorecard` deep link — opens the current-stage scorecard editor once the stage is resolved.
const [pendingFocusMyScorecard, setPendingFocusMyScorecard] = useState(false)
const [approvalFocus, setApprovalFocus] = useState(false)
// Bump to force per-stage useAllStageScorecards instances to refetch after a save/delete.
const [scorecardsRefreshNonce, setScorecardsRefreshNonce] = useState(0)
const bumpScorecardsRefresh = () => setScorecardsRefreshNonce((n) => n + 1)
const scorecardSummary = useAssociationScorecardSummary(associationId, scorecardsRefreshNonce)

// The client's answer on a shared dossier — pill on every tab, banner in Job Overview.
const { verdict: clientVerdict, resolve: resolveClientVerdict } = useClientVerdict(associationId)

// Active stage for the Scorecards tab + sidebar (real data wiring)
const activeStageOption = useMemo(() => {
  if (!currentStageId) return null
  const sorted = [...planStages].sort((a, b) => a.position - b.position)
  return sorted.find(s => s.jhsId === currentStageId) ?? null
}, [planStages, currentStageId])
const activeStageInstanceId = activeStageOption?.jhsId ?? null

const { scorecards: activeStageScorecards } = useAllStageScorecards(
  activeStageInstanceId,
  associationId,
  scorecardsRefreshNonce,
)
// All scorecards across every stage of this application, so scorecards from
// earlier stages stay visible after the candidate advances.
const { scorecards: allScorecards } = useAssociationScorecards(
  associationId,
  scorecardsRefreshNonce,
)

const { pending: pendingPanelists } = useStagePendingPanelists(
  activeStageInstanceId,
  associationId,
  scorecardsRefreshNonce,
)

// Per-stage scorecard requirement (drives banners + Request actions).
const scorecardRequirement = useStageScorecardRequirement(
  activeStageInstanceId,
  associationId,
  scorecardsRefreshNonce,
)

const handleRequestScorecard = async (interviewerUserId?: string, stageInstanceId?: string) => {
  const stageId = stageInstanceId || activeStageInstanceId
  if (!stageId || !associationId) return
  const result = await requestScorecard({
    associationId,
    jobHiringStageId: stageId,
    interviewerUserIds: interviewerUserId ? [interviewerUserId] : undefined,
  })
  if (!result.ok) {
    toast({
      title: "Couldn't send request",
      description: result.error || 'Please try again.',
      variant: 'destructive',
    })
    return
  }
  toast({
    title: interviewerUserId ? 'Scorecard requested' : 'Scorecard requests sent',
    description: `Sent ${result.sent ?? 0} email${(result.sent ?? 0) === 1 ? '' : 's'}.`,
  })
  scorecardRequirement.refresh()
  appRequirements.refresh()
  bumpScorecardsRefresh()
}

// Open the current-stage scorecard editor for the current user (the "Complete scorecard" path).
const handleCompleteMyScorecard = (stageInstanceId?: string) => {
  const target = stageInstanceId
    ? planStages.find(p => p.jhsId === stageInstanceId) ?? activeStageOption
    : activeStageOption
  if (!target) return
  setScoreStageInstId(target.jhsId)
  setScoreStageName(target.stage.stage_name)
  setActiveTab('scorecards')
  setScoreOpen(true)
}

// Consume the `?focus=my-scorecard` deep link once the active stage is resolved.
useEffect(() => {
  if (!pendingFocusMyScorecard) return
  if (!activeStageOption) return
  setPendingFocusMyScorecard(false)
  handleCompleteMyScorecard()
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [pendingFocusMyScorecard, activeStageOption?.jhsId])


const ratingToVerdict = (r?: string | null): SubmittedVerdict | null => {
  switch (r) {
    case 'strong_yes': return { label: 'Strong yes', tone: 'green' }
    case 'yes':        return { label: 'Yes', tone: 'green' }
    case 'lean_yes':   return { label: 'Lean yes', tone: 'yellow' }
    case 'lean_no':    return { label: 'Lean no', tone: 'orange' }
    case 'strong_no':  return { label: 'Strong no', tone: 'red' }
    case 'no':         return { label: 'No', tone: 'red' }
    case 'definitely_no': return { label: 'Definitely no', tone: 'red' }
    default: return null
  }
}

const submittedScorecardRows: SubmittedScorecardRow[] = useMemo(() => {
  const stageNameById = new Map([...planStages, ...removedStages].map(p => [p.jhsId, p.stage.stage_name]))
  const positionById = new Map(planStages.map(p => [p.jhsId, p.position]))
  return allScorecards
    .filter(s => !s.is_ai_draft && !!s.rating)
    .slice()
    .sort((a, b) => {
      const pa = positionById.get(a.stage_instance_id) ?? 0
      const pb = positionById.get(b.stage_instance_id) ?? 0
      if (pa !== pb) return pb - pa
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    })
    .map(s => ({
      id: s.id,
      name: s.author_name || s.author_email || 'Reviewer',
      meta: stageNameById.get(s.stage_instance_id) ?? null,
      verdict: ratingToVerdict(s.rating),
      feedback: s.general_overview,
      isMine: s.created_by === user?.id,
      scores: (s as any).criterion_scores ?? [],
      submittedAt: s.updated_at,
    }))
}, [allScorecards, planStages, removedStages, user?.id])

// Application-wide requirement data: keeps pending/required scorecards from
// earlier stages visible after the candidate advances.
const currentStagePosition = activeStageOption?.position ?? null
const appRequirements = useApplicationScorecardRequirements(
  associationId,
  jobId,
  currentStagePosition,
  scorecardsRefreshNonce,
)

// Stage groups for the Job overview Scorecards card: current stage first, then
// earlier stages descending by position.
const scorecardStageGroups: ScorecardStageGroup[] = useMemo(() => {
  const reached = planStages
    .filter(p => currentStagePosition == null || p.position <= currentStagePosition)
    .slice()
    .sort((a, b) => b.position - a.position)
  const byStage: Record<string, typeof allScorecards> = {}
  for (const s of allScorecards) {
    if (!s.stage_instance_id) continue
    ;(byStage[s.stage_instance_id] ||= []).push(s)
  }
  const groups: ScorecardStageGroup[] = reached.map(p => {
    const req = appRequirements.byStage[p.jhsId]
    return {
      stageInstanceId: p.jhsId,
      stageName: p.stage.stage_name,
      isCurrent: p.jhsId === activeStageInstanceId,
      scorecards: byStage[p.jhsId] || [],
      pending: req?.pending ?? [],
      required: !!req?.requireScorecard,
      totalExpected: req?.totalExpected ?? 0,
    }
  })
  // Scorecards filed under a stage that left the plan stay, after the rest.
  for (const p of removedStages) {
    const cards = byStage[p.jhsId] || []
    if (!cards.length) continue
    groups.push({
      stageInstanceId: p.jhsId,
      stageName: p.stage.stage_name,
      isCurrent: false,
      removed: true,
      scorecards: cards,
      pending: [],
      required: false,
      totalExpected: 0,
    })
  }
  return groups
}, [planStages, removedStages, currentStagePosition, allScorecards, appRequirements.byStage, activeStageInstanceId])


// Dismiss AI draft scorecard
// C13 (Block B §16, Pattern 1): dismissing deletes the AI draft and its answers.
const handleDismissAiDraft = async (scorecardId: string) => {
  const name = (candidate?.candidate_name || '').trim()
  const ok = await confirmDestructive({
    title: name ? `Dismiss the AI draft scorecard for ${name}?` : 'Dismiss this AI draft scorecard?',
    description: 'The draft and the answers it suggested are deleted. Submitted scorecards and the transcript it was drafted from stay. This can\u2019t be undone.',
    confirmLabel: 'Dismiss draft',
  })
  if (!ok) return
  try {
    // Delete question responses first (FK constraint)
    await (supabase as any)
      .from('scorecard_question_responses')
      .delete()
      .eq('scorecard_id', scorecardId);
    // Delete the AI draft scorecard
    const { error } = await (supabase as any)
      .from('job_stage_scorecards')
      .delete()
      .eq('id', scorecardId)
      .eq('is_ai_draft', true);
    if (error) throw error;
  } catch {
    toast({ variant: 'destructive', title: 'Couldn\u2019t dismiss the draft', description: 'It\u2019s still there; try again.' })
    return
  }
  await refetchScorecards();
  bumpScorecardsRefresh();
  toast({ title: 'AI draft dismissed' });
};

// Fetch scorecard template visibility for the active scorecard stage
const { data: scorecardTemplateVisibility } = useQuery({
  queryKey: ['scorecard-visibility', scoreStageInstId],
  queryFn: async () => {
    const { data } = await supabase
      .from('stage_scorecard_templates')
      .select('visibility')
      .eq('job_hiring_stage_id', scoreStageInstId!)
      .maybeSingle()
    return (data?.visibility as 'private' | 'public') || 'private'
  },
  enabled: !!scoreStageInstId
})

// Schedule Interview
const [scheduleOpen, setScheduleOpen] = useState(false)
const [scheduleStageId, setScheduleStageId] = useState<string | null>(null)
const [scheduleStageName, setScheduleStageName] = useState<string>('')
const [oldBookingId, setOldBookingId] = useState<string | null>(null)
// Add interview (2026-12-28): one more interview at the stage, with this person.
const [scheduleWithUserId, setScheduleWithUserId] = useState<string | null>(null)

// Rejection Dialog
const [rejectionDialogOpen, setRejectionDialogOpen] = useState(false)

// Offer Form Sheet
const [offerFormOpen, setOfferFormOpen] = useState(false)
const [editingOffer, setEditingOffer] = useState<{ id: string; form_id: string; field_values: Record<string, any>; opening_id?: string | null } | null>(null)
const [markHiredOpen, setMarkHiredOpen] = useState(false)
// Changing a hire (2026-10-23): admins only, from the profile's actions menu.
const [changeCreditOpen, setChangeCreditOpen] = useState(false)
const hireCredit = useHireCredit(associationId, associationStatus === 'hired')
const canChangeHire = useCanChangeHire(jobId).data === true
const creditNames = usePeopleNames([hireCredit.data?.sourcerId, hireCredit.data?.recruiterId])
// Send to Gio Academy (2026-12-14): Virgilio's own hires, by admins and the job's Recruiter.
const academyHire = useAcademyHire(associationId, associationStatus === 'hired')
const sendToAcademy = useSendToAcademy(associationId)
const handleSendToAcademy = async () => {
  if (sendToAcademy.isPending) return
  try {
    await sendToAcademy.mutateAsync()
    sonnerToast(`${candidate?.first_name || 'The hire'} was sent to Gio Academy`, { description: 'Gio Academy sets up their record and plans.' })
  } catch (e) {
    sonnerToast(academySendMessage(e))
  }
}

// Simple schedule interview (not stage-specific)
const [simpleScheduleOpen, setSimpleScheduleOpen] = useState(false)
// Schedule interview: in the current stage when there is one, otherwise the simple sheet.
// Used by the stage actions and by the empty Activity tab.
const openScheduleInterview = () => {
  const sorted = [...planStages].sort((a, b) => a.position - b.position)
  const current = currentStageId ? sorted.find(st => st.jhsId === currentStageId) ?? null : null
  if (current && associationId) {
    setOldBookingId(null)
    setScheduleWithUserId(null)
    setScheduleStageId(current.jhsId)
    setScheduleStageName(current.stage.stage_name)
    setScheduleOpen(true)
  } else {
    setSimpleScheduleOpen(true)
  }
}

// Offer delete warning dialog
// Rejecting from Offer: the offer letters go only once the rejection is
// actually submitted, never when the reject form merely opens (2026-10-13).
const deleteOffersOnReject = useRef(false)
// C7: rejecting from Offer folds the offer warning into the reject form.
const [offerNoticeForReject, setOfferNoticeForReject] = useState(false)
// Stage automations query for lightning icon

// Stage automations query for lightning icon
const { data: stageAutomations } = useQuery({
  queryKey: ['job-stage-automations', jobId],
  queryFn: async () => {
    const { data, error } = await supabase
      .from('stage_automations')
      .select('id, job_hiring_stage_id, is_active')
      .eq('is_active', true);
    
    if (error) throw error;
    return data || [];
  },
  enabled: !!jobId && open
});

const stageHasAutomation = useMemo(() => {
  const map = new Map<string, boolean>();
  if (stageAutomations) {
    stageAutomations.forEach(automation => {
      map.set(automation.job_hiring_stage_id, true);
    });
  }
  return map;
}, [stageAutomations]);

  // Resume helpers
  const resumeAttachment = attachments.find((a) => a.is_resume)
  const replaceResumeInputRef = useRef<HTMLInputElement>(null)
  // Upload → Gio re-reads → Gio Fit re-scores, shown on the Resume tab and the sidebar file row.
  const resumeRefresh = useResumeRefresh(independentCandidateId || candidateId)
  const resumeStatusLine = resumeRefresh.status ? <ResumeStatusLine status={resumeRefresh.status} compact /> : undefined
  // C17: a new résumé deletes the old one, so ask first when one is on file.
  const replaceResume = async (file: File) => {
    const ok = await confirmReplaceResume({
      candidateName: candidate?.candidate_name,
      oldFileName: resumeAttachment?.file_name,
      newFileName: file.name,
      hasResume: !!resumeAttachment,
    })
    if (!ok) return false
    // The upload re-reads the resume and then re-scores Gio Fit on every
    // active job (this one included); scoring here first would score the old
    // profile (2026-10-17).
    void resumeRefresh.run(file, () => uploadResume(file, true))
    return true
  }
  const handleReplaceResumeChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget
    const file = e.target.files?.[0]
    input.value = ''
    if (file) await replaceResume(file)
  }
  const handleDeleteResume = async () => {
    if (!resumeAttachment) return
    if (!(await confirmDeleteResume({ candidateName: candidate?.candidate_name, fileName: resumeAttachment.file_name }))) return
    await deleteAttachment(resumeAttachment.id, resumeAttachment.file_url)
  }

  const handleToggleFavorite = async () => {
    if (!associationId) return
    const newValue = !isFavorite
    setIsFavorite(newValue)
    const { error } = await supabase
      .from('job_candidate_associations')
      .update({ is_favorite: newValue } as any)
      .eq('id', associationId)
    if (error) {
      setIsFavorite(!newValue)
      toast({ title: 'Error', description: 'Failed to update favorite status.', variant: 'destructive' })
    }
    onStageChanged?.()
  }

  // WhatsApp template handler — first click per association resolves the template
  const handleWhatsAppClick = async (phone: string) => {
    // If no template, no association, or already sent — open plain URL
    if (!whatsAppTemplate || !associationId || whatsAppTemplateSentAt) {
      const url = buildWhatsAppUrl(phone)
      if (url) window.open(url, '_blank')
      return
    }

    // Resolve placeholders
    const senderProfile = user?.id
      ? await supabase
          .from('profiles')
          .select('first_name, last_name, email, title, phone, linkedin_url')
          .eq('user_id', user.id)
          .maybeSingle()
          .then((r) => r.data)
      : null

    // Get org name from the job's organization
    const orgName = job?.organization?.name ?? ''

    const placeholderData = buildPlaceholderData({
      candidate: candidate
        ? {
            candidate_name: candidate.candidate_name,
            email: candidate.email,
            phone: candidate.phone,
            location_city: candidate.location_city,
            location_state: candidate.location_state,
            location_country: candidate.location_country,
          }
        : undefined,
      job: job ? { title: job.title, department: job.department, location: job.location } : undefined,
      sender: senderProfile
        ? {
            first_name: senderProfile.first_name ?? undefined,
            last_name: senderProfile.last_name ?? undefined,
            email: senderProfile.email ?? user?.email ?? undefined,
            title: senderProfile.title ?? undefined,
            phone: senderProfile.phone ?? undefined,
            linkedin_url: senderProfile.linkedin_url ?? undefined,
          }
        : undefined,
      organizationName: orgName,
    })

    const resolvedText = stripHtmlToPlainText(renderTemplate(whatsAppTemplate, placeholderData))
    const url = buildWhatsAppUrl(phone, resolvedText)
    if (url) window.open(url, '_blank')

    // Mark as sent
    await supabase
      .from('job_candidate_associations' as any)
      .update({ whatsapp_template_sent_at: new Date().toISOString() })
      .eq('id', associationId)
    setWhatsAppTemplateSentAt(new Date().toISOString())
  }

  useEffect(() => {
    if (open) {
      // Honor `?tab=...` so email/deep-links land on the right tab.
      let initialTab: typeof activeTab = 'job'
      let focusMine = false
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search)
        const tabParam = params.get('tab')
        // Emails live in the Activity tab since 2026-10-19.
        if (tabParam === 'communications' || tabParam === 'emails' || tabParam === 'activity') initialTab = 'activity'
        else if (tabParam === 'scorecards') initialTab = 'scorecards'
        else if (tabParam === 'fit') initialTab = 'fit'
        // The Overview tab was removed — its old link resolves to Job overview.
        else if (tabParam === 'overview') initialTab = 'job'
        // The Comments tab became the Comments card on Job overview (2026-10-19).
        else if (tabParam === 'comments') initialTab = 'job'
        else if (tabParam === 'offer') initialTab = 'offer'
        else if (tabParam === 'job' || tabParam === 'resume' || tabParam === 'onboarding' || tabParam === 'rejection-details') initialTab = tabParam
        focusMine = params.get('focus') === 'my-scorecard'
        // ?focus=approval (Slack, the bell, the approval email): the Offer tab's
        // approvals, scrolled to whose turn it is.
        const focusApproval = params.get('focus') === 'approval'
        if (focusApproval) initialTab = 'offer'
        setApprovalFocus(focusApproval)
        // A link that names a tab (a scorecard email) keeps it, whatever the status.
        tabFromLink.current = !!tabParam || focusApproval
      }
      setActiveTab(initialTab)
      if (focusMine) {
        // Defer to the next tick so the tab has mounted before we open the editor.
        setTimeout(() => {
          setPendingFocusMyScorecard(true)
        }, 0)
      }
    }
    
    // CRITICAL: Clear stale data immediately when candidateId changes to prevent race conditions
    // This fixes a data integrity bug where booking links could contain wrong candidate info
    setCandidate(null)
    setAssociationId(null)
    setAssocAppliedAt(null)
    setAppliedVia(null)
    setAssociationStatus(null)
    setIsFavorite(false)
    setCurrentStageId(null)
    setEnteredStageAt(null)
    setRejectionDetails(null)
    setOfferDetails(null)
    setHiredDetails(null)
    setJobCandidate(null)
    setJobCandidateId(null)
    setWhatsAppTemplateSentAt(null)
    
    const load = async () => {
      if (!open || !candidateId) return
      setLoading(true)
      try {
        const { data } = await supabase
          .from('candidates')
          .select('*')
          .eq('id', candidateId)
          .single()
        setCandidate(data || null)

        // Fetch work experience, education, and certifications for PDF export
        const [weRes, eduRes, certRes] = await Promise.all([
          supabase.from('candidate_work_experience').select('*').eq('candidate_id', candidateId).order('start_date', { ascending: false }),
          supabase.from('candidate_education').select('*').eq('candidate_id', candidateId).order('start_date', { ascending: false }),
          supabase.from('candidate_certifications').select('*').eq('candidate_id', candidateId).order('year_obtained', { ascending: false }),
        ])
        setWorkExperience((weRes.data || []) as CandidateWorkExperience[])
        setEducation((eduRes.data || []) as CandidateEducation[])
        setCertifications((certRes.data || []) as CandidateCertification[])
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [open, candidateId])

  // Auto-select status-specific tab when status changes (not when a link chose the tab)
  useEffect(() => {
    if (tabFromLink.current) return
    if (associationStatus === 'offer') {
      if (canViewOffers) setActiveTab('offer')
    }
    else if (associationStatus === 'hired') setActiveTab('onboarding')
    else if (associationStatus === 'rejected') setActiveTab('rejection-details')
  }, [associationStatus, canViewOffers])

  // Onboarding and Rejection details only open for a candidate in that state.
  useEffect(() => {
    if (!associationStatus) return
    if (activeTab === 'onboarding' && associationStatus !== 'hired') setActiveTab('job')
    if (activeTab === 'rejection-details' && associationStatus !== 'rejected') setActiveTab('job')
  }, [activeTab, associationStatus])

  // Someone outside the offer team never lands on the Offer tab.
  useEffect(() => {
    if (activeTab === 'offer' && jobId && !canViewOffersLoading && !canViewOffers) setActiveTab('job')
  }, [activeTab, jobId, canViewOffers, canViewOffersLoading])

  useEffect(() => {
    if (!open || !jobId) return
    ;(async () => {
      try {
        const all = await loadHiringPlanInstances(jobId, { includeRemoved: true })
        const stages = all.filter((s) => !s.removedAt)
        setPlanStages(stages)
        setRemovedStages(all.filter((s) => s.removedAt))
        if (stages && stages.length && openStageId === null) {
          setOpenStageId(stages[0].stage.id)
        }
      } catch (e) {
        console.error('Failed to load hiring plan stages', e)
      }
    })()
  }, [open, jobId, loadHiringPlanInstances])

  // Ensure the accordion opens the CURRENT stage by default and when stage changes
  useEffect(() => {
    if (!open || planStages.length === 0) return
    if (currentStageId) {
      const current = planStages.find(s => s.jhsId === currentStageId)
      if (current) {
        setOpenStageId(current.stage.id)
        return
      }
    }
    if (openStageId === null) {
      setOpenStageId(planStages[0].stage.id)
    }
    
    // Auto-open scorecard if requested via URL param
    if (autoOpenScorecard && associationId) {
      // Use the specific stage from URL if provided, otherwise fallback to current stage
      const targetStageId = autoOpenScorecardStageId || currentStageId
      if (targetStageId) {
        const targetStage = planStages.find(s => s.jhsId === targetStageId)
        if (targetStage && supportsScorecard(targetStage.stage.stage_type)) {
          setScoreStageInstId(targetStageId)
          setScoreStageName(targetStage.stage.stage_name)
          setScoreOpen(true)
          onScorecardOpened?.()
        }
      }
    }
  }, [open, planStages, currentStageId, autoOpenScorecard, autoOpenScorecardStageId, associationId])

  // Auto-open existing scorecard from URL ?scorecard=<id>
  useEffect(() => {
    if (!open || !autoOpenScorecardId || !associationId || planStages.length === 0) return
    if (scoreOpen && viewingScorecardId === autoOpenScorecardId) return
    let cancelled = false
    ;(async () => {
      const { data, error } = await supabase
        .from('job_stage_scorecards')
        .select('id, stage_instance_id, candidate_id')
        .eq('id', autoOpenScorecardId)
        .maybeSingle()
      if (cancelled || error || !data) return
      // Tampering / cross-candidate guard
      if (candidateId && data.candidate_id && data.candidate_id !== candidateId) return
      const targetStage = planStages.find(s => s.jhsId === data.stage_instance_id)
      if (!targetStage || !supportsScorecard(targetStage.stage.stage_type)) return
      setScoreStageInstId(data.stage_instance_id)
      setScoreStageName(targetStage.stage.stage_name)
      setViewingScorecardId(autoOpenScorecardId)
      setScoreOpen(true)
    })()
    return () => { cancelled = true }
  }, [open, autoOpenScorecardId, associationId, planStages, candidateId])

  useEffect(() => {
    const loadRelated = async () => {
      if (!open || !candidate || !jobId) return
      // Load job info
      const { data: jobData } = await supabase
        .from('jobs')
        .select('id, title, description, skills, skill_priorities, must_have_skills, department, department_id, location, additional_locations, status, organization_id')
        .eq('id', jobId)
        .maybeSingle()
      // If the denormalized department text is missing, resolve the name from departments
      if (jobData && !jobData.department && jobData.department_id) {
        const { data: dept } = await (supabase as any)
          .from('departments')
          .select('name')
          .eq('id', jobData.department_id)
          .maybeSingle()
        if (dept?.name) (jobData as any).department = dept.name
      }
      setJob(jobData || null)

      // Job candidate data is now merged with the global candidate data
      // No separate job_candidates table lookup needed
      setJobCandidate(candidate)
      setJobCandidateId(candidate.id)

      // Resolve association for status/actions
      if (candidateId) {
        const { data: assoc } = await supabase
          .from('job_candidate_associations')
          .select(`
            id, 
            status, 
            current_stage_id,
            entered_stage_at,
            created_at,
            rejected_at,
            rejected_by,
            rejection_notes,
            rejection_email_sent_at,
            rejection_email_scheduled_for,
            rejection_reason:rejection_reasons(id, name, category),
            offered_at,
            offered_by,
            hired_at,
            hired_by,
            hire_start_date,
            opening:job_openings!job_candidate_associations_opening_id_fkey(req_id),
            whatsapp_template_sent_at,
            is_favorite,
            applied_at
          `)
          .eq('job_id', jobId)
          .eq('candidate_id', candidateId)
          .maybeSingle()
        setAssociationId(assoc?.id ?? null)
        setAssociationStatus((assoc?.status as any) ?? null)
        setCurrentStageId((assoc as any)?.current_stage_id ?? null)
        setEnteredStageAt((assoc as any)?.entered_stage_at ?? null)
        setStageWindowStartAt((assoc as any)?.entered_stage_at ?? (assoc as any)?.created_at ?? null)
        setWhatsAppTemplateSentAt((assoc as any)?.whatsapp_template_sent_at ?? null)
        setIsFavorite((assoc as any)?.is_favorite ?? false)
        setAssocAppliedAt((assoc as { applied_at?: string | null } | null)?.applied_at ?? null)
        // Where the application came from (2026-11-12), with the teammate who shared the link.
        setAppliedVia(assoc?.id ? await appliedViaFor(assoc.id) : null)
        
        // Set rejection details if rejected
        if (assoc?.status === 'rejected' && assoc?.rejected_at) {
          // Get rejected_by user name
          let rejectedByName = null
          if (assoc.rejected_by) {
            const { data: profile } = await supabase
              .from('profiles')
              .select('first_name, last_name')
              .eq('user_id', assoc.rejected_by)
              .maybeSingle()
            if (profile) {
              rejectedByName = [profile.first_name, profile.last_name].filter(Boolean).join(' ') || null
            }
          }
          setRejectionDetails({
            rejectedAt: assoc.rejected_at,
            rejectedByName,
            rejectionReason: assoc.rejection_reason as any,
            rejectionNotes: (assoc as any).rejection_notes || null,
            rejectionEmailSentAt: assoc.rejection_email_sent_at,
            rejectionEmailScheduledFor: assoc.rejection_email_scheduled_for,
          })
        } else {
          setRejectionDetails(null)
        }
        
        // Set offer details if in offer status
        if (assoc?.status === 'offer') {
          let offeredByName = null
          if ((assoc as any).offered_by) {
            const { data: profile } = await supabase
              .from('profiles')
              .select('first_name, last_name')
              .eq('user_id', (assoc as any).offered_by)
              .maybeSingle()
            if (profile) {
              offeredByName = [profile.first_name, profile.last_name].filter(Boolean).join(' ') || null
            }
          }
          setOfferDetails({
            offeredAt: (assoc as any).offered_at,
            offeredByName,
          })
        } else {
          setOfferDetails(null)
        }
        
        // Set hired details if hired
        if (assoc?.status === 'hired') {
          let hiredByName = null
          if ((assoc as any).hired_by) {
            const { data: profile } = await supabase
              .from('profiles')
              .select('first_name, last_name')
              .eq('user_id', (assoc as any).hired_by)
              .maybeSingle()
            if (profile) {
              hiredByName = [profile.first_name, profile.last_name].filter(Boolean).join(' ') || null
            }
          }
          setHiredDetails({
            hiredAt: (assoc as any).hired_at,
            hiredByName,
            startDate: (assoc as any).hire_start_date,
            reqId: (assoc as any).opening?.req_id || null,
          })
        } else {
          setHiredDetails(null)
        }
      }
    }
    loadRelated()
  }, [open, candidate, jobId, candidateId])

  // Fetch specific scorecard when viewing another user's submission
  useEffect(() => {
    const fetchViewingScorecard = async () => {
      if (viewingScorecardId && scoreOpen) {
        const { data } = await supabase
          .from('job_stage_scorecards')
          .select('*')
          .eq('id', viewingScorecardId)
          .single()
        setViewingScorecard(data || null)
      } else {
        setViewingScorecard(null)
      }
    }
    fetchViewingScorecard()
  }, [viewingScorecardId, scoreOpen])

  const handleUpdateCandidate = async (candidateData: any) => {
    if (!candidateId) return
    setEditLoading(true)
    try {
      // Update the global candidate record
      const { notes, ...globalCandidateData } = candidateData
      
      // Filter out any fields that don't belong in the candidates table
      const allowedCandidateFields = {
        candidate_name: globalCandidateData.candidate_name,
        email: globalCandidateData.email,
        phone: globalCandidateData.phone,
        current_job_title: (globalCandidateData as Record<string, unknown>).current_job_title ?? (globalCandidateData as Record<string, unknown>).current_role,
        company_current: (globalCandidateData as Record<string, unknown>).company_current ?? (globalCandidateData as Record<string, unknown>).current_company,
        location_country: globalCandidateData.location_country,
        location_state: globalCandidateData.location_state,
        location_city: globalCandidateData.location_city,
        salary_amount: globalCandidateData.salary_amount,
        salary_currency: globalCandidateData.salary_currency,
        salary_period: globalCandidateData.salary_period,
        profile_summary: globalCandidateData.profile_summary,
        linkedin_url: globalCandidateData.linkedin_url,
        skills: globalCandidateData.skills
      }
      
      // Primary email and phone go first; the other emails and phones on
      // file (Apollo, résumés) are kept instead of being wiped by the edit.
      Object.assign(allowedCandidateFields, await contactListsWithPrimary(
        candidateId, globalCandidateData.email, globalCandidateData.phone))

      // Remove undefined values
      const filteredCandidateData = Object.fromEntries(
        Object.entries(allowedCandidateFields).filter(([_, value]) => value !== undefined)
      )
      
      const { data, error } = await supabase
        .from('candidates')
        .update(filteredCandidateData)
        .eq('id', candidateId)
        .select('*')
        .single()
      if (error) throw error
      
      // Update association notes if provided
      if (notes !== undefined && associationId) {
        await supabase
          .from('job_candidate_associations')
          .update({ notes })
          .eq('id', associationId)
      }
      
      setCandidate(data)
      setJobCandidate(data)
      toast({ title: 'Success', description: 'Candidate updated successfully' })
      setEditOpen(false)
      // Trigger AI fit analysis refresh
      triggerFitAnalysis(candidateId, jobId)
    } catch (err) {
      console.error('Error updating candidate:', err)
      toast({ title: 'Error', description: 'Failed to update candidate', variant: 'destructive' })
    } finally {
      setEditLoading(false)
    }
  }

  // Email Reply/Forward handlers
  const handleEmailReply = (email: EmailHistoryCardEmail) => {
    const isReceived = email.direction === 'received'
    setEmailComposerMode('reply')
    setEmailComposerTo(isReceived ? email.from_address : email.to_addresses[0])
    setEmailComposerSubject(getReplySubject(email.subject))
    setEmailComposerBody(formatQuotedReply(email))
    setEmailComposerCc(email.cc_addresses?.join(', ') || undefined)
    setEmailComposerReplyToId(email.id)
    setEmailComposerOpen(true)
  }

  const handleEmailForward = (email: EmailHistoryCardEmail) => {
    setEmailComposerMode('forward')
    setEmailComposerTo('')
    setEmailComposerSubject(getForwardSubject(email.subject))
    setEmailComposerBody(formatForwardedMessage(email))
    setEmailComposerCc(undefined)
    setEmailComposerReplyToId(email.id)
    setEmailComposerOpen(true)
  }

  // Reply / Forward from an email in the Activity feed: read the full message, then open the composer.
  const handleActivityEmail = async (emailLogId: string, mode: 'reply' | 'forward') => {
    const email = await fetchEmailForReply(emailLogId)
    if (!email) {
      toast({ title: 'Couldn\u2019t open that email', description: 'It may have been removed. Refresh the activity and try again.', variant: 'destructive' })
      return
    }
    if (mode === 'reply') handleEmailReply(email)
    else handleEmailForward(email)
  }

  const resetEmailComposer = () => {
    setEmailComposerMode('compose')
    setEmailComposerSubject(undefined)
    setEmailComposerBody(undefined)
    setEmailComposerTo(undefined)
    setEmailComposerCc(undefined)
    setEmailComposerReplyToId(undefined)
    setEmailComposerOpen(false)
  }

  const handleSetStatus = async (s: 'active' | 'rejected', opts?: { quiet?: boolean }) => {
    if (!associationId) return
    await updateAssociationStatus(associationId, s, opts)
    setAssociationStatus(s)
    if (s === 'active') setHiredDetails(null)
    onStageChanged?.()
  }

  const handleMoveToOffer = async () => {
    try {
      const now = new Date().toISOString()
      if (!associationId) {
        // If no association yet, create a basic one with status 'offer'
        if (candidateId) {
          const { data, error } = await supabase
            .from('job_candidate_associations')
            .insert([{
              job_id: jobId,
              candidate_id: candidateId,
              status: 'offer',
              offered_at: now,
              offered_by: user?.id,
            }])
            .select('id')
            .single()
          if (error) throw error
          setAssociationId(data!.id)
        } else {
          toast({ title: 'No candidate', description: 'Candidate not found for this job.', variant: 'destructive' })
          return
        }
      } else {
        // Update with offered_at and offered_by
        const { error } = await supabase
          .from('job_candidate_associations')
          .update({
            status: 'offer',
            offered_at: now,
            offered_by: user?.id,
          })
          .eq('id', associationId)
        if (error) throw error
      }

      setAssociationStatus('offer')
      setOfferDetails({
        offeredAt: now,
        offeredByName: null, // Current user's name would require profile lookup
      })
      onStageChanged?.()
    } catch (e) {
      console.error('Move to Offers failed:', e)
      toast({ title: 'Error', description: 'Could not move candidate to Job Offers.', variant: 'destructive' })
    }
  }
  
  const hasOfferLetters = async () => {
    if (!candidateId) return false
    if (associationStatus !== 'offer' && associationStatus !== 'hired') return false
    const { data: offers } = await supabase
      .from('offer_letters')
      .select('id')
      .eq('candidate_id', candidateId)
      .eq('job_id', jobId)
      .limit(1)
    return !!offers?.length
  }

  // Moving someone out of Offer deletes this job's offer letters, so it asks
  // first (Block B §16, Pattern 1). Rejecting says it inside the reject form.
  const checkOfferAndProceed = async (action: () => Promise<void>) => {
    if (!(await hasOfferLetters())) { await action(); return }
    const first = (candidate?.candidate_name || '').trim().split(/\s+/)[0] || 'this candidate'
    const ok = await confirmDestructive({
      title: `Delete ${first}\u2019s offer letters?`,
      description: `Moving ${first} out of Offer deletes their offer letters for ${job?.title || 'this job'}. Their profile and the rest of the application stay. This can\u2019t be undone.`,
      confirmLabel: 'Delete offer letters',
    })
    if (!ok) return
    await deleteOfferLetters()
    await action()
    if (activeTab === 'offer') setActiveTab('job')
  }

  const deleteOfferLetters = async () => {
    if (!candidateId) return
    await supabase
      .from('offer_letters')
      .delete()
      .eq('candidate_id', candidateId)
      .eq('job_id', jobId)
  }

  const doReturnToPipeline = async () => {
    if (!associationId) return
    try {
      const { error } = await supabase
        .from('job_candidate_associations')
        .update({
          status: 'active',
          offered_at: null,
          offered_by: null,
        })
        .eq('id', associationId)
      if (error) throw error
      
      setAssociationStatus('active')
      setOfferDetails(null)
      if (activeTab === 'offer') setActiveTab('job')
      toast({
        title: 'Returned to Pipeline',
        description: 'Candidate has been moved back to active status.',
      })
      onStageChanged?.()
    } catch (e) {
      console.error('Return to pipeline failed:', e)
      toast({ title: 'Error', description: 'Could not return candidate to pipeline.', variant: 'destructive' })
    }
  }

  const handleReturnToPipeline = () => {
    checkOfferAndProceed(doReturnToPipeline)
  }

  // Phones: the stage dropdown moves the candidate at once, with Undo. A move forward
  // checks the stage's scorecard rule first, as Advance does.
  const moveOnPhone = async (jhsId: string) => {
    if (!associationId || jhsId === currentStageId) return
    const sorted = [...planStages].sort((a, b) => a.position - b.position)
    const to = sorted.find((s) => s.jhsId === jhsId)
    const fromIdx = currentStageId ? sorted.findIndex((s) => s.jhsId === currentStageId) : -1
    const toIdx = sorted.findIndex((s) => s.jhsId === jhsId)
    if (fromIdx >= 0 && toIdx > fromIdx) {
      const gate = await checkScorecardGate(currentStageId, associationId)
      if (gate.blocked) {
        sonnerToast('Scorecard required', {
          description: gate.reason,
          action: currentStageId
            ? {
                label: 'Submit scorecard',
                onClick: () => {
                  const cur = sorted[fromIdx]
                  setScoreStageInstId(cur.jhsId)
                  setScoreStageName(cur.stage.stage_name)
                  setScoreOpen(true)
                },
              }
            : undefined,
        })
        return
      }
    }
    const from = currentStageId
    const fromEntered = enteredStageAt
    const name = to?.stage.stage_name ?? 'the stage'
    try {
      await moveAssociationToStage(associationId, jhsId, { silent: true })
    } catch {
      sonnerToast(`Couldn't move to ${name}`, { action: { label: 'Retry', onClick: () => void moveOnPhone(jhsId) } })
      return
    }
    setCurrentStageId(jhsId)
    setEnteredStageAt(new Date().toISOString())
    onStageChanged?.()
    if (!from) return
    undoToast(`Moved to ${name}`, async () => {
      const { error } = await supabase
        .from('job_candidate_associations')
        .update({ current_stage_id: from, pipeline_position: null, entered_stage_at: fromEntered ?? new Date().toISOString() })
        .eq('id', associationId)
      if (error) {
        sonnerToast("Couldn't undo the move")
        return
      }
      setCurrentStageId(from)
      setEnteredStageAt(fromEntered)
      onStageChanged?.()
    })
  }

  const handleReject = async () => {
    if (!associationId) return
    const offers = associationStatus === 'offer' && (await hasOfferLetters())
    // The letters go only when the rejection is submitted (handleRejectionSuccess).
    deleteOffersOnReject.current = offers
    setOfferNoticeForReject(offers)
    setRejectionDialogOpen(true)
  }
  
  // Refetch association status and rejection/offer details
  const refetchAssociationStatus = async () => {
    if (!candidateId || !jobId) return;
    
    const { data: assoc } = await supabase
      .from('job_candidate_associations')
      .select(`
        id, 
        status, 
        current_stage_id,
        rejected_at,
        rejected_by,
        rejection_notes,
        rejection_email_sent_at,
        rejection_email_scheduled_for,
        rejection_reason:rejection_reasons(id, name, category),
        offered_at,
        offered_by,
        hired_at,
        hired_by,
        hire_start_date,
        opening:job_openings!job_candidate_associations_opening_id_fkey(req_id)
      `)
      .eq('job_id', jobId)
      .eq('candidate_id', candidateId)
      .maybeSingle();
    
    if (assoc) {
      setAssociationId(assoc.id);
      setAssociationStatus((assoc.status as any) ?? null);
      setCurrentStageId((assoc as any).current_stage_id ?? null);
      
      if (assoc.status === 'rejected' && assoc.rejected_at) {
        let rejectedByName = null;
        if (assoc.rejected_by) {
          const { data: profile } = await supabase
            .from('profiles')
            .select('first_name, last_name')
            .eq('user_id', assoc.rejected_by)
            .maybeSingle();
          if (profile) {
            rejectedByName = [profile.first_name, profile.last_name].filter(Boolean).join(' ') || null;
          }
        }
        setRejectionDetails({
          rejectedAt: assoc.rejected_at,
          rejectedByName,
          rejectionReason: assoc.rejection_reason as any,
          rejectionNotes: (assoc as any).rejection_notes || null,
          rejectionEmailSentAt: assoc.rejection_email_sent_at,
          rejectionEmailScheduledFor: assoc.rejection_email_scheduled_for,
        });
      } else {
        setRejectionDetails(null);
      }
      
      // Handle offer details
      if (assoc.status === 'offer') {
        let offeredByName = null;
        if ((assoc as any).offered_by) {
          const { data: profile } = await supabase
            .from('profiles')
            .select('first_name, last_name')
            .eq('user_id', (assoc as any).offered_by)
            .maybeSingle();
          if (profile) {
            offeredByName = [profile.first_name, profile.last_name].filter(Boolean).join(' ') || null;
          }
        }
        setOfferDetails({
          offeredAt: (assoc as any).offered_at,
          offeredByName,
        });
      } else {
        setOfferDetails(null);
      }

      if (assoc.status === 'hired') {
        let hiredByName = null
        if ((assoc as any).hired_by) {
          const { data: profile } = await supabase
            .from('profiles')
            .select('first_name, last_name')
            .eq('user_id', (assoc as any).hired_by)
            .maybeSingle()
          if (profile) hiredByName = [profile.first_name, profile.last_name].filter(Boolean).join(' ') || null
        }
        setHiredDetails({
          hiredAt: (assoc as any).hired_at,
          hiredByName,
          startDate: (assoc as any).hire_start_date,
          reqId: (assoc as any).opening?.req_id || null,
        })
      } else {
        setHiredDetails(null)
      }
    }
  };
  
  const handleRejectionSuccess = async () => {
    if (deleteOffersOnReject.current) {
      deleteOffersOnReject.current = false
      await deleteOfferLetters()
    }
    await refetchAssociationStatus();
    onStageChanged?.();
  };
  
  // The rejection email waiting to go out, if any (2026-11-08): the banner shows it and
  // can cancel it; reactivating cancels it in the database.
  const rejectionEmail = useRejectionEmail(associationStatus === 'rejected' ? associationId : null, rejectionDetails?.rejectedAt)
  const [cancellingEmail, setCancellingEmail] = useState(false)
  const handleCancelRejectionEmail = async () => {
    const row = rejectionEmail.data
    if (!row || row.status !== 'pending' || !associationId || cancellingEmail) return
    const key = rejectionEmailKey(associationId, rejectionDetails?.rejectedAt ?? null)
    const when = scheduledWhen(row.scheduledFor)
    setCancellingEmail(true)
    // Optimistic: the banner says cancelled at once, and goes back if the save fails.
    summaryQueryClient.setQueryData<RejectionEmail | null>(key, { ...row, status: 'cancelled', cancelReason: 'cancelled' })
    const error = await cancelScheduledEmail(row.id)
    setCancellingEmail(false)
    if (error) {
      summaryQueryClient.setQueryData<RejectionEmail | null>(key, row)
      refreshScheduledEmailViews(summaryQueryClient, associationId)
      sonnerToast.error(`Couldn\u2019t cancel the email. ${scheduledEmailError(error, 'Try again.')}`, {
        action: error.code ? undefined : { label: 'Retry', onClick: () => void handleCancelRejectionEmail() },
      })
      return
    }
    refreshScheduledEmailViews(summaryQueryClient, associationId)
    undoToast('Rejection email cancelled', async () => {
      const undoError = await uncancelScheduledEmail(row.id)
      refreshScheduledEmailViews(summaryQueryClient, associationId)
      if (undoError) sonnerToast.error(`Couldn\u2019t bring the email back. ${scheduledEmailError(undoError, 'Try again.')}`)
      else sonnerToast(`Rejection email goes out ${when}`)
    }, `It won\u2019t go out ${when}.`)
  }

  const rejectionEmailState = rejectionEmailView(rejectionEmail.data, {
    sentAt: rejectionDetails?.rejectionEmailSentAt ?? null,
    scheduledFor: rejectionDetails?.rejectionEmailScheduledFor ?? null,
  })
  const rejectionEmailLine = rejectionEmailSentence(rejectionEmailState)

  const handleReactivate = () => {
    checkOfferAndProceed(async () => {
      const waiting = rejectionEmail.data?.status === 'pending' ? rejectionEmail.data : null
      await handleSetStatus('active', { quiet: !!waiting })
      if (waiting) {
        const first = (candidate?.first_name || candidate?.candidate_name || '').trim().split(/\s+/)[0] || 'The candidate'
        sonnerToast(`${first} is back in consideration`, {
          description: `The rejection email scheduled for ${scheduledWhen(waiting.scheduledFor)} won\u2019t be sent.`,
        })
        refreshScheduledEmailViews(summaryQueryClient, associationId)
      }
      setRejectionDetails(null)
      setOfferDetails(null)
      setHiredDetails(null)
      if (activeTab === 'offer') setActiveTab('job')
    })
  }
  const handleHire = () => setMarkHiredOpen(true)

  // Undo hire (admins only, 2026-10-23): the database checks the role again,
  // reopens the opening and tells Gio Sales.
  const handleUnhire = async () => {
    if (!associationId) return
    const first = (candidate?.first_name || candidate?.candidate_name || '').trim().split(/\s+/)[0] || 'this candidate'
    const req = hireCredit.data?.reqId || hiredDetails?.reqId || 'The opening'
    const ok = await confirmDestructive({
      variant: 'remove',
      icon: Undo2,
      title: `Undo ${first}\u2019s hire?`,
      description: `${first} goes back to the offer stage and ${req} opens again, with no one credited. If this job comes from a Gio Sales deal, Gio Sales voids the draft success-fee invoice, or asks Billing to void an invoice it already issued. You can mark ${first} hired again later.`,
      confirmLabel: 'Undo hire',
    })
    if (!ok) return
    const { error } = await (supabase as any).rpc('unmark_hired', { p_application_id: associationId })
    if (error) {
      toast({ title: 'Couldn\u2019t undo the hire', description: hireChangeMessage(error, 'Try again in a moment.'), variant: 'destructive' })
      return
    }
    setAssociationStatus('offer')
    setHiredDetails(null)
    void summaryQueryClient.invalidateQueries({ queryKey: hireCreditKey(associationId) })
    void summaryQueryClient.invalidateQueries({ queryKey: ['activity-feed'] })
    onStageChanged?.()
    toast({ title: 'Hire undone', description: `${first} is back at the offer stage and ${req} is open again.` })
  }

  const handleSendOfferReminder = async () => {
    toast({
      title: 'Reminder queued',
      description: 'A reminder will be sent to the candidate shortly.',
    })
  }

  // C9: closing the req closes the whole job, so it goes through the same flow
  // as Jobs (jobStatusActions): anyone still in the pipeline is rejected first.
  const handleMarkReqClosed = async () => {
    if (!jobId) return
    await closeJob(
      { id: jobId, title: job?.title, status: job?.status, organization_id: job?.organization_id },
      {
        queryClient: summaryQueryClient,
        onDone: () => { setJob((j: any) => (j ? { ...j, status: 'closed' } : j)); onStageChanged?.() },
      },
    )
  }


  const getHeaderBgClass = (type: string) => {
    switch (type) {
      case 'application':
        return 'bg-pastel-blue/20'
      case 'screening':
        return 'bg-info/20'
      case 'interview':
        return 'bg-pastel-purple/20'
      case 'assessment':
        return 'bg-warning/20'
      case 'reference_check':
        return 'bg-pastel-orange/20'
      case 'offer':
        return 'bg-success/20'
      case 'onboarding':
        return 'bg-pastel-green/20'
      default:
        return 'bg-secondary/20'
    }
  }

  const supportsScorecard = (type?: string) =>
    !!type && ['interview', 'screening', 'assessment'].includes(type)

  const scoreLabel = (value?: string) => {
    switch (value) {
      case 'strong_no':
      case 'definitely_no':
        return 'Strong no'
      case 'lean_no':
      case 'no':
        return 'Lean no'
      case 'lean_yes':
        return 'Lean yes'
      case 'yes':
        return 'Yes'
      case 'strong_yes':
        return 'Strong yes'
      default:
        return '—'
    }
  }


  // After Find contact details saved something: the candidate row and the
  // work history it may have added (a phone can follow a few minutes later).
  const reloadCandidateDetails = async () => {
    if (!candidateId) return
    const [{ data }, weRes] = await Promise.all([
      supabase.from('candidates').select('*').eq('id', candidateId).single(),
      supabase.from('candidate_work_experience').select('*').eq('candidate_id', candidateId).order('start_date', { ascending: false }),
    ])
    if (data) setCandidate(data)
    if (weRes.data) setWorkExperience(weRes.data as CandidateWorkExperience[])
  }

  // The Job overview's details (contact, links, files, tags): the right column from lg,
  // and the last card of the phone Overview, where that column is hidden.
  const renderJobDetails = () => {
    const urls = (candidateUrls || []).map((u) => ({ label: u.label, url: u.url }))
    return (
                              <JobOverviewSidebar
                                candidate={candidate}
                                job={job}
                                appliedAt={(jobCandidate as any)?.applied_at || (jobCandidate as any)?.created_at || null}
                                source={appliedVia || sourceLabel(candidate?.job_board_source || candidate?.source) || null}
                                urls={urls}
                                filesCount={attachments.length}
                                onFilesSelected={canEditCandidates ? handleSidebarFiles : undefined}
                                fileSlots={<SidebarFileList attachments={attachments} uploading={uploadingFiles} canDelete={!!canEditCandidates} onDownload={downloadAttachment} onDelete={deleteAttachment} resumeStatus={resumeStatusLine} />}
                                location={[(candidate as any)?.location_city, (candidate as any)?.location_state, (candidate as any)?.location_country].filter(Boolean).join(', ') || (candidate as any)?.location || null}
                                email={candidate?.email || null}
                                phone={candidate?.phone || null}
                                 whatsAppEnabled={whatsAppEnabled}
                                 onWhatsAppClick={handleWhatsAppClick}
                                 onEdit={canEditCandidates ? () => setEditOpen(true) : undefined}
                                 onContactDetailsFound={() => void reloadCandidateDetails()}
                                 tagsSlot={
                                   (independentCandidateId || candidateId) ? (
                                     <CandidateTagsBlock
                                       candidateId={(independentCandidateId || candidateId)!}
                                       candidateName={(candidate as any)?.candidate_name ?? null}
                                     />
                                   ) : undefined
                                 }
                               />
    )
  }

  if (!open) return null

  return (
    <>
    <div className={cn(
      asPage
        ? "h-[100dvh] sm:h-[calc(100dvh-3.5rem-var(--gio-strip))] flex flex-col bg-virgilio-cream overflow-hidden"
        : "fixed top-[4.5rem] left-3 right-3 bottom-3 sm:left-[5.5rem] z-40 bg-virgilio-cream overflow-hidden rounded-2xl ring-1 ring-virgilio-border/60 shadow-calendly"
    )}>
      <div className={cn(asPage ? "flex w-full flex-1 min-h-0" : "flex h-full w-full")}>
        {candidate && jobId && candidate.id && job && (
          <AddOrTransferCandidateDialog
            open={addTransferOpen}
            onOpenChange={setAddTransferOpen}
            candidateId={candidate.id}
            candidateName={`${candidate.first_name || ''} ${candidate.last_name || ''}`.trim() || candidate.candidate_name || 'Candidate'}
            currentJobId={jobId}
            currentJobTitle={job.title}
            hasNextCandidate={hasNext}
            onNavigateNext={onNavigateNext}
            onClose={() => onOpenChange(false)}
          />
        )}
        {candidate?.id && (
          <RequestReferencesSheet
            open={refSheetOpen}
            onOpenChange={setRefSheetOpen}
            candidateId={candidate.id}
            candidateName={`${candidate.first_name || ''} ${candidate.last_name || ''}`.trim() || candidate.candidate_name || 'Candidate'}
            candidateEmail={candidate.email}
            jobId={jobId}
            jobTitle={job?.title || null}
            clientId={jobClient.clientId}
            clientName={jobClient.clientName}
            stageName={refStageName}
          />
        )}
          {/* Job Navigation Sidebar removed — single-job profile only */}

          {/* Main Profile Content */}
          {/* Phones: the whole profile scrolls as one page, header included. */}
          <div className={cn("flex-1 flex flex-col min-w-0 min-h-0", asPage && "max-sm:overflow-y-auto")}>
            {loading || !candidate ? (
              <div className={cn("flex-1 p-6", asPage ? "" : "overflow-y-auto")}>
                <CandidateProfileSkeleton />
              </div>
            ) : (
              <>
            <div className={cn("space-y-3 mb-3", asPage && "layout-container pt-1 pb-2 sm:pt-2 sm:pb-3")}>
              {(() => {
                const sortedStages = [...planStages].sort((a, b) => a.position - b.position)
                const currentIdx = currentStageId ? sortedStages.findIndex(s => s.jhsId === currentStageId) : -1
                const nextStage = currentIdx >= 0 && currentIdx < sortedStages.length - 1 ? sortedStages[currentIdx + 1] : null
                const currentStage = currentIdx >= 0 ? sortedStages[currentIdx] : null
                return (
                  <>
                    <ProfileHeroCard
                      candidateName={candidate.candidate_name}
                      candidateFirstName={candidate.first_name || null}
                      candidateId={candidate.id}
                      jobId={jobId}
                      jobTitle={job?.title}
                      source={appliedVia || sourceLabel(candidate?.job_board_source || candidate?.source) || null}
                      appliedAt={(jobCandidate as any)?.applied_at || (jobCandidate as any)?.created_at || null}
                      currentStageName={isPhone && associationStatus === 'active' ? null : currentStage?.stage.stage_name || null}
                      daysInStage={daysInStage}
                      hideBackOnPhone={asPage}
                      phoneContact={
                        <PhoneContactRow
                          email={candidate.email || null}
                          phone={candidate.phone || null}
                          linkedinUrl={candidate.linkedin_url || (candidateUrls || []).find((u) => /linkedin\.com/i.test(u.url))?.url || null}
                          onEmail={() => {
                            resetEmailComposer()
                            setEmailComposerOpen(true)
                          }}
                        />
                      }
                      isFavorite={isFavorite}
                      onToggleFavorite={jobId ? handleToggleFavorite : undefined}
                      onOpenFullProfile={() => navigate(`/candidates?openCandidate=${candidate.id}`)}
                      linkedinUrl={candidate.linkedin_url || null}
                      fitScore={fitInsights?.score ?? null}
                      clientVerdictState={clientVerdict.state}
                      onFitClick={() => setActiveTab('fit')}
                      onClose={() => onOpenChange(false)}
                      index={currentIndex ?? null}
                      total={totalCount ?? null}
                      hasPrev={hasPrev}
                      hasNext={hasNext}
                      onNavigatePrev={onNavigatePrev}
                      onNavigateNext={onNavigateNext}
                      tabs={
                        <ProfileTabs
                          activeTab={activeTab}
                          onTabChange={(v) => setActiveTab(v as typeof activeTab)}
                          phoneCompact
                          tabs={phoneTabOrder(isPhone, [
                            ...(associationStatus === 'offer' && canViewOffers
                              ? [{ value: 'offer', label: 'Offer', Icon: FileText }]
                              : []),
                            ...(associationStatus === 'rejected'
                              ? [{ value: 'rejection-details', label: 'Rejection details', Icon: XCircle }]
                              : []),
                            ...(associationStatus === 'hired'
                              ? [
                                  { value: 'onboarding', label: 'Onboarding', Icon: CheckCircle2 },
                                  ...(canViewOffers ? [{ value: 'offer', label: 'Offer', Icon: FileText }] : []),
                                ]
                              : []),
                            { value: 'job', label: 'Job overview', phoneLabel: 'Overview', Icon: ClipboardCheckIconAlias },
                            { value: 'resume', label: 'Resume', Icon: FileText },
                            ...(!isRestrictedViewer ? [{ value: 'fit', label: 'Gio Fit', Icon: Sparkles }] : []),
                            { value: 'scorecards', label: 'Scorecards', Icon: Star },
                            { value: 'activity', label: 'Activity', Icon: Activity, count: activity.isLoading ? null : activity.events.length },
                          ])}
                        />
                      }
                      actionMenu={(() => {
                        const isRejectedNow = associationStatus === 'rejected'
                        const isHiredNow = associationStatus === 'hired'
                        const nextStageLabel = nextStage?.stage.stage_name ?? (currentIdx >= 0 && associationStatus === 'active' ? 'Offer' : null)
                        const advance = async () => {
                          const gate = await checkScorecardGate(currentStageId, associationId)
                          if (gate.blocked) {
                            toast({ title: 'Scorecard required', description: gate.reason, variant: 'destructive' })
                            return
                          }
                          if (nextStage) {
                            if (!associationId) return
                            await moveAssociationToStage(associationId, nextStage.jhsId)
                            setCurrentStageId(nextStage.jhsId)
                            onStageChanged?.()
                          } else if (currentIdx >= 0 && associationStatus === 'active') {
                            await handleMoveToOffer()
                          }
                        }
                        const move: ActionMenuItem[] = []
                        if (nextStageLabel && !isRejectedNow && !isHiredNow) {
                          move.push({ id: 'advance', label: `Advance to ${nextStageLabel}`, icon: ArrowRight, hint: 'or use the stages', onClick: advance })
                        }
                        if (associationStatus === 'offer' && offerApproval.canMarkHired) {
                          move.push({ id: 'mark-hired', label: 'Mark hired', icon: CheckCircle2, onClick: handleHire })
                        }
                        move.push({ id: 'add-transfer', label: 'Add or transfer to job', icon: ArrowRightLeft, onClick: () => setAddTransferOpen(true) })

                        const evaluate: ActionMenuItem[] = []
                        if (!isRejectedNow) {
                          evaluate.push({
                            id: 'scorecard',
                            label: 'Submit scorecard',
                            icon: Star,
                            hint: 'or the card below',
                            onClick: () => {
                              if (!currentStage) return
                              setScoreStageInstId(currentStage.jhsId)
                              setScoreStageName(currentStage.stage.stage_name)
                              setScoreOpen(true)
                            },
                          })
                          evaluate.push({
                            id: 'references',
                            label: 'Request references',
                            icon: Send,
                            onClick: () => {
                              setRefStageName(currentStage?.stage.stage_name || null)
                              setRefSheetOpen(true)
                            },
                          })
                        }

                        const reachOut: ActionMenuItem[] = [
                          {
                            id: 'email',
                            label: 'Send email',
                            icon: Mail,
                            onClick: () => {
                              resetEmailComposer()
                              setEmailComposerOpen(true)
                            },
                          },
                          {
                            id: 'schedule',
                            label: 'Schedule',
                            icon: Calendar,
                            onClick: openScheduleInterview,
                          },
                        ]

                        const other: ActionMenuItem[] = []
                        if (!isRejectedNow && !isHiredNow && canViewOffers) {
                          other.push({ id: 'offer', label: 'Create offer', icon: FileText, onClick: () => setOfferFormOpen(true) })
                        }
                        other.push({ id: 'download', label: 'Download profile', icon: Download, onClick: () => setDownloadOpen(true) })

                        // After a hire only admins change it: who's credited, or undo it.
                        const hireAdmin = isHiredNow && canChangeHire && !!hireCredit.data
                        const hire: ActionMenuItem[] = hireAdmin
                          ? [{ id: 'change-credit', label: 'Change credit', icon: UserCog, hint: 'Sourcer, Recruiter', onClick: () => setChangeCreditOpen(true) }]
                          : []
                        if (isHiredNow && academyHire.data?.canSend) {
                          hire.push({
                            id: 'send-academy',
                            label: 'Send to Gio Academy',
                            icon: GraduationCap,
                            hint: academySendHint(academyHire.data),
                            disabled: sendToAcademy.isPending,
                            onClick: () => void handleSendToAcademy(),
                          })
                        }

                        return (
                          <ProfileActionMenu
                            sections={[
                              { label: 'Move', items: move },
                              { label: 'Hire', items: hire },
                              { label: 'Evaluate', items: evaluate },
                              { label: 'Reach out', items: reachOut },
                              { items: other },
                              ...(!isRejectedNow && !isHiredNow
                                ? [{ items: [{ id: 'reject', label: 'Reject candidate', icon: XCircle, danger: true, onClick: handleReject }] as ActionMenuItem[] }]
                                : []),
                              ...(hireAdmin
                                ? [{ items: [{ id: 'undo-hire', label: 'Undo hire', icon: Undo2, danger: true, onClick: () => void handleUnhire() }] as ActionMenuItem[] }]
                                : []),
                            ]}
                          />
                        )
                      })()}
                    />
                    {/* Card 2 — stages OR status banner (active = stages, otherwise banner replaces it) */}
                    {associationStatus === 'active' && isPhone ? (
                      <PhoneStageSelect
                        stages={planStages}
                        currentStageId={currentStageId}
                        daysInStage={daysInStage}
                        disabled={!associationId}
                        onMove={(jhsId) => void moveOnPhone(jhsId)}
                        onReject={handleReject}
                      />
                    ) : associationStatus === 'active' ? (
                      <ProfileStageStrip
                        stages={planStages}
                        currentStageId={currentStageId}
                        meta={currentStageId && daysInStage != null ? { [currentStageId]: { currentDay: daysInStage } } : {}}
                        disabled={!associationId}
                        onStageClick={async (jhsId) => {
                          if (!associationId || jhsId === currentStageId) return
                          await moveAssociationToStage(associationId, jhsId)
                          setCurrentStageId(jhsId)
                          onStageChanged?.()
                        }}
                      />
                    ) : associationStatus === 'offer' && candidateId && !canViewOffers ? (
                      <StatusBanner
                        tone="offer"
                        icon={Hourglass}
                        eyebrow="Offer stage"
                        meta={offerDetails?.offeredAt ? `Moved here ${formatMovedHere(offerDetails.offeredAt)}` : undefined}
                        title={<><strong className="font-semibold">{candidate?.first_name || 'This candidate'}</strong> is at the offer stage</>}
                        sub="The offer is with the job's recruiter and hiring manager."
                      />
                    ) : associationStatus === 'offer' && candidateId ? (
                      <OfferBannerSmart
                        candidateId={candidateId}
                        jobId={jobId}
                        candidateFirstName={candidate?.first_name}
                        offeredAt={offerDetails?.offeredAt || null}
                        onCreateOffer={() => setOfferFormOpen(true)}
                        onSendReminder={handleSendOfferReminder}
                        onMarkHired={handleHire}
                        onSendOffer={
                          offerApproval.offerLetter
                            ? () => {
                                setActiveTab('offer')
                                window.dispatchEvent(new CustomEvent('gio-sign-send-offer', { detail: { offerId: offerApproval.offerLetter!.id } }))
                              }
                            : undefined
                        }
                      />
                    ) : associationStatus === 'hired' && candidateId ? (
                      <HiredBannerSmart
                        applicationId={associationId}
                        candidateId={candidateId}
                        jobId={jobId}
                        candidateFirstName={candidate?.first_name}
                        hiredAt={hiredDetails?.hiredAt || null}
                        startDate={hiredDetails?.startDate || null}
                        jobTitle={job?.title}
                        reqId={hiredDetails?.reqId || null}
                        credit={
                          hireCredit.data
                            ? {
                                sourcer: hireCredit.data.sourcerId ? creditNames.data?.get(hireCredit.data.sourcerId) ?? null : null,
                                recruiter: hireCredit.data.recruiterId ? creditNames.data?.get(hireCredit.data.recruiterId) ?? null : null,
                              }
                            : undefined
                        }
                        onOpenOnboarding={() => setActiveTab('onboarding')}
                        onMarkReqClosed={job?.status === 'open' ? handleMarkReqClosed : undefined}
                        academy={
                          academyHire.data?.internal
                            ? {
                                line: academyHireLine(academyHire.data),
                                onSend: academyHire.data.canSend && !academyHire.data.sentAt ? () => void handleSendToAcademy() : undefined,
                                sending: sendToAcademy.isPending,
                              }
                            : undefined
                        }
                      />
                    ) : associationStatus === 'rejected' && rejectionDetails ? (
                      <StatusBanner
                        tone="rejected"
                        icon={XCircle}
                        eyebrow="Rejected"
                        meta={rejectionDetails.rejectedAt ? `${formatMovedHere(rejectionDetails.rejectedAt)} ago${rejectionDetails.rejectedByName ? ` by ${rejectionDetails.rejectedByName}` : ''}` : undefined}
                        title={<><strong className="font-semibold">{candidate?.first_name || 'Candidate'}</strong> is no longer in consideration</>}
                        sub={<><strong className="font-semibold">Reason:</strong> {rejectionDetails.rejectionReason?.name || 'Not specified'}.{rejectionEmailLine ? ` ${rejectionEmailLine}` : ''}</>}
                        actions={
                          <>
                            {rejectionEmailState.kind === 'scheduled' && rejectionEmailState.canCancel && (
                              <Button variant="secondary" size="md" icon={MailX} onClick={handleCancelRejectionEmail} disabled={cancellingEmail}>
                                Cancel email
                              </Button>
                            )}
                            <Button variant="secondary" size="md" icon={RotateCcw} onClick={handleReactivate}>
                              Reactivate
                            </Button>
                          </>
                        }
                      />
                    ) : null}
                  </>
                )
              })()}
            </div>

               <div className={cn("flex-1 min-h-0 overflow-y-auto", asPage && "max-sm:flex-none max-sm:overflow-visible")}>
                <div className={cn("pb-10 mx-auto w-full", asPage ? "layout-container max-w-[1400px] max-sm:pb-[calc(env(safe-area-inset-bottom,0px)+96px)]" : "px-4 sm:px-6 pt-4 max-w-[1400px]")}>
                {/* Mobile job selector removed — single-job profile only */}

                {/* Status banners moved into Card 2 (replacing stage strip) */}

                {/* Tabs moved into ProfileHeroCard */}

                <div className={cn('grid grid-cols-1 gap-4', activeTab !== 'fit' && 'lg:grid-cols-[minmax(0,1fr)_320px]')}>
                  {/* Left column — tab content */}
                  <div className="space-y-4 min-w-0">
                    {/* Job Overview Tab */}
                    {activeTab === 'job' && (() => {
                      const sortedStages = [...planStages].sort((a, b) => a.position - b.position)
                      const currentIdx = currentStageId ? sortedStages.findIndex(s => s.jhsId === currentStageId) : -1
                      const currentStage = currentIdx >= 0 ? sortedStages[currentIdx] : null
                      const stageSupportsScorecard = currentStage ? supportsScorecard(currentStage.stage.stage_type) : false
                      // Phones: someone who applied reads their application first.
                      const applicationFirst = isPhone && !!assocAppliedAt
                      const applicationCard = !isRestrictedViewer && candidateId ? (
                        <Card className="bg-surface-primary border-border">
                          <CardHeader>
                            <CardTitle>Application Details</CardTitle>
                          </CardHeader>
                          <CardContent>
                            <CandidateApplicationResponses
                              candidateId={candidateId}
                              jobId={jobId}
                            />
                          </CardContent>
                        </Card>
                      ) : null
                      return (
                        <>
                          {applicationFirst && applicationCard}
                          <ClientVerdictBanner
                            verdict={clientVerdict}
                            onFollowUp={() => setEmailComposerOpen(true)}
                            onSchedule={() => { setOldBookingId(null); setScheduleWithUserId(null); setScheduleOpen(true) }}
                            onTalentPool={handleReject}
                            onDismiss={() => { void resolveClientVerdict() }}
                          />
                          {currentStage && associationId ? (
                            <CurrentStageCard
                              stageName={currentStage.stage.stage_name}
                              stageType={currentStage.stage.stage_type}
                              jhsId={currentStage.jhsId}
                              candidateId={candidateId!}
                              jobId={jobId}
                              associationId={associationId}
                              candidateName={candidate?.candidate_name || undefined}
                              candidateEmail={candidate?.email || undefined}
                              candidatePhone={candidate?.phone || undefined}
                              jobTitle={job?.title}
                              enteredStageAt={enteredStageAt}
                              stageWindowStartAt={stageWindowStartAt}
                              onSchedule={
                                (currentStage.stage.stage_type === 'screening' || currentStage.stage.stage_type === 'interview' || currentStage.stage.stage_type === 'assessment')
                                  ? (withUserId?: unknown) => {
                                      setOldBookingId(null)
                                      // onClick handlers pass an event here: only a user id counts.
                                      setScheduleWithUserId(typeof withUserId === 'string' ? withUserId : null)
                                      setScheduleStageId(currentStage.jhsId)
                                      setScheduleStageName(currentStage.stage.stage_name)
                                      setScheduleOpen(true)
                                    }
                                  : undefined
                              }
                              onReschedule={
                                (currentStage.stage.stage_type === 'screening' || currentStage.stage.stage_type === 'interview' || currentStage.stage.stage_type === 'assessment')
                                  ? (bookingId: string) => {
                                      setOldBookingId(bookingId)
                                      setScheduleWithUserId(null)
                                      setScheduleStageId(currentStage.jhsId)
                                      setScheduleStageName(currentStage.stage.stage_name)
                                      setScheduleOpen(true)
                                    }
                                  : undefined
                              }
                              onSendHomeTask={(draft) => {
                                setEmailComposerMode('compose')
                                setEmailComposerTo(candidate?.email || undefined)
                                setEmailComposerSubject(draft.subject)
                                setEmailComposerBody(draft.body)
                                setEmailComposerCc(undefined)
                                setEmailComposerReplyToId(undefined)
                                setEmailComposerOpen(true)
                              }}
                            />
                          ) : !planStages.length ? (
                            <div className="rounded-2xl border border-virgilio-border bg-white p-6 text-[13px] text-text-secondary shadow-sm">
                              No hiring stages configured for this job.
                            </div>
                          ) : null}

                          {candidateId && (
                            <InterviewHistoryCard
                              candidateId={candidateId}
                              jobId={jobId}
                              stages={planStages}
                              candidateEmail={candidate?.email}
                              candidatePhone={candidate?.phone}
                            />
                          )}


                          {currentStage && associationId &&
                            (stageSupportsScorecard ||
                              scorecardStageGroups.some(g => g.scorecards.length > 0 || g.pending.length > 0)) && (
                            <StageScorecardsCard
                              groups={scorecardStageGroups}
                              currentUserId={user?.id}
                              loading={appRequirements.loading}
                              onOpenFullSheet={(scorecardId, stageInstanceId) => {
                                const st = planStages.find(p => p.jhsId === stageInstanceId) ?? currentStage
                                setScoreStageInstId(st.jhsId)
                                setScoreStageName(st.stage.stage_name)
                                setViewingScorecardId(scorecardId)
                                setScoreOpen(true)
                                onScorecardChange?.(scorecardId, st.jhsId)
                              }}
                              onSubmitScorecard={() => {
                                setScoreStageInstId(currentStage.jhsId)
                                setScoreStageName(currentStage.stage.stage_name)
                                setScoreOpen(true)
                              }}
                              onDismissAiDraft={handleDismissAiDraft}
                              onRequest={(stageInstanceId, uid) => handleRequestScorecard(uid, stageInstanceId)}
                              onCompleteMine={handleCompleteMyScorecard}
                              myNotes={myInterviewNotes.data}
                              onRetryNotes={handleRetryNotes}
                              onOpenTranscript={(scorecardId, stageInstanceId) => {
                                const st = planStages.find(p => p.jhsId === stageInstanceId) ?? currentStage
                                setScoreStageInstId(st.jhsId)
                                setScoreStageName(st.stage.stage_name)
                                setViewingScorecardId(scorecardId)
                                setScoreInitialTab('transcript')
                                setScoreOpen(true)
                                onScorecardChange?.(scorecardId, st.jhsId)
                              }}
                            />
                          )}

                          {/* Phones leave reference checks to the desktop. */}
                          {candidateId && !isPhone && (
                            <CandidateReferenceCheckSection
                              candidateId={candidateId}
                              candidateName={candidate?.candidate_name || null}
                              candidateEmail={candidate?.email || null}
                              jobId={jobId}
                              stageName={currentStage?.stage.stage_name || null}
                              onRequest={() => {
                                setRefStageName(currentStage?.stage.stage_name || null)
                                setRefSheetOpen(true)
                              }}
                            />
                          )}

                          {!applicationFirst && applicationCard}

                          {/* Below lg the sidebar is hidden, so the Comments card sits here. */}
                          {candidateId && (
                            <CommentsCard className="lg:hidden" candidateId={candidateId} jobId={jobId} organizationId={organizationId} />
                          )}
                          {/* …and on phones the details from it come last. */}
                          {isPhone && renderJobDetails()}
                        </>
                      )
                    })()}

                    {/* Resume Tab */}
                    {activeTab === 'resume' && (
                      jobCandidateId ? (
                        <ResumeTabCard
                          candidateId={independentCandidateId || candidateId}
                          resumeOnFile={!!resumeAttachment}
                          fileName={resumeAttachment?.file_name ?? null}
                          uploadedDate={resumeAttachment?.created_at ? new Date(resumeAttachment.created_at).toLocaleDateString() : null}
                          parsing={isResumeUploading || resumeRefresh.busy}
                          status={resumeRefresh.status}
                          onFile={(file) => { void replaceResume(file) }}
                          viewerActions={
                            <>
                              <input
                                ref={replaceResumeInputRef}
                                type="file"
                                className="hidden"
                                onChange={handleReplaceResumeChange}
                                accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.gif,.webp"
                              />
                              {isPhone ? (
                                <ResumePhoneMenu
                                  busy={isResumeUploading || resumeRefresh.busy}
                                  onReplace={() => replaceResumeInputRef.current?.click()}
                                  onDelete={handleDeleteResume}
                                />
                              ) : (
                                <>
                                  <Button variant="ghost" size="sm" icon={Upload} onClick={() => replaceResumeInputRef.current?.click()} disabled={isResumeUploading || resumeRefresh.busy} loading={resumeRefresh.status?.phase === 'uploading'}>
                                    Replace
                                  </Button>
                                  <Button variant="ghost" size="sm" onClick={handleDeleteResume} disabled={resumeRefresh.busy}>
                                    Delete
                                  </Button>
                                </>
                              )}
                            </>
                          }
                        />
                      ) : (
                        <InlineEmpty text="No job candidate record linked." />
                      )
                    )}

                    {activeTab === 'fit' && candidateId && (
                      <CandidateInsightsTab
                        candidateId={candidateId}
                        jobId={jobId}
                        jobDescription={job?.description}
                        job={job}
                        candidate={candidate}
                        workExperience={workExperience}
                        education={education}
                      />
                    )}

                    {/* Scorecards Tab */}
                    {activeTab === 'scorecards' && (
                      <ScorecardsTabContent
                        submitted={submittedScorecardRows}
                        pendingCount={pendingPanelists.length}
                        onAddMine={() => {
                          const firstScorecardStage = activeStageOption && supportsScorecard(activeStageOption.stage.stage_type)
                            ? activeStageOption
                            : [...planStages]
                                .sort((a, b) => a.position - b.position)
                                .find((p) => supportsScorecard(p.stage.stage_type))
                          if (firstScorecardStage) {
                            setScoreStageInstId(firstScorecardStage.jhsId)
                            setScoreStageName(firstScorecardStage.stage.stage_name)
                            setScoreOpen(true)
                          }
                        }}
                        requirement={
                          scorecardRequirement.requireScorecard
                            ? {
                                active: true,
                                totalExpected: scorecardRequirement.totalExpected,
                                pendingRequired: scorecardRequirement.pending,
                                remindersEnabled: scorecardRequirement.remindersEnabled,
                                cadence: scorecardRequirement.cadence,
                                candidateFirstName: scorecardRequirement.candidateFirstName,
                                nextStageName: scorecardRequirement.nextStageName,
                                onRequest: (uid) => handleRequestScorecard(uid),
                                onRequestAll: () => handleRequestScorecard(),
                                onCompleteMine: handleCompleteMyScorecard,
                                currentUserId: user?.id,
                              }
                            : undefined
                        }
                      />
                    )}

                    {/* Activity Tab */}
                    {activeTab === 'activity' && candidate && (
                      <ActivityTabCard
                        activity={activity}
                        candidateId={candidate.id}
                        jobId={jobId}
                        onEmailAction={handleActivityEmail}
                        emptyAction={{ label: 'Schedule interview', icon: <Calendar size={16} strokeWidth={2} />, onClick: openScheduleInterview }}
                      />
                    )}

                    {/* Rejection details Tab */}
                    {activeTab === 'rejection-details' && rejectionDetails && (
                      <RejectionDetailsTab
                        rejectedAt={rejectionDetails.rejectedAt}
                        rejectedByName={rejectionDetails.rejectedByName}
                        rejectionReason={rejectionDetails.rejectionReason}
                        rejectionNotes={rejectionDetails.rejectionNotes}
                        rejectionEmailSentAt={rejectionDetails.rejectionEmailSentAt}
                        notifiedCandidate={!!rejectionDetails.rejectionEmailSentAt}
                        notifyChannel={rejectionDetails.rejectionEmailSentAt ? 'Email' : null}
                        notifiedText={rejectionEmailNotified(rejectionEmailState)}
                      />
                    )}

                    {/* Onboarding Tab */}
                    {activeTab === 'onboarding' && associationId && (
                      <OnboardingTab
                        view={academyHire.data}
                        loading={academyHire.isPending}
                        startDate={hiredDetails?.startDate || null}
                        firstName={candidate?.first_name}
                        onSend={academyHire.data?.canSend && !academyHire.data.sentAt ? () => void handleSendToAcademy() : undefined}
                        sending={sendToAcademy.isPending}
                      />
                    )}

                    {/* Offer Tab */}
                    {activeTab === 'offer' && candidateId && canViewOffers && (
                      <Tabs defaultValue={approvalFocus ? 'offer-approvals' : 'offer-details'} className="w-full">
                        <TabsList
                          className="inline-flex w-auto p-1 rounded-[10px] h-auto bg-transparent gap-1"
                          style={{ backgroundColor: '#ECEAE2' }}
                        >
                          <TabsTrigger
                            value="offer-details"
                            className="h-8 px-3 rounded-[8px] font-inter font-semibold data-[state=active]:bg-white data-[state=active]:text-[#0d0d09] data-[state=active]:shadow-[0_1px_2px_rgba(13,13,9,0.08)] text-[#5A6072]"
                            style={{ fontSize: 12 }}
                          >
                            <FileText className="h-3 w-3 mr-1.5" />
                            Offer details
                          </TabsTrigger>
                          <TabsTrigger
                            value="offer-approvals"
                            className="h-8 px-3 rounded-[8px] font-inter font-semibold data-[state=active]:bg-white data-[state=active]:text-[#0d0d09] data-[state=active]:shadow-[0_1px_2px_rgba(13,13,9,0.08)] text-[#5A6072]"
                            style={{ fontSize: 12 }}
                          >
                            {offerApproval.chainConfigured ? (
                              <CheckCircle2 className="h-3 w-3 mr-1.5" />
                            ) : (
                              <ListChecks className="h-3 w-3 mr-1.5" />
                            )}
                            {offerApproval.chainConfigured
                              ? `Offer approvals · ${offerApproval.approved} of ${offerApproval.total}`
                              : 'Offer approvals · not required'}
                          </TabsTrigger>
                        </TabsList>
                        <TabsContent value="offer-details" className="mt-4">
                          <CandidateOfferDetails candidateId={candidateId} jobId={jobId} organizationId={organizationId} candidate={candidate} job={job} associationStatus={associationStatus} onEdit={(offer) => { setEditingOffer(offer); setOfferFormOpen(true) }} />
                        </TabsContent>
                        <TabsContent value="offer-approvals" className="mt-4">
                          <CandidateOfferApprovals candidateId={candidateId} jobId={jobId} organizationId={organizationId} candidateFirstName={candidate?.candidate_name?.split(' ')[0]} jobTitle={(job as any)?.title || undefined} focus={approvalFocus} onFocused={() => setApprovalFocus(false)} />
                        </TabsContent>
                      </Tabs>
                    )}
                  </div>

                  {/* Right column — per-tab sidebar */}
                  <div className={cn('hidden lg:block', activeTab === 'fit' && 'lg:hidden')}>
                    <div className={cn("sticky space-y-4", asPage ? "top-0" : "top-4")}>
                      {/* Comments sit above Details on Job overview; a closed application's
                          sidebar is the same on every tab, so they stay there too. */}
                      {candidateId && (activeTab === 'job' || associationStatus === 'offer' || associationStatus === 'hired' || associationStatus === 'rejected') && (
                        <CommentsCard candidateId={candidateId} jobId={jobId} organizationId={organizationId} />
                      )}
                      {(() => {
                        const sortedStages = [...planStages].sort((a, b) => a.position - b.position)
                        const currentIdx = currentStageId ? sortedStages.findIndex(s => s.jhsId === currentStageId) : -1
                        const nextStage = currentIdx >= 0 && currentIdx < sortedStages.length - 1 ? sortedStages[currentIdx + 1] : null
                        const currentStage = currentIdx >= 0 ? sortedStages[currentIdx] : null
                        const nextStageLabel = nextStage?.stage.stage_name ?? (currentIdx >= 0 && associationStatus === 'active' ? 'Offer' : null)
                        const handleAdvance = async () => {
                          const gate = await checkScorecardGate(currentStageId, associationId)
                          if (gate.blocked) {
                            toast({
                              title: 'Scorecard required',
                              description: gate.reason,
                              variant: 'destructive',
                            })
                            return
                          }
                          if (nextStage) {
                            if (!associationId) return
                            await moveAssociationToStage(associationId, nextStage.jhsId)
                            setCurrentStageId(nextStage.jhsId)
                            onStageChanged?.()
                          } else if (currentIdx >= 0 && associationStatus === 'active') {
                            await handleMoveToOffer()
                          }
                        }
                        const handleSubmitScorecard = () => {
                          if (!currentStage) return
                          setScoreStageInstId(currentStage.jhsId)
                          setScoreStageName(currentStage.stage.stage_name)
                          setScoreOpen(true)
                        }
                        const urls = (candidateUrls || []).map((u) => ({ label: u.label, url: u.url }))
                        const isTerminal = associationStatus === 'rejected' || associationStatus === 'hired' || associationStatus === 'offer'

                        // Terminal-status sidebar — keep existing OfferTimeline / HireSummary cards
                        if (associationStatus === 'offer' && candidateId && canViewOffers) {
                          return (
                            <>
                              <OfferTimelineCard
                                candidateId={candidateId}
                                jobId={jobId}
                                offeredAt={offerDetails?.offeredAt || null}
                              />
                              {jobId && (
                                <AgreementsCard
                                  source={{ type: 'candidate', id: candidateId, jobId }}
                                  recordLabel={[candidate?.candidate_name?.trim(), job?.title].filter(Boolean).join(' · ')}
                                  offer={offerApproval.offerLetter ? { id: offerApproval.offerLetter.id, formId: offerApproval.offerLetter.form_id ?? null } : null}
                                />
                              )}
                            </>
                          )
                        }
                        if (associationStatus === 'hired' && candidateId) {
                          return (
                            <>
                              <HireSummaryCard candidateId={candidateId} jobId={jobId} />
                              {jobId && canViewOffers && (
                                <AgreementsCard
                                  source={{ type: 'candidate', id: candidateId, jobId }}
                                  recordLabel={[candidate?.candidate_name?.trim(), job?.title].filter(Boolean).join(' · ')}
                                />
                              )}
                              <TimeToHireCard
                                appliedAt={(jobCandidate as any)?.applied_at || (jobCandidate as any)?.created_at || null}
                                hiredAt={hiredDetails?.hiredAt || null}
                              />
                            </>
                          )
                        }
                        if (associationStatus === 'rejected') {
                          return (
                            <ProfileApplicationCard
                              appliedAt={(jobCandidate as any)?.applied_at || (jobCandidate as any)?.created_at || null}
                              createdByName={createdByName}
                              source={appliedVia || sourceLabel(candidate?.job_board_source || candidate?.source) || null}
                              compensation={formatSalaryExpectation(candidate as any)}
                              openTo={(candidate as any)?.location || null}
                              workAuth={(candidate as any)?.work_authorization || null}
                            />

                          )
                        }

                        // Per-tab sidebars (active candidate)
                        switch (activeTab) {
                          case 'resume':
                            return (
                              <ResumeSidebar
                                fileName={resumeAttachment?.file_name ?? null}
                                fileSize={null}
                                pages={null}
                                uploadedAt={resumeAttachment?.created_at ?? null}
                                uploadedBy={null}
                                parsedFields={null}
                                onReplace={() => replaceResumeInputRef.current?.click()}
                                onDelete={resumeAttachment ? handleDeleteResume : undefined}
                              />
                            )
                          case 'scorecards':
                            return (
                              <ScorecardsSidebar
                                average={scorecardSummary.average}
                                panelistCount={scorecardSummary.panelistCount}
                                verdictBreakdown={[
                                  { label: 'Strong yes', tone: 'green',  count: scorecardSummary.counts.strong_yes },
                                  { label: 'Yes',        tone: 'green',  count: scorecardSummary.counts.yes },
                                  { label: 'Lean yes',   tone: 'yellow', count: scorecardSummary.counts.lean_yes },
                                  { label: 'Lean no',    tone: 'orange', count: scorecardSummary.counts.lean_no },
                                  { label: 'Strong no',  tone: 'red',    count: scorecardSummary.counts.strong_no },
                                ]}
                                pending={
                                  scorecardRequirement.requireScorecard
                                    ? scorecardRequirement.pending.map((row) => ({
                                        id: row.userId,
                                        name: row.name,
                                        role: row.roleLabel ?? null,
                                        required: true,
                                        requested: !!row.lastRequestedAt,
                                        onRequest: () => handleRequestScorecard(row.userId),
                                        isMe: !!user?.id && row.userId === user.id,
                                        onComplete: handleCompleteMyScorecard,
                                      }))
                                    : pendingPanelists.map((row) => ({
                                        id: row.userId,
                                        name: row.name,
                                        role: row.role ?? null,
                                        onNudge: () => {
                                          toast({
                                            title: 'Nudge sent',
                                            description: `Reminder sent to ${row.name}.`,
                                          })
                                        },
                                      }))
                                }
                              />
                            )
                          case 'activity':
                            return candidate ? (
                              <ActivityTabSidebar activity={activity} candidateId={candidate.id} jobId={jobId} activeDays={daysInStage} />
                            ) : null
                          case 'job':
                          default:
                            return renderJobDetails()
                        }
                      })()}
                    </div>
                  </div>
                </div>
                </div>
              </div>
            </>
            )}
          <CandidateFormSheet
            isOpen={editOpen}
            onClose={() => setEditOpen(false)}
            onSubmit={handleUpdateCandidate}
            candidate={jobCandidate}
            jobId={jobId}
            isLoading={editLoading}
          />

          {candidate && (
            <CandidateProfileDownloadDialog
              open={downloadOpen}
              onOpenChange={setDownloadOpen}
              pdfOptions={{ candidate: candidate as any, job, workExperience, education, certifications }}
            />
          )}


          {scoreStageInstId && associationId && (
            <ScorecardSheet
              open={scoreOpen}
              onOpenChange={(o) => {
                setScoreOpen(o)
                if (!o) {
                  setScoreStageInstId(null)
                  setViewingScorecardId(null)
                  setScoreInitialTab(undefined)
                  void myInterviewNotes.refetch()
                  onScorecardChange?.(null)
                }
              }}
              stageName={scoreStageName}
              associationId={associationId}
              stageInstanceId={scoreStageInstId}
              existing={viewingScorecard || myScorecardsByStage[scoreStageInstId] || null}
              isAuthor={!!(
                viewingScorecard 
                  ? user?.id === viewingScorecard.created_by 
                  : myScorecardsByStage[scoreStageInstId] && user?.id === myScorecardsByStage[scoreStageInstId].created_by
              )}
              candidateName={candidate?.candidate_name}
              candidateId={candidateId || undefined}
              jobId={jobId}
              linkedinUrl={candidate?.linkedin_url}
              jobTitle={job?.title}
              scorecardVisibility={scorecardTemplateVisibility || 'private'}
              initialTab={scoreInitialTab}
              onSubmit={async (rating, overview) => {
                await upsertMyScorecard(scoreStageInstId!, rating, overview || '')
                await refetchScorecards()
                bumpScorecardsRefresh()
                setViewingScorecardId(null)
                toast({ title: 'Scorecard saved', description: 'Your scorecard has been saved.' })
              }}
              onDelete={async () => {
                const existingScorecard = viewingScorecard || myScorecardsByStage[scoreStageInstId]
                if (existingScorecard?.id) {
                  await deleteMyScorecard(existingScorecard.id)
                  await refetchScorecards()
                  bumpScorecardsRefresh()
                  setViewingScorecardId(null)
                }
              }}
            />
          )}

          {scheduleStageId && candidateId && (
            <ScheduleInterviewSheet
              open={scheduleOpen}
              onOpenChange={(open) => {
                setScheduleOpen(open);
                if (!open) { setOldBookingId(null); setScheduleWithUserId(null); }
              }}
              candidateId={candidateId}
              candidateName={candidate?.candidate_name || ''}
              candidateEmail={candidate?.email || ''}
              candidatePhone={candidate?.phone}
              jobId={jobId}
              jobTitle={job?.title || 'Job'}
              organizationId={organizationId!}
              jhsId={scheduleStageId}
              stageName={scheduleStageName}
              associationId={associationId!}
              oldBookingId={oldBookingId}
              withUserId={scheduleWithUserId}
              onCandidateChanged={() => void reloadCandidateDetails()}
            />
          )}

          </div>
        </div>

      {/* Minimizable Email Composer (portal to body) */}
      <MinimizableEmailComposer
        isOpen={emailComposerOpen}
        onOpenChange={(open) => {
          if (!open) resetEmailComposer()
          else setEmailComposerOpen(open)
        }}
        candidateId={candidateId || undefined}
        jobId={jobId}
        defaultTo={emailComposerTo ?? candidate?.email}
        candidateName={candidate?.candidate_name}
        onSuccess={resetEmailComposer}
        jhsId={currentStageId || undefined}
        associationId={associationId || undefined}
        mode={emailComposerMode}
        inReplyToMessageId={emailComposerReplyToId}
        defaultSubject={emailComposerSubject}
        defaultBody={emailComposerBody}
        defaultCc={emailComposerCc}
      />

      {/* Rejection Dialog */}
      {associationId && (
        <RejectionDialog
          open={rejectionDialogOpen}
          onOpenChange={(open) => {
            setRejectionDialogOpen(open);
            // Refetch association status when dialog closes to catch any changes
            if (!open && candidateId && jobId) {
              refetchAssociationStatus();
            }
          }}
          associationId={associationId}
          candidateName={candidate?.candidate_name || 'Candidate'}
          candidateEmail={candidate?.email || ''}
          candidateId={candidateId || undefined}
          jobId={jobId}
          jobTitle={job?.title}
          onSuccess={handleRejectionSuccess}
          notice={offerNoticeForReject ? 'Their offer letters for this job are deleted.' : undefined}
        />
      )}

      {associationId && candidateId && candidate && (
        <MarkHiredDialog
          open={markHiredOpen}
          onOpenChange={setMarkHiredOpen}
          applicationId={associationId}
          candidateId={candidateId}
          candidateName={candidate.candidate_name || 'Candidate'}
          jobId={jobId}
          canCloseJob={canCloseJob}
          onCreateOffer={() => { setEditingOffer(null); setOfferFormOpen(true) }}
          onEditOffer={(offer) => { setEditingOffer(offer); setOfferFormOpen(true) }}
          onSuccess={async ({ openingsRemaining }) => {
            await refetchAssociationStatus()
            onStageChanged?.()
            // The hire filled the last opening: offer to close the job, Filled
            // chosen (Allan, 2026-11-24), once the hire dialog has gone.
            if (openingsRemaining === 0 && canCloseJob && jobId && job?.status === 'open') {
              window.setTimeout(() => void closeJob(
                { id: jobId, title: job?.title, status: job?.status, organization_id: job?.organization_id },
                {
                  queryClient: summaryQueryClient,
                  preset: 'filled',
                  afterHire: true,
                  onDone: () => { setJob((j: any) => (j ? { ...j, status: 'closed' } : j)); onStageChanged?.() },
                },
              ), 700)
            }
          }}
        />
      )}
      
      {associationId && hireCredit.data && canChangeHire && (
        <ChangeHireCreditDialog
          open={changeCreditOpen}
          onOpenChange={setChangeCreditOpen}
          applicationId={associationId}
          jobId={jobId}
          candidateFirstName={(candidate?.first_name || candidate?.candidate_name || '').trim().split(/\s+/)[0] || 'this candidate'}
          credit={hireCredit.data}
        />
      )}

      {/* Offer Form Overlay */}
      {candidate && job && (
        <MinimizableOfferComposer
          isOpen={offerFormOpen}
          onOpenChange={(open) => {
            setOfferFormOpen(open)
            if (!open) setEditingOffer(null)
          }}
          candidateId={candidate.id}
          candidateName={candidate.candidate_name}
          jobId={jobId}
          jobTitle={job.title}
          organizationId={organizationId || ''}
          editingOffer={editingOffer}
        />
      )}

      {/* Simple Schedule Interview Sheet (not stage-specific) */}
      {candidateId && organizationId && candidate && (
        <SimpleScheduleInterviewSheet
          open={simpleScheduleOpen}
          onOpenChange={setSimpleScheduleOpen}
          candidateId={candidateId}
          candidateName={candidate.candidate_name || 'Candidate'}
          candidateEmail={candidate.email || ''}
          candidatePhone={candidate.phone}
          organizationId={organizationId}
          jhsId={currentStageId}
          onCandidateChanged={() => void reloadCandidateDetails()}
        />
      )}
    </div>

  </>
  )
}

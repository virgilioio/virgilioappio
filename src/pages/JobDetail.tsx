import { ClientViewStrip } from '@/components/jobs/ClientViewStrip'
import { readSkillPriorities } from '@/lib/skillPriority'
import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { useParams, useNavigate, useSearchParams, useLocation } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabaseClient'
import { useAuth } from '@/contexts/AuthContext'
import { usePermissions } from '@/hooks/usePermissions'
import { useJobRole } from '@/hooks/useJobRole'
import { useCandidates } from '@/hooks/useCandidates'
import { useJobAssignments } from '@/hooks/useJobAssignments'
import { useJobs } from '@/hooks/useJobs'
import { useJobSourcingProject } from '@/hooks/useJobSourcingProject'
import { useJobPostings } from '@/hooks/useJobPostings'
import { JobSetupLayout } from '@/components/jobs/JobSetupLayout'
import { JobPostingsTab } from '@/components/jobs/JobPostingsTab'
import { useCareersPageSettings } from '@/hooks/useCareersPageSettings'
import { buildPostingPath, buildPostingUrl } from '@/lib/postingUrl'
import { postingFacts } from '@/lib/jobShare'
import type { ShareKitPost } from '@/components/jobs/share/JobShareKit'
import { copyToClipboard } from '@/utils/clipboard'
import { inPipelineSection, saveCandidateNavOrder, type PipelineSection as NavSection } from '@/lib/candidateNavOrder'

import { HiringTeamManageDialog } from '@/components/jobs/HiringTeamManageDialog'
import { PostingSheet } from '@/components/jobs/postings/PostingSheet'

import { JobDetailMobileHeader } from '@/components/jobs/JobDetailMobileHeader'

import { JobHero } from '@/components/jobs/JobHero'
import { cn } from '@/lib/utils'
import { PipelineSectionTabs, type PipelineSection } from '@/components/jobs/PipelineSectionTabs'
import { SelectionBar } from '@/components/shared/SelectionBar'
import { JobSuggestedTab } from '@/components/jobs/suggested/JobSuggestedTab'

import CandidateFormSheet from '@/components/candidates/CandidateFormSheet'

import { JobFormSheet } from '@/components/jobs/JobFormSheet'
import { JobWizard } from '@/components/jobs/JobWizard'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ArrowLeft, Archive, LayoutGrid, List, UserPlus, Sparkles, Mail, ClipboardCheck, Search, Filter, CheckSquare } from 'lucide-react'
import { TableToolbar, TableSearch, TableSegmented } from '@/components/ui/table-toolbar'
import { PipelineToolbar } from '@/components/jobs/PipelineToolbar'
import { PipelineFlatSection } from '@/components/jobs/sections/PipelineFlatSection'
import { matchesPipelineFilters, matchesPipelineSearch, type PipelineFilter } from '@/components/jobs/pipelineFilters'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { SHELL_BREAKPOINT, useIsMobile } from '@/hooks/use-mobile'
import { Skeleton } from '@/components/ui/skeleton'
import { HeroCardSkeleton, PipelineSectionTabsSkeleton } from '@/components/ui/hero-skeletons'
import { TableSkeleton } from '@/components/ui/table-states'
import { GioEmptyState } from '@/components/ui/GioEmptyState'
import { SuggestedCandidatesLoader } from '@/components/sourcing/SuggestedCandidatesLoader'
import { toast } from '@/hooks/use-toast'
import { SalaryInsightsCard } from '@/components/jobs/SalaryInsightsCard'
import { JobBriefingTab } from '@/components/jobs/JobBriefingTab'
import { JobOverviewTab } from '@/components/jobs/JobOverviewTab'
import { JobSourcingTab } from '@/components/jobs/JobSourcingTab'
import { PipelineOverview, type PipelineBulkHandle } from '@/components/jobs/PipelineOverview'
import { jobBulkMenu } from '@/components/jobs/jobBulkMenu'
import { ScrollArea } from '@/components/ui/scroll-area'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { usePipelineActions, PipelineAssociation } from '@/hooks/usePipelineActions'
import CandidateProfileSheet from '@/components/candidates/CandidateProfileSheet'
import UniversalCandidateProfileSheet from '@/components/candidates/UniversalCandidateProfileSheet'
import BulkMoveJobCandidatesToPipelineDialog from '@/components/candidates/BulkMoveJobCandidatesToPipelineDialog'
import { BulkRejectionDialog } from '@/components/candidates/BulkRejectionDialog'
import { MinimizableEmailComposer } from '@/components/candidates/MinimizableEmailComposer'
import { DuplicateFlowDialog } from '@/components/candidates/duplicate/DuplicateFlowDialog'
import { useJobMatchingCandidates, MatchedCandidate } from '@/hooks/useJobMatchingCandidates'
import { useJobMatchingCandidatesCount } from '@/hooks/useJobMatchingCandidatesCount'
import { useJobSuggestedCandidates, useJobSuggestedCandidatesCount } from '@/hooks/useJobSuggestedCandidates'
import { useRealTimeSkillMatching } from '@/hooks/useRealTimeSkillMatching'
import { ApplicationReviewSheet } from '@/components/candidates/ApplicationReviewSheet'
import { isPublishGateError } from '@/lib/jobTeam'
import { inChunks } from '@/lib/fetchAllRows'
import { DeleteJobDialog } from '@/components/jobs/DeleteJobDialog'
import { archiveJob, closeJob } from '@/components/jobs/jobStatusActions'
import { useScrollMemory } from '@/lib/scrollMemory'
import { FitQueueProvider } from '@/lib/fitQueueStatus'
import { usePipelineSort, usePipelineLastActivity } from '@/hooks/usePipelineSort'
import { PipelineSortMenu } from '@/components/jobs/PipelineSortMenu'


export default function JobDetail() {
  const params = useParams<{ id?: string; jobId?: string }>()
  const id = params.id || params.jobId
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const location = useLocation()
  const { user, userType } = useAuth()
  const permissions = usePermissions()
  const { isHiringManagerOnJob, isInterviewerOnJob, isRecruiterOnJob, jobRole } = useJobRole(id)
  // Find contact details spends credits: admins and this job's Recruiter or Sourcer (contact_lookup_allowed).
  const canFindContacts = permissions.isAdmin || permissions.isWorkspaceOwner || permissions.isPlatformAdmin
    || jobRole === 'recruiter' || jobRole === 'sourcer'
  const isRestrictedViewer = (isHiringManagerOnJob || isInterviewerOnJob) && !permissions.isAdmin && !permissions.isWorkspaceOwner && !permissions.isPlatformAdmin
  const isMobile = useIsMobile()
  
  const [showAddCandidate, setShowAddCandidate] = useState(false)
  const [showApplicationReview, setShowApplicationReview] = useState(false)
  const [editingCandidate, setEditingCandidate] = useState<any>(null)
  const [activeTab, setActiveTab] = useState('pipeline')
  // §9: each tab keeps its own scroll position when you switch away and back.
  const briefingScrollRef = useRef<HTMLDivElement>(null)
  const postingsScrollRef = useRef<HTMLDivElement>(null)
  const sourcingScrollRef = useRef<HTMLDivElement>(null)
  useScrollMemory(briefingScrollRef, `job:${id}:candidates`, activeTab === 'candidates')
  useScrollMemory(postingsScrollRef, `job:${id}:postings`, activeTab === 'postings')
  useScrollMemory(sourcingScrollRef, `job:${id}:sourcing`, activeTab === 'sourcing')
  const [showHiringTeamDialog, setShowHiringTeamDialog] = useState(false)
  const [showCreatePostingSheet, setShowCreatePostingSheet] = useState(false)
  
  // Guard: reset to allowed tab if restricted viewer lands on a restricted tab
  useEffect(() => {
    if (isRestrictedViewer && (activeTab === 'all-candidates' || activeTab === 'job-setup')) {
      setActiveTab('pipeline')
    }
  }, [isRestrictedViewer, activeTab])

  // Deep link: /jobs/:id/setup (optionally #hiring-team) opens the Setup tab.
  useEffect(() => {
    if (location.pathname.endsWith('/setup')) {
      setActiveTab('job-setup')
    }
  }, [location.pathname])

  // Setup quick-links can ask the page to switch tabs via a custom event.
  useEffect(() => {
    const onNav = (e: Event) => {
      const detail = (e as CustomEvent).detail
      if (detail === 'overview' || detail === 'postings' || detail === 'job-setup' || detail === 'pipeline' || detail === 'candidates' || detail === 'sourcing') {
        setActiveTab(detail)
      }
    }
    window.addEventListener('job-detail:nav', onNav as EventListener)
    return () => window.removeEventListener('job-detail:nav', onNav as EventListener)
  }, [])
  const [showEditJobModal, setShowEditJobModal] = useState(false)
  const [pipelineView, setPipelineView] = useState<'board' | 'list'>(() => {
    if (typeof window === 'undefined') return 'board'
    const saved = localStorage.getItem('jobPipelineView')
    if (saved) return saved === 'list' ? 'list' : 'board'
    // Phones open the list (it has a phone layout); everything else opens the board.
    // A saved choice always wins.
    return window.innerWidth < SHELL_BREAKPOINT ? 'list' : 'board'
  })
  useEffect(() => {
    try { localStorage.setItem('jobPipelineView', pipelineView) } catch {}
  }, [pipelineView])
  const [selectionMode, setSelectionMode] = useState(false)
  const [selectedCandidateIds, setSelectedCandidateIds] = useState<string[]>([])
  // The board's bulk handle: the selection bar's "Move to stage" moves cards like a drag.
  const pipelineBulkRef = useRef<PipelineBulkHandle | null>(null)
  const [pipelineSearch, setPipelineSearch] = useState('')
  const [pipelineRefreshing, setPipelineRefreshing] = useState(false)
  const [pipelineFilters, setPipelineFilters] = useState<PipelineFilter[]>([])

  // Changing filters or the query drops any selection — the set is no longer what you saw.
  useEffect(() => {
    setSelectedCandidateIds([])
    setSelectionMode(false)
  }, [pipelineFilters, pipelineSearch])

  /** Filters + query applied to the non-board section lists (same source of truth). */
  const applyPipelineNarrowing = useCallback((rows: any[]) => {
    return (rows || []).filter((r) =>
      matchesPipelineFilters(
        {
          is_favorite: r?.is_favorite,
          created_at: r?.created_at,
          entered_stage_at: r?.entered_stage_at,
          ai_fit_score: typeof r?.ai_fit_score === 'number' ? r.ai_fit_score : r?.fit_score,
        },
        pipelineFilters,
      ) &&
      matchesPipelineSearch(
        {
          candidate_name: r?.candidate_name,
          candidate_role: r?.current_job_title ?? r?.current_role,
          candidate_company: r?.company_current ?? r?.current_company,
        },
        pipelineSearch,
      ),
    )
  }, [pipelineFilters, pipelineSearch])
  
  const [pipelineRefresh, setPipelineRefresh] = useState(0)
  const [showBulkRejectionDialog, setShowBulkRejectionDialog] = useState(false)
  const [showBulkEmailDialog, setShowBulkEmailDialog] = useState(false)
  const [showMergeDialog, setShowMergeDialog] = useState(false)
  const [duplicateInfo, setDuplicateInfo] = useState<{
    existing: any
    incoming: any
    merged: any
  } | null>(null)

  // In-place profile sheet state with navigation
  const [profileOpen, setProfileOpen] = useState(false)
  const [profileCandidateId, setProfileCandidateId] = useState<string | null>(null)
  const [profileContext, setProfileContext] = useState<'application' | 'pipeline' | 'suggested' | null>(null)
  const [profileCandidateList, setProfileCandidateList] = useState<any[]>([])
  const [profileCurrentIndex, setProfileCurrentIndex] = useState(0)
  
  // Apollo candidate state for suggested tab
  const [selectedApolloId, setSelectedApolloId] = useState<string | null>(null)
  const [selectedApolloData, setSelectedApolloData] = useState<any>(null)
  
  // Auto-open scorecard from URL parameter (for AI note-taker notifications)
  const [autoOpenScorecard, setAutoOpenScorecard] = useState(false)
  const [autoOpenScorecardStageId, setAutoOpenScorecardStageId] = useState<string | null>(null)
  // Auto-open existing scorecard by ID from URL (?scorecard=<id>)
  const [autoOpenScorecardId, setAutoOpenScorecardId] = useState<string | null>(null)

  // Helper to update URL with candidate parameter (preserves scorecard param)
  const updateCandidateUrl = (candidateId: string | null) => {
    const newParams = new URLSearchParams(searchParams)
    if (candidateId) {
      newParams.set('candidate', candidateId)
    } else {
      newParams.delete('candidate')
      newParams.delete('scorecard')
      newParams.delete('open')
      newParams.delete('stage')
    }
    setSearchParams(newParams, { replace: true })
  }

  // Helper to update URL with scorecard parameter (preserves candidate)
  const updateScorecardUrl = (scorecardId: string | null) => {
    const newParams = new URLSearchParams(searchParams)
    if (scorecardId) {
      newParams.set('scorecard', scorecardId)
      newParams.delete('open')
      newParams.delete('stage')
    } else {
      newParams.delete('scorecard')
    }
    setSearchParams(newParams, { replace: true })
  }

  // Helper to get candidate ID from URL
  const getCandidateIdFromUrl = () => {
    return searchParams.get('candidate')
  }

  const openProfileInPlace = (
    candidateId: string,
    context: 'application' | 'pipeline' | 'suggested' = 'application',
    candidateList: any[] = [],
    /** The list it's opened from; its order was just saved, and the profile's ‹ › walk it. */
    navSection?: NavSection,
  ) => {
    // For application/pipeline contexts, navigate to the dedicated candidate profile route.
    // Suggested (Apollo/PDL) context still uses the in-place overlay since those previews may not have a real candidate row.
    if (context !== 'suggested') {
      navigate(`/jobs/${id}/candidates/${candidateId}`, navSection ? { state: { navSection } } : undefined)
      return
    }

    const index = candidateList.findIndex((c: any) => c.id === candidateId || c.candidate_id === candidateId)
    setProfileCandidateId(candidateId)
    setProfileContext(context)
    setProfileCandidateList(candidateList)
    setProfileCurrentIndex(index >= 0 ? index : 0)
    setProfileOpen(true)
    // Clear Apollo state when opening non-Apollo profiles
    setSelectedApolloId(null)
    setSelectedApolloData(null)

    // Update URL
    updateCandidateUrl(candidateId)
  }

  // Navigation functions for profile sheet
  const handleNavigatePrev = () => {
    if (profileCurrentIndex > 0) {
      const newIndex = profileCurrentIndex - 1
      const candidate = profileCandidateList[newIndex]
      if (candidate) {
        setProfileCurrentIndex(newIndex)
        
        // Handle Apollo vs local candidates for suggested context
        if (profileContext === 'suggested' && candidate.source === 'apollo' && !candidate.candidate_id) {
          setSelectedApolloId(candidate.apollo_id || candidate.id)
          setSelectedApolloData({
            candidate_name: candidate.candidate_name,
            headline: candidate.headline,
            current_company: candidate.current_company,
            current_role: candidate.current_role,
            location: candidate.location,
            linkedin_url: candidate.linkedin_url,
            has_email: candidate.has_email,
            has_phone: candidate.has_phone,
            apollo_score: candidate.apollo_score
          })
          setProfileCandidateId(null)
        } else {
          setSelectedApolloId(null)
          setSelectedApolloData(null)
          setProfileCandidateId(candidate.candidate_id || candidate.id)
        }
        
        updateCandidateUrl(candidate.id)
      }
    }
  }

  const handleNavigateNext = () => {
    if (profileCurrentIndex < profileCandidateList.length - 1) {
      const newIndex = profileCurrentIndex + 1
      const candidate = profileCandidateList[newIndex]
      if (candidate) {
        setProfileCurrentIndex(newIndex)
        
        // Handle Apollo vs local candidates for suggested context
        if (profileContext === 'suggested' && candidate.source === 'apollo' && !candidate.candidate_id) {
          setSelectedApolloId(candidate.apollo_id || candidate.id)
          setSelectedApolloData({
            candidate_name: candidate.candidate_name,
            headline: candidate.headline,
            current_company: candidate.current_company,
            current_role: candidate.current_role,
            location: candidate.location,
            linkedin_url: candidate.linkedin_url,
            has_email: candidate.has_email,
            has_phone: candidate.has_phone,
            apollo_score: candidate.apollo_score
          })
          setProfileCandidateId(null)
        } else {
          setSelectedApolloId(null)
          setSelectedApolloData(null)
          setProfileCandidateId(candidate.candidate_id || candidate.id)
        }
        
        updateCandidateUrl(candidate.id)
      }
    }
  }

  // Wrapper for opening pipeline candidates with URL support
  // Uses navigation order from PipelineOverview when provided
  const openPipelineProfile = (candidateId: string, navigationOrder?: string[]) => {
    // Build candidate list from all pipeline candidates
    const allPipelineCandidates = [
      ...recruitingProcessCandidates,
      ...matchingCandidates,
      ...offersCandidates, 
      ...hiredCandidates,
      ...rejectedCandidates
    ];

    // Freeze the board order so the profile route's prev/next arrows follow
    // the exact pipeline sequence (and stay stable after a rejection).
    if (id && navigationOrder && navigationOrder.length > 0) {
      saveCandidateNavOrder(id, 'recruiting', navigationOrder)
    }
    
    // If we have a navigation order snapshot from PipelineOverview, use it!
    // This ensures navigation matches the exact visual order on the board
    if (navigationOrder && navigationOrder.length > 0) {

      // Create lookup map by candidate_id
      const candidateMap = new Map<string, any>();
      allPipelineCandidates.forEach(c => {
        const id = c.candidate_id || c.id;
        if (id) candidateMap.set(id, c);
      });
      
      // Build ordered list matching the navigation order
      const orderedCandidates = navigationOrder
        .map(id => candidateMap.get(id))
        .filter(Boolean);
      
      // Only use ordered list if we found most candidates (fallback safety)
      if (orderedCandidates.length >= navigationOrder.length * 0.8) {
        openProfileInPlace(candidateId, 'pipeline', orderedCandidates, 'recruiting');
        return;
      }
    }
    
    // Fallback to default order
    openProfileInPlace(candidateId, 'pipeline', allPipelineCandidates);
  }

  const hasPrev = profileCurrentIndex > 0
  const hasNext = profileCurrentIndex < profileCandidateList.length - 1

  // Create wrapper functions for different candidate contexts
  const openApplicationProfile = (candidateId: string) => openProfileInPlace(candidateId, 'application', applicationReviewCandidates)
  const openOffersProfile = (candidateId: string) => openProfileInPlace(candidateId, 'pipeline', offersCandidates)
  const openHiredProfile = (candidateId: string) => openProfileInPlace(candidateId, 'pipeline', hiredCandidates)
  const openRejectedProfile = (candidateId: string) => openProfileInPlace(candidateId, 'pipeline', rejectedCandidates)
  // Handle opening suggested/matched candidate profiles (may be Apollo or local)
  const openSuggestedProfile = (candidateId: string) => {
    const candidate = matchingCandidates.find((c: MatchedCandidate) => c.id === candidateId)
    
    if (candidate?.source === 'apollo' && !candidate?.candidate_id) {
      // Uncollected Apollo candidate - show Apollo preview sheet
      setSelectedApolloId(candidate.apollo_id || candidate.id)
      setSelectedApolloData({
        candidate_name: candidate.candidate_name,
        headline: candidate.headline,
        current_company: candidate.current_company,
        current_role: candidate.current_role,
        location: candidate.location,
        linkedin_url: candidate.linkedin_url,
        has_email: candidate.has_email,
        has_phone: candidate.has_phone,
        apollo_score: candidate.apollo_score
      })
      setProfileCandidateId(null) // No real candidate ID yet
      setProfileContext('suggested')
      setProfileCandidateList(matchingCandidates)
      const index = matchingCandidates.findIndex((c: MatchedCandidate) => c.id === candidateId)
      setProfileCurrentIndex(index >= 0 ? index : 0)
      setProfileOpen(true)
      updateCandidateUrl(candidateId)
    } else {
      // Local or collected candidate - use regular candidate profile
      setSelectedApolloId(null)
      setSelectedApolloData(null)
      const realCandidateId = candidate?.candidate_id || candidateId
      openProfileInPlace(realCandidateId, 'suggested', matchingCandidates)
    }
  }

  // Inner tabs for Pipeline section
  const [pipelineSectionTab, setPipelineSectionTab] = useState<'suggested' | 'application' | 'recruiting' | 'offers' | 'hired' | 'rejected'>('recruiting')
  // The pipeline's Sort for the tab on screen (remembered per tab in this browser, `?sort=` in the address).
  const { sortKey: pipelineSort, setSortKey: setPipelineSort, options: pipelineSortOptions } =
    usePipelineSort(pipelineSectionTab, activeTab === 'pipeline')
  const { data: pipelineLastActivity } = usePipelineLastActivity(id, pipelineSort === 'activity')
  const pipelineSortMenu = pipelineSort ? (
    <PipelineSortMenu value={pipelineSort} options={pipelineSortOptions} onChange={setPipelineSort} />
  ) : undefined

  // Deep link: /jobs/:id?tab=pipeline&section=suggested lands on Pipeline > Suggested.
  useEffect(() => {
    if (searchParams.get('tab') === 'pipeline') setActiveTab('pipeline')
    const section = searchParams.get('section')
    if (section === 'suggested' || section === 'application' || section === 'recruiting' || section === 'offers' || section === 'hired' || section === 'rejected') {
      setPipelineSectionTab(section)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams])

  // Deep link: /jobs/:id?review=1 (the dashboard queue's Start review, 2026-11-14) lands
  // on Pipeline > Application review with the review sheet open, once; the parameter
  // leaves the address so Back and a reload don't reopen it.
  useEffect(() => {
    if (searchParams.get('review') !== '1' || isRestrictedViewer) return
    setActiveTab('pipeline')
    setPipelineSectionTab('application')
    setShowApplicationReview(true)
    const next = new URLSearchParams(searchParams)
    next.delete('review')
    setSearchParams(next, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, isRestrictedViewer])

  // Force restricted viewers (HM/Interviewer) to 'recruiting' tab only
  useEffect(() => {
    if (isRestrictedViewer && pipelineSectionTab !== 'recruiting') {
      setPipelineSectionTab('recruiting')
    }
  }, [isRestrictedViewer, pipelineSectionTab])

  // Assocations and status-based lists
  const { fetchAssociationsForJob, updateAssociationStatus, moveAssociationToStage } = usePipelineActions()
  const [associations, setAssociations] = useState<PipelineAssociation[]>([])
  const [stageMap, setStageMap] = useState<Record<string, { type: string; name: string; position: number }>>({})
  const [offersCandidates, setOffersCandidates] = useState<any[]>([])
  const [hiredCandidates, setHiredCandidates] = useState<any[]>([])
  const [rejectedCandidates, setRejectedCandidates] = useState<any[]>([])
  const [recruitingProcessCandidates, setRecruitingProcessCandidates] = useState<any[]>([])
  const [suggestedCandidates, setSuggestedCandidates] = useState<any[]>([])
  const [allAssociatedCandidates, setAllAssociatedCandidates] = useState<any[]>([])
  const [statusListsLoading, setStatusListsLoading] = useState(false)
  // §16: the flat sections show their skeleton until the associations first answer,
  // an error with Retry if that fails or takes over 15s, and only then empty.
  const [associationsLoaded, setAssociationsLoaded] = useState(false)
  const [associationsError, setAssociationsError] = useState<'failed' | 'timeout' | null>(null)
  const [associationsRetry, setAssociationsRetry] = useState(0)
  // True once the section lists have been built the first time; refreshes keep showing them.
  const [sectionListsReady, setSectionListsReady] = useState(false)
  const [stageMapLoaded, setStageMapLoaded] = useState(false)
  // Moving to another job reuses this page: start its first load from scratch, so the
  // previous job's lists never show under the new job's header.
  const loadedJobId = useRef(id)
  useEffect(() => {
    if (loadedJobId.current === id) return
    loadedJobId.current = id
    setAssociations([])
    setAssociationsLoaded(false)
    setAssociationsError(null)
    setSectionListsReady(false)
    setStageMapLoaded(false)
  }, [id])

  // Jobs hook for updating
  const { updateJob, deleteJob, isLoading: jobUpdateLoading } = useJobs()
  const queryClient = useQueryClient()
  const [showDuplicateWizard, setShowDuplicateWizard] = useState(false)
  const [duplicateInitialData, setDuplicateInitialData] = useState<any>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  // Job assignments hook
  const {
    assignments,
    assignUserToJob,
    removeUserFromJob,
    isLoading: assignmentsLoading
  } = useJobAssignments(id!)

  // Sourcing project shortcut
  const { project: sourcingProject, ensureProject: ensureSourcingProject } = useJobSourcingProject(id)
  const { postings: jobPostings, refetch: refetchJobPostings } = useJobPostings(id!)
  const activePosting = (jobPostings || []).find((p) => p.is_active) || (jobPostings || [])[0] || null
  const hasJobPosting = (jobPostings || []).length > 0
  const { settings: careersSettings } = useCareersPageSettings()
  const companySlug = careersSettings?.company_slug ?? null
  const openActivePosting = () => {
    if (!activePosting) return
    const path = buildPostingPath({
      postingSlug: activePosting.slug,
      organizationId: job?.organization_id ?? null,
      companySlug,
    })
    window.open(path, '_blank', 'noopener')
  }

  // Candidates hook with new functions
  const {
    candidates,
    isLoading: candidatesLoading,
    addCandidate,
    confirmMergeCandidate,
    updateCandidate,
    deleteCandidate,
    markCandidateAsViewed,
    isCandidateNewForUser
  } = useCandidates(id!)

  // Application review candidates derived from associations + stageMap
  const [applicationReviewCandidates, setApplicationReviewCandidates] = useState<any[]>([])

  const applicationReviewStageId = useMemo(() => {
    // Find the job_hiring_stage ID for the application_review stage type
    for (const [jhsId, info] of Object.entries(stageMap)) {
      if (info.type === 'application_review') return jhsId
    }
    return null
  }, [stageMap])

  const applicationCount = useMemo(() => {
    return associations.filter(a => 
      a.status === 'active' && 
      a.current_stage_id === applicationReviewStageId
    ).length
  }, [associations, applicationReviewStageId])

  // Open in-place sheet for Application Review rows
  const handleApplicationRowClick = (candidateId: string) => {
    if (id) saveCandidateNavOrder(id, 'application', applicationReviewCandidates.map((c: any) => c.id))
    openProfileInPlace(candidateId, 'application', applicationReviewCandidates, 'application')
  }

  // Derived job stats
  const offerCount = useMemo(() => associations.filter(a => a.status !== 'rejected' && (a.status === 'offer' || (a.current_stage_id && stageMap[a.current_stage_id!]?.type === 'offer'))).length, [associations, stageMap])
  const hiredCount = useMemo(() => associations.filter(a => a.status === 'hired').length, [associations])
  const rejectedCount = useMemo(() => associations.filter(a => a.status === 'rejected').length, [associations])
  const activeCount = useMemo(() => associations.filter(a => a.status !== 'rejected').length, [associations])
  const totalCandidates = useMemo(() => associations.length, [associations])
  const recruitingCount = useMemo(() => 
    associations.filter(a => 
      a.status !== 'rejected' && 
      a.status !== 'hired' && 
      a.status !== 'offer' &&
      a.current_stage_id &&
      stageMap[a.current_stage_id]?.type !== 'offer' &&
      stageMap[a.current_stage_id]?.type !== 'application_review'
    ).length, 
    [associations, stageMap]
  )

  // ── Flat sections (Application review · Job offers · Hired · Rejected) ────
  // Declared before any early return so the hook count stays stable across renders.
  const sectionCandidateList =
    pipelineSectionTab === 'application'
      ? applicationReviewCandidates
      : pipelineSectionTab === 'offers'
        ? offersCandidates
        : pipelineSectionTab === 'hired'
          ? hiredCandidates
          : rejectedCandidates

  const sectionProfileContext = pipelineSectionTab === 'application' ? 'application' : 'pipeline'

  // The first stage after Application review, in pipeline order.
  const screeningStageId = useMemo(() => {
    const entries = Object.entries(stageMap).sort(([, x], [, y]) => x.position - y.position)
    const next = entries.find(
      ([, v]) => v.type !== 'application_review' && v.type !== 'offer' && v.type !== 'onboarding',
    )
    return next ? next[0] : null
  }, [stageMap])
  const nextStageName = screeningStageId ? stageMap[screeningStageId]?.name : undefined

  const advanceToScreening = async (candidateId: string) => {
    const assoc = associations.find((a) => a.candidate_id === candidateId)
    if (!assoc || !screeningStageId) return
    await moveAssociationToStage(assoc.id, screeningStageId)
    setPipelineRefresh((v) => v + 1)
  }

  // Moves the selected candidates of a flat section (no board on screen) to a stage.
  const moveSelectedToStage = async (stageId: string, ids: string[] = selectedCandidateIds) => {
    const stageName = stageMap[stageId]?.name ?? 'the stage'
    const targets = associations.filter(
      (a) => ids.includes(a.candidate_id) && a.current_stage_id !== stageId,
    )
    setSelectedCandidateIds([])
    if (!targets.length) return
    const results = await Promise.allSettled(
      targets.map((a) => moveAssociationToStage(a.id, stageId, { silent: true })),
    )
    const ok = results.filter((r) => r.status === 'fulfilled').length
    const failed = results.length - ok
    if (ok) toast({ title: `${ok} candidate${ok === 1 ? '' : 's'} moved to ${stageName}` })
    if (failed) {
      const retryIds = targets.filter((_, i) => results[i].status === 'rejected').map((a) => a.candidate_id)
      toast({
        title: `Couldn't move ${failed} candidate${failed === 1 ? '' : 's'}`,
        variant: 'destructive',
        action: (
          <button onClick={() => void moveSelectedToStage(stageId, retryIds)}>Retry</button>
        ),
      })
    }
    setPipelineRefresh((v) => v + 1)
  }

  const sectionHandlers = useMemo(
    () => ({
      onOpenRow: (row: any) =>
        openProfileInPlace(row.id, sectionProfileContext as any, sectionCandidateList, pipelineSectionTab as NavSection),
      onAdvance: (row: any) => advanceToScreening(row.id),
      nextStageName,
      onBulkMoveStage: () => {
        if (screeningStageId) void moveSelectedToStage(screeningStageId)
      },
      onReject: (row: any) => {
        setSelectedCandidateIds([row.id])
        setShowBulkRejectionDialog(true)
      },
      onMoveToJob: (row: any) =>
        openProfileInPlace(row.id, sectionProfileContext as any, sectionCandidateList, pipelineSectionTab as NavSection),
      onBulkEmail: () => setShowBulkEmailDialog(true),
      onBulkReject: () => setShowBulkRejectionDialog(true),
      onStartReview: () => {
        if (applicationReviewCandidates.length > 0) setShowApplicationReview(true)
      },
      onSharePosting: () => {
        if (activePosting) openActivePosting()
        else setShowCreatePostingSheet(true)
      },
      onDraftOffer: () => {
        const first = offersCandidates[0] || recruitingProcessCandidates[0]
        if (first && id) {
          const fromOffers = offersCandidates.length > 0
          saveCandidateNavOrder(id, fromOffers ? 'offers' : 'recruiting', (fromOffers ? offersCandidates : recruitingProcessCandidates).map((c: any) => c.id))
          openProfileInPlace(first.id, 'pipeline', offersCandidates, fromOffers ? 'offers' : 'recruiting')
        }
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sectionCandidateList, sectionProfileContext, pipelineSectionTab, screeningStageId, nextStageName, selectedCandidateIds, associations, activePosting, applicationReviewCandidates],
  )

  // Real-time skill matching for suggested count (using existing job from query below)  
  const { matchingData: skillMatchingData } = useRealTimeSkillMatching({
    skills: [],
    location: '',
    salaryMin: 0,
    salaryMax: 0,
    currency: 'USD'
  })

  // Background count hook - always enabled for tab badge
  const { count: suggestedCount } = useJobSuggestedCandidatesCount({
    jobId: id || '',
    enabled: !!id
  })

  // Note: AI matching candidates hook will be moved after job query
  
  // Load stage map for this job
  useEffect(() => {
    if (!id) return
    const load = async () => {
      const { data, error } = await supabase
        .from('job_hiring_stages')
        .select('id, position, custom_stage_name, stage:job_stages(stage_type, stage_name)')
        .eq('job_id', id)
        .is('removed_at', null)
      if (!error && data) {
        const m: Record<string, { type: string; name: string; position: number }> = {}
        ;(data as any[]).forEach((row: any) => {
          m[row.id] = {
            type: row.stage?.stage_type,
            name: row.custom_stage_name || row.stage?.stage_name,
            position: row.position ?? 0,
          }
        })
        setStageMap(m)
      }
      // Ready either way: the lists need the map to sort by stage type, and a failed
      // map still lets them build by status rather than wait forever.
      setStageMapLoaded(true)
    }
    load()
  }, [id])

  // Load associations for status tabs
  useEffect(() => {
    if (!id) return
    let cancelled = false
    const load = async () => {
      try {
        const list = await fetchAssociationsForJob(id, { throwOnError: true })
        if (cancelled) return
        setAssociations(list)
        setAssociationsLoaded(true)
        setAssociationsError(null)
      } catch {
        if (cancelled) return
        // After a first success, keep what's on screen; before it, show the error.
        setAssociationsError((prev) => prev ?? 'failed')
      }
    }
    load()
    return () => { cancelled = true }
  }, [id, fetchAssociationsForJob, pipelineRefresh, associationsRetry])

  useEffect(() => {
    if (sectionListsReady || associationsError) return
    const timer = setTimeout(() => setAssociationsError('timeout'), 15000)
    return () => clearTimeout(timer)
  }, [sectionListsReady, associationsError, associationsRetry])

  // Load candidate details for offers/hired/rejected/application-review and all associated
  useEffect(() => {
    // §16: build the lists only once both the associations and the stage map answered.
    if (!associationsLoaded || !stageMapLoaded) return
    let cancelled = false
    const run = async () => {
      if (!associations.length) {
        setOffersCandidates([]); setHiredCandidates([]); setRejectedCandidates([]); setRecruitingProcessCandidates([]); setAllAssociatedCandidates([]); setApplicationReviewCandidates([])
        setSectionListsReady(true)
        return
      }
      const allIdsAll = Array.from(new Set(associations.map(a => a.candidate_id)))
      // One rule for which list a candidate is in, shared with the profile's ‹ › arrows.
      const stageType = (jhsId: string) => stageMap[jhsId]?.type
      const idsIn = (section: Parameters<typeof inPipelineSection>[1]) =>
        associations.filter(a => inPipelineSection(a, section, stageType)).map(a => a.candidate_id)
      const offerIds = idsIn('offers')
      const hiredIds = idsIn('hired')
      const rejectedIds = idsIn('rejected')
      const applicationReviewAssocs = associations.filter(a => inPipelineSection(a, 'application', stageType))
      const applicationReviewIds = applicationReviewAssocs.map(a => a.candidate_id)
      const fitScoreMap = new Map(applicationReviewAssocs.map(a => [a.candidate_id, a.ai_fit_score ?? null]))
      const recruitingIds = idsIn('recruiting')
      setStatusListsLoading(true)
      // In chunks: one request with every id on a large job makes the URL too long.
      let data: any[]
      try {
        data = await inChunks(allIdsAll as string[], async (chunk) => {
          const { data: rows, error } = await supabase.from('candidates').select('*').in('id', chunk)
          if (error) throw error
          return rows || []
        })
      } catch (error) {
        if (cancelled) return
        console.error('Failed to load candidate details for status lists', error)
        setStatusListsLoading(false)
        setAssociationsError((prev) => prev ?? 'failed')
        return
      }
      if (cancelled) return
      const byId = new Map((data || []).map((c: any) => [c.id, c]))
      setOffersCandidates(offerIds.map((id) => byId.get(id)).filter(Boolean))
      setHiredCandidates(hiredIds.map((id) => byId.get(id)).filter(Boolean))
      setRejectedCandidates(rejectedIds.map((id) => byId.get(id)).filter(Boolean))
      setRecruitingProcessCandidates(recruitingIds.map((id) => byId.get(id)).filter(Boolean))
      const appReviewCands = applicationReviewIds
        .map((id) => {
          const c = byId.get(id)
          if (!c) return null
          return { ...c, ai_fit_score: fitScoreMap.get(id) ?? null }
        })
        .filter(Boolean)
        .sort((a: any, b: any) => {
          const sa = a.ai_fit_score ?? -1
          const sb = b.ai_fit_score ?? -1
          return sb - sa
        })
      setApplicationReviewCandidates(appReviewCands)
      setAllAssociatedCandidates(allIdsAll.map((id) => byId.get(id)).filter(Boolean))
      setStatusListsLoading(false)
      setSectionListsReady(true)
    }
    run()
    return () => { cancelled = true }
  }, [associations, stageMap, associationsLoaded, stageMapLoaded])

  // Job query with improved error handling for assigned recruiters
  const { data: job, isLoading: jobLoading, error, refetch } = useQuery({
    queryKey: ['job', id],
    queryFn: async () => {
      if (!id) throw new Error('No job ID provided')
      
      console.log('Fetching job details for ID:', id)
      
      // Try the main query first with left join to prevent failures
      const { data, error } = await supabase
        .from('jobs')
        .select(`
          *,
          organization:organizations(
            id,
            name
          )
        `)
        .eq('id', id)
        .single()

      if (error) {
        console.error('Error fetching job with organization:', error)
        
        // If the main query fails, try to fetch just the job data
        // This handles cases where recruiters are assigned to jobs from organizations they can't access
        console.log('Attempting fallback query for job data only')
        const { data: jobOnly, error: jobOnlyError } = await supabase
          .from('jobs')
          .select('*')
          .eq('id', id)
          .single()

        if (jobOnlyError) {
          console.error('Fallback job query also failed:', jobOnlyError)
          throw jobOnlyError
        }

        console.log('Fallback job query succeeded:', jobOnly)
        
        // If we can access the job but not the organization, return job with unknown organization
        return {
          ...jobOnly,
          hiring_team_names: [], // Add missing property
          organization: {
            id: jobOnly.organization_id,
            name: 'Organization',
            country: 'Unknown'
          }
        }
      }

      console.log('Fetched job with organization:', data)
      return {
        ...data,
        hiring_team_names: [] // Add missing property
      }
    },
    enabled: !!id && !!user,
    staleTime: 5 * 60 * 1000,
    placeholderData: (previousData: any) => previousData,
  })

  // AI suggested candidates hook - only load when suggested tab is active
  const { candidates: suggestedAICandidates, isLoading: isLoadingSuggested, refetch: refetchSuggested } = useJobSuggestedCandidates({
    jobId: id || '',
    enabled: !!id && pipelineSectionTab === 'suggested',
    jobSkills: job?.skills
  })

  // Keep old hook for backward compat (used by openSuggestedProfile and other references)
  const matchingCandidates = suggestedAICandidates as any[]
  const isLoadingMatches = isLoadingSuggested

  // Handle URL candidate parameter on mount and when URL changes
  useEffect(() => {
    const candidateIdFromUrl = getCandidateIdFromUrl()
    const openParam = searchParams.get('open')
    const stageParam = searchParams.get('stage')
    
    // Handle ?open=scorecard&stage=xxx parameter
    if (openParam === 'scorecard' && candidateIdFromUrl) {
      setAutoOpenScorecard(true)
      if (stageParam) {
        setAutoOpenScorecardStageId(stageParam)
      }
      // Clean up the 'open' and 'stage' params from URL
      const newParams = new URLSearchParams(searchParams)
      newParams.delete('open')
      newParams.delete('stage')
      setSearchParams(newParams, { replace: true })
    }
    
    // Handle ?scorecard=<id> parameter (open existing scorecard by ID)
    const scorecardParam = searchParams.get('scorecard')
    if (scorecardParam && candidateIdFromUrl) {
      setAutoOpenScorecardId(scorecardParam)
    } else if (!scorecardParam) {
      setAutoOpenScorecardId(null)
    }

    if (candidateIdFromUrl && candidateIdFromUrl !== profileCandidateId) {
      // Check if candidate exists in any of the candidate lists
      const allLists = [
        { list: applicationReviewCandidates, context: 'application' as const },
        { list: matchingCandidates, context: 'pipeline' as const },
        { list: offersCandidates, context: 'pipeline' as const },
        { list: hiredCandidates, context: 'pipeline' as const },
        { list: rejectedCandidates, context: 'pipeline' as const },
      ]
      
      for (const { list, context } of allLists) {
        const candidate = list.find(c => c.id === candidateIdFromUrl)
        if (candidate) {
          openProfileInPlace(candidateIdFromUrl, context, list)
          return
        }
      }
      
      // If not found in any list, still try to open (may load independently)
      setProfileCandidateId(candidateIdFromUrl)
      setProfileContext('application')
      setProfileCandidateList([])
      setProfileCurrentIndex(0)
      setProfileOpen(true)
    } else if (!candidateIdFromUrl && profileOpen) {
      // URL has no candidate param but sheet is open - this means user pressed back
      setProfileOpen(false)
      setAutoOpenScorecard(false) // Reset scorecard auto-open when profile closes
      setAutoOpenScorecardId(null)
    }
  }, [searchParams, applicationReviewCandidates, matchingCandidates, offersCandidates, hiredCandidates, rejectedCandidates, profileCandidateId, profileOpen])

  const handleBackToJobs = () => {
    navigate('/jobs')
  }

  const handleEditJob = () => {
    setShowEditJobModal(true)
  }

  const handleJobFormSubmit = async (jobData: any) => {
    if (!id) return
    
    try {
      await updateJob(id, jobData)
      setShowEditJobModal(false)
      // Refetch job data to show updated information
      refetch()
      // Refetch matching candidates if skills may have changed
      if (pipelineSectionTab === 'suggested') {
        console.log('🔄 Job updated, refreshing matching candidates...')
        refetchSuggested()
      }
    } catch (error: any) {
      console.error('Error updating job:', error)
      // updateJob already toasts the message; also point Job setup at the hiring team.
      if (isPublishGateError(error?.message)) {
        window.dispatchEvent(new CustomEvent('job-setup:publish-blocked', { detail: error.message }))
      }
    }
  }

  useEffect(() => {
    const h = () => { refetch() }
    window.addEventListener('job-detail:refresh', h)
    return () => window.removeEventListener('job-detail:refresh', h)
  }, [refetch])

  // J5/J8: archiving rejects anyone still in the pipeline first
  // (jobStatusActions). The page goes back to Jobs once it's done.
  const handleArchiveJob = async () => {
    if (!id) return
    await archiveJob(
      { id, title: job?.title, status: job?.status, organization_id: job?.organization_id },
      { queryClient, onDone: () => navigate('/jobs') },
    )
  }

  // J4/J7: closing stops new applications; anyone still in the pipeline is rejected first.
  const handleCloseJob = async () => {
    if (!id) return
    await closeJob({ id, title: job?.title, status: job?.status, organization_id: job?.organization_id }, { queryClient, onDone: () => refetch() })
  }

  // J6 (Pattern 2): type the title to delete. A job with booked interviews
  // can't be deleted (the database keeps that history); the dialog says so
  // and offers Archive job instead (2026-10-13).
  const handleDeleteJob = async () => {
    if (!id) return
    await deleteJob(id, { quiet: true })
    toast({ title: `${job?.title?.trim() || 'Job'} deleted` })
    navigate('/jobs')
  }

  const handleDuplicateJob = () => {
    if (!job) return
    setDuplicateInitialData({
      title: `${job.title} (copy)`,
      description: job.description || '',
      location: job.location || '',
      salary_min: job.salary_min ?? undefined,
      salary_max: job.salary_max ?? undefined,
      currency: job.currency || 'USD',
      organization_id: job.organization_id,
      skills: job.skills || [],
      internal_title: job.internal_title || undefined,
      job_level: job.job_level || undefined,
      work_mode: job.work_mode || undefined,
      employment_type: job.employment_type || undefined,
      additional_locations: job.additional_locations || [],
      show_salary_public: job.show_salary_public ?? true,
      include_equity: job.include_equity ?? false,
      include_signing_bonus: job.include_signing_bonus ?? false,
      min_years_experience: job.min_years_experience ?? undefined,
      max_years_experience: job.max_years_experience ?? undefined,
      status: 'draft',
      sourceJobTitle: job.title,
    })
    setShowDuplicateWizard(true)
  }


  const handleBulkRejectionSuccess = () => {
    setPipelineRefresh((v) => v + 1)
    setSelectedCandidateIds([])
    setSelectionMode(false)
  }

  const handleAddCandidate = async (candidateData: any) => {
    try {
      const result = await addCandidate(candidateData)
      
      // Check if this is a duplicate that needs user confirmation
      if (result && 'isDuplicate' in result && result.isDuplicate) {
        setDuplicateInfo({
          existing: result.existingCandidate,
          incoming: result.incomingData,
          merged: result.mergedData
        })
        setShowMergeDialog(true)
        return null // Keep form open while showing dialog
      }
      
      // Refresh pipeline keys after successful creation
      setPipelineRefresh((v) => v + 1)
      setShowAddCandidate(false)
      
      // Open the candidate profile sheet
      if (result?.id) {
        updateCandidateUrl(result.id)
      }
      return result
    } catch (error) {
      console.error('Error adding candidate:', error)
      throw error
    }
  }

  const handleMergeConfirm = async () => {
    if (!duplicateInfo) return
    
    try {
      await confirmMergeCandidate(
        duplicateInfo.existing.id,
        duplicateInfo.incoming,
        duplicateInfo.incoming.assignedStageId
      )
      
      // Refresh pipeline keys after merge
      setPipelineRefresh((v) => v + 1)
      setShowMergeDialog(false)
      setDuplicateInfo(null)
      setShowAddCandidate(false)
    } catch (error) {
      console.error('Error merging candidate:', error)
    }
  }

  const handleMergeCancel = () => {
    setShowMergeDialog(false)
    setDuplicateInfo(null)
  }

  const handleEditCandidate = (candidate: any) => {
    setEditingCandidate(candidate)
  }

  const handleUpdateCandidate = async (candidateData: any) => {
    if (!editingCandidate) return
    
    try {
      await updateCandidate(editingCandidate.id, candidateData)
      setEditingCandidate(null)
    } catch (error) {
      console.error('Error updating candidate:', error)
    }
  }

  const handleDeleteCandidate = async (candidateId: string) => {
    try {
      await deleteCandidate(candidateId)
    } catch (error) {
      console.error('Error deleting candidate:', error)
    }
  }

  // The share kit (job exposure, 2026-11-12): only an open job's live post is shared.
  const sharePost = useMemo<ShareKitPost | null>(() => {
    if (!job || job.status !== 'open' || !activePosting?.is_active) return null
    const facts = postingFacts((activePosting as { details?: Record<string, unknown> | null }).details ?? null, job as never)
    return {
      jobId: job.id,
      tenantId: activePosting.tenant_id,
      title: activePosting.title || job.title,
      url: buildPostingUrl({ postingSlug: activePosting.slug, organizationId: job.organization_id ?? null, companySlug }),
      facts: [facts.location, facts.workMode, facts.employmentType, facts.pay].filter((f): f is string => !!f),
    }
  }, [job, activePosting, companySlug])
  if (error) {
    return (
      <div className="min-h-screen bg-virgilio-cream">
        <div className="container mx-auto py-6 sm:py-8 lg:py-12 px-4 sm:px-6 lg:px-8">
          <Card>
            <CardContent className="py-8">
              <div className="text-center">
                <h2 className="text-2xl font-bold text-red-600 mb-4">Job Not Found</h2>
                <p className="text-muted-foreground mb-4">
                  The job you're looking for doesn't exist or you don't have permission to view it.
                </p>
                <Button onClick={handleBackToJobs}>
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Back to Jobs
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    )
  }

  if (jobLoading) {
    return (
      <div className="h-[100dvh] sm:h-[calc(100dvh-3.5rem-var(--gio-strip))] bg-virgilio-cream overflow-hidden">
        <div className="layout-container pt-1 pb-2 sm:pt-2 sm:pb-3 space-y-4">
          <HeroCardSkeleton variant="job" />
          <PipelineSectionTabsSkeleton />
          <div className="rounded-2xl border border-virgilio-border bg-white p-5 shadow-sm">
            <TableSkeleton rows={6} columns={6} />
          </div>
        </div>
      </div>
    )
  }

  if (!job) return (
    <div className="min-h-screen bg-virgilio-cream">
      <div className="layout-container py-6 sm:py-8 lg:py-12">
        <Skeleton className="h-12 w-64 mb-4" />
        <div className="grid grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      </div>
    </div>
  )



  return (
    // Gio Fit's queue for this job: the Match column, list and board show re-scores
    // in progress, and a finished one refreshes the pipeline (src/lib/fitQueueStatus.tsx).
    <FitQueueProvider jobId={id} onScored={() => setPipelineRefresh((v) => v + 1)}>
    <div className="h-[100dvh] sm:h-[calc(100dvh-3.5rem-var(--gio-strip))] flex flex-col bg-virgilio-cream overflow-hidden pb-[calc(env(safe-area-inset-bottom,0px)+72px)] sm:pb-0">
      <div className="layout-container pt-1 pb-2 sm:pt-2 sm:pb-3 flex-1 min-h-0 flex flex-col overflow-hidden">
        {/* Mobile Header */}
        {isMobile && (
          <div className="mb-3">
            <JobDetailMobileHeader
              jobTitle={job.title}
              onMenuToggle={() => {}}
              onBackToJobs={handleBackToJobs}
            />
          </div>
        )}

        <Tabs
          value={activeTab}
          onValueChange={setActiveTab}
          className="w-full flex-1 min-h-0 flex flex-col overflow-hidden"
        >
          {(() => {
            const triggerCls = "relative h-auto px-0 py-2 rounded-none bg-transparent shadow-none font-poppins font-medium text-[13px] tracking-[-0.01em] text-text-secondary hover:text-text-primary data-[state=active]:text-text-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none"
            const triggers = (
              <>
                <TabsTrigger value="overview" className={triggerCls}>Overview</TabsTrigger>
                <TabsTrigger value="pipeline" className={triggerCls}>Pipeline</TabsTrigger>
                {!isRestrictedViewer && (
                  <TabsTrigger value="candidates" className={triggerCls}>Job Dashboard</TabsTrigger>
                )}
                {!isRestrictedViewer && (
                  <TabsTrigger value="postings" className={triggerCls}>Postings</TabsTrigger>
                )}
                {!isRestrictedViewer && (
                  <TabsTrigger value="sourcing" className={triggerCls}>Sourcing</TabsTrigger>
                )}
                {!isRestrictedViewer && (
                  <TabsTrigger value="job-setup" className={triggerCls}>Setup</TabsTrigger>
                )}
              </>
            )
            return !isMobile ? (
              <div className="mb-3 bg-white border border-virgilio-border rounded-2xl shadow-sm px-6 pt-5 shrink-0">
                <JobHero
                  title={job.title}
                  jobCode={(job as any).job_code ?? null}
                  status={job.status}
                  closeReason={job.close_reason ?? null}
                  closeNote={job.close_note ?? null}
                  closedAt={job.closed_at ?? null}
                  priority={(job as any).priority}
                  department={(job as any).organization_name || (job as any).organization?.name || (job as any).department || null}
                  location={job.location}
                  createdAt={job.created_at}
                  hiringTeam={(job.hiring_team as any[]) || []}
                  jobId={id!}
                  canManageTeam={
                    permissions.canManageJobAssignments || isRecruiterOnJob
                  }
                  onManageAccess={() => {
                    setActiveTab('job-setup')
                    navigate(`/jobs/${id}/setup#hiring-team`)
                  }}
                  sharePost={sharePost}
                  onViewPosting={() => {
                    openActivePosting()
                  }}
                  onCreatePosting={() => setShowCreatePostingSheet(true)}
                  hasPosting={hasJobPosting}
                  onAddCandidate={() => setShowAddCandidate(true)}
                  onEdit={handleEditJob}
                  onDuplicate={handleDuplicateJob}
                  onCloseJob={() => void handleCloseJob()}
                  onArchive={() => void handleArchiveJob()}
                  onDelete={permissions.canDeleteJobs ? () => setConfirmDelete(true) : undefined}
                  canEdit={!isRestrictedViewer}
                />
                <TabsList indicator="underline" className="h-auto bg-transparent p-0 shadow-none border-0 rounded-none w-full justify-start gap-6 mt-4">
                  {triggers}
                </TabsList>
              </div>
            ) : (
              <TabsList indicator="underline" className="h-auto bg-transparent p-0 shadow-none border-0 border-b border-virgilio-border rounded-none w-full justify-start gap-6 mb-3 shrink-0">
                {triggers}
              </TabsList>
            )
          })()}


          {/* Job Dashboard */}
          <TabsContent
            value="overview"
            className="flex-1 min-h-0 overflow-hidden data-[state=inactive]:hidden mt-0"
          >
            <JobOverviewTab
              jobId={id!}
              job={job}
              onEdit={handleEditJob}
              onNavigate={(t) => setActiveTab(t)}
            />
          </TabsContent>

          {!isRestrictedViewer && (
            <TabsContent
              ref={briefingScrollRef}
              value="candidates"
              className="flex-1 min-h-0 overflow-auto data-[state=inactive]:hidden mt-0"
            >
              <JobBriefingTab
                jobId={id!}
                jobTitle={job.title}
                jobLocation={job.location}
                companyName={(job as any).organization_name ?? null}
              />

            </TabsContent>
          )}

          {/* Postings */}
          {!isRestrictedViewer && (
            <TabsContent
              value="postings"
              className="flex-1 min-h-0 overflow-hidden data-[state=inactive]:hidden mt-0"
            >
              <div ref={postingsScrollRef} className="h-full overflow-auto bg-[#FAFAF7] -mx-1 px-1 pb-6">
                <JobPostingsTab jobId={id!} jobTitle={job.title} organizationId={job.organization_id ?? null} companySlug={companySlug} />
              </div>
            </TabsContent>
          )}

          {/* Sourcing */}
          {!isRestrictedViewer && (
            <TabsContent
              ref={sourcingScrollRef}
              value="sourcing"
              className="flex-1 min-h-0 overflow-auto data-[state=inactive]:hidden mt-0"
            >
              <JobSourcingTab jobId={id!} jobTitle={job.title} />
            </TabsContent>
          )}

          {/* Setup */}
          {!isRestrictedViewer && (
            <TabsContent
              value="job-setup"
              className="flex-1 min-h-0 overflow-hidden data-[state=inactive]:hidden mt-0"
            >
              <JobSetupLayout
                jobId={id!}
                jobTitle={job.title}
                job={{
                  ...job,
                  hiring_team: (job.hiring_team as any[]) || []
                }}
                onEdit={handleEditJob}
                onAddTeamMember={() => setShowHiringTeamDialog(true)}
              />
            </TabsContent>
          )}

          {/* Pipeline */}
          <TabsContent
            value="pipeline"
            className="flex-1 min-h-0 overflow-hidden data-[state=inactive]:hidden mt-0"
          >
            <div className="flex h-full min-h-0 flex-col">
              {!isRestrictedViewer && (
                <div className="mb-3 shrink-0">
                  <PipelineSectionTabs
                    jobId={id}
                    value={pipelineSectionTab as PipelineSection}
                    onChange={(v) => {
                      setSelectedCandidateIds([])
                      setSelectionMode(false)
                      setPipelineSectionTab(v as any)
                    }}
                    counts={{
                      suggested: suggestedCount,
                      application: applicationCount,
                      recruiting: recruitingCount,
                      offers: offerCount,
                      hired: hiredCount,
                      rejected: rejectedCount,
                    }}
                  />
                </div>
              )}
              <div className="w-full flex flex-col flex-1 min-h-0 overflow-hidden">
                {pipelineSectionTab === 'recruiting' ? (
                  <>
                    <div className="shrink-0 mb-2">
                      <PipelineToolbar
                        filters={pipelineFilters}
                        onFiltersChange={setPipelineFilters}
                        search={pipelineSearch}
                        onSearchChange={setPipelineSearch}
                        view={pipelineView}
                        onViewChange={setPipelineView}
                        showViewToggle
                        busy={pipelineRefreshing}
                        sort={pipelineSortMenu}
                      />
                    </div>
                    <ClientViewStrip jobId={id!} />
                    <div className="relative p-0 flex-1 min-h-0">
                      {/* Phones drop the 28px sides so the board and list line up with the stage bar above. */}
                      <div className="h-full min-h-0 pt-3 pb-6 px-0 sm:px-7">
                        <PipelineOverview
                          key={id}
                          jobId={id!}
                          showHeader={false}
                          externalScroll
                          viewMode={pipelineView}
                          onViewModeChange={setPipelineView}
                          selectionMode={selectionMode}
                          onSelectionModeChange={setSelectionMode}
                          onSelectedIdsChange={setSelectedCandidateIds}
                          bulkRef={pipelineBulkRef}
                          refreshToken={pipelineRefresh}
                          onStageChanged={() => setPipelineRefresh((v) => v + 1)}
                          onCandidateClick={openPipelineProfile}
                          searchTerm={pipelineSearch}
                          filters={pipelineFilters}
                          onAddCandidateClick={() => setShowAddCandidate(true)}
                          onClearFilters={() => { setPipelineFilters([]); setPipelineSearch('') }}
                          // The share menu lives in the job hero, which phones don't show.
                          postingAction={
                            job?.status === 'draft'
                              ? undefined
                              : activePosting
                                ? {
                                    kind: 'share',
                                    onClick: () =>
                                      copyToClipboard(
                                        `${window.location.origin}${buildPostingPath({ postingSlug: activePosting.slug, organizationId: job?.organization_id ?? null, companySlug })}`,
                                        'Posting link copied',
                                      ),
                                  }
                                : { kind: 'create', onClick: () => setShowCreatePostingSheet(true) }
                          }
                          onRefreshingChange={setPipelineRefreshing}
                          sortKey={pipelineSort ?? 'recommended'}
                          lastActivity={pipelineLastActivity}
                        />
                      </div>
                      <SelectionBar
                        count={selectedCandidateIds.length}
                        onClear={() => {
                          setSelectedCandidateIds([])
                          setSelectionMode(false)
                        }}
                        actions={[
                          {
                            id: 'email',
                            label: 'Email',
                            icon: Mail,
                            slot: 'secondary',
                            onClick: () => setShowBulkEmailDialog(true),
                          },
                          ...jobBulkMenu({
                            jobId: id!,
                            jobTitle: job?.title,
                            candidateIds: selectedCandidateIds,
                            associations,
                            stageMap,
                            onEmail: () => setShowBulkEmailDialog(true),
                            onMoveToStage: (stageId) => pipelineBulkRef.current?.moveSelected(stageId),
                            onReject: () => setShowBulkRejectionDialog(true),
                            onTransferred: ({ transferred }) =>
                              setSelectedCandidateIds((ids) => ids.filter((x) => !transferred.includes(x))),
                            onChanged: () => setPipelineRefresh((v) => v + 1),
                            canFindContacts,
                          }),
                        ]}
                      />
                    </div>
                  </>
                ) : pipelineSectionTab === 'suggested' ? (
                  <div className="relative p-0 flex-1 min-h-0">
                    <ScrollArea className="h-full w-full scrollbar-black">
                      <div className="w-full p-layout-md">
                        <JobSuggestedTab
                          jobId={id!}
                          jobSkills={(job as any)?.skills || null}
                          jobLocation={job?.location || null}
                          onOpenCandidate={(c: any) => {
                            const cid = c?.candidate_id || c?.id
                            // A suggestion is not an application — it gets its own screen.
                            if (cid && c?.source !== 'apollo') navigate(`/jobs/${id}/suggested/${cid}`)
                            else openSuggestedProfile(cid)
                          }}
                          onEditRequirements={() => setActiveTab('job-setup')}
                        />
                      </div>
                    </ScrollArea>
                  </div>
                ) : (
                  <PipelineFlatSection
                    jobId={id!}
                    section={pipelineSectionTab as 'application' | 'offers' | 'hired' | 'rejected'}
                    candidates={applyPipelineNarrowing(sectionCandidateList)}
                    associations={associations}
                    stageMap={stageMap}
                    isLoading={!sectionListsReady || loadedJobId.current !== id}
                    totalCount={sectionCandidateList.length}
                    loadError={sectionListsReady || loadedJobId.current !== id ? null : associationsError}
                    onRetry={() => { setAssociationsError(null); setAssociationsRetry((n) => n + 1) }}
                    filters={pipelineFilters}
                    onFiltersChange={setPipelineFilters}
                    search={pipelineSearch}
                    onSearchChange={setPipelineSearch}
                    selectedIds={selectedCandidateIds}
                    onSelectedIdsChange={setSelectedCandidateIds}
                    sortKey={pipelineSort}
                    sortMenu={pipelineSortMenu}
                    lastActivity={pipelineLastActivity}
                    handlers={{
                      ...sectionHandlers,
                      bulkMenu: jobBulkMenu({
                        jobId: id!,
                        jobTitle: job?.title,
                        candidateIds: selectedCandidateIds,
                        associations,
                        stageMap,
                        onEmail: () => setShowBulkEmailDialog(true),
                        // Offers and hires keep their own flows; rejected candidates come back through Restore.
                        onMoveToStage: pipelineSectionTab === 'application' ? (stageId) => void moveSelectedToStage(stageId) : undefined,
                        onReject: pipelineSectionTab === 'application' ? () => setShowBulkRejectionDialog(true) : undefined,
                        // Transfer only from Application review (and the Recruiting board above), never Offers, Hired or Rejected.
                        onTransferred: pipelineSectionTab === 'application'
                          ? ({ transferred }) => setSelectedCandidateIds((ids) => ids.filter((x) => !transferred.includes(x)))
                          : undefined,
                        onChanged: () => setPipelineRefresh((v) => v + 1),
                        canFindContacts,
                      }),
                    }}
                  />
                )}

              </div>
            </div>
          </TabsContent>
        </Tabs>

        {/* Edit Job Modal */}
        <JobFormSheet
          isOpen={showEditJobModal}
          onClose={() => setShowEditJobModal(false)}
          onSubmit={handleJobFormSubmit}
          job={job ? {
            ...job,
            skill_priorities: readSkillPriorities((job as any).skill_priorities),
            hiring_team: Array.isArray(job.hiring_team) ? job.hiring_team : []
          } : null}
          isLoading={jobUpdateLoading}
          candidateCount={allAssociatedCandidates.length}
          onPreviewPosting={() => {
            openActivePosting()
          }}
          onCloseJob={() => { setShowEditJobModal(false); void handleCloseJob() }}
          onArchiveJob={async () => { setShowEditJobModal(false); await handleArchiveJob() }}
          onGoToSetup={(sub) => {
            setShowEditJobModal(false)
            setActiveTab('job-setup')
            // Subtab navigation: JobSetupLayout reads its own state; deep-link not wired here.
          }}
        />

        {/* Duplicate Job Wizard */}
        <JobWizard
          isOpen={showDuplicateWizard}
          onClose={() => { setShowDuplicateWizard(false); setDuplicateInitialData(null) }}
          initialData={duplicateInitialData || undefined}
        />

        {/* Delete job (J6) */}
        <DeleteJobDialog
          open={confirmDelete}
          onOpenChange={setConfirmDelete}
          job={job ? { id: job.id, title: job.title } : null}
          onConfirm={handleDeleteJob}
          onArchiveInstead={() => void handleArchiveJob()}
        />

        {/* Manage Hiring Team Dialog */}
        {job && (
          <HiringTeamManageDialog
            open={showHiringTeamDialog}
            onOpenChange={setShowHiringTeamDialog}
            jobId={id!}
            jobTitle={job.title}
          />
        )}

        {/* Create Job Posting Sheet (from header CTA) */}
        {job && (
          <PostingSheet
            jobId={id!}
            open={showCreatePostingSheet}
            onOpenChange={setShowCreatePostingSheet}
            onSaved={() => refetchJobPostings()}
            defaultTitle={job.title}
          />
        )}

        {/* Add Candidate Sheet */}
        <CandidateFormSheet
          isOpen={showAddCandidate}
          onClose={() => setShowAddCandidate(false)}
          jobId={id!}
          onSubmit={handleAddCandidate}
          isLoading={false}
        />

        {/* Edit Candidate Dialog */}
        <Dialog open={!!editingCandidate} onOpenChange={() => setEditingCandidate(null)}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>Edit Candidate</DialogTitle>
            </DialogHeader>
            <CandidateFormSheet
              isOpen={!!editingCandidate}
              onClose={() => setEditingCandidate(null)}
              onSubmit={handleUpdateCandidate}
              candidate={editingCandidate}
              jobId={id!}
              isLoading={candidatesLoading}
            />
          </DialogContent>
        </Dialog>

        {/* Profile Sheet - Use UniversalCandidateProfileSheet for suggested context (handles Apollo vs local) */}
        {profileContext === 'suggested' ? (
          <UniversalCandidateProfileSheet
            open={profileOpen}
            onOpenChange={(open) => {
              setProfileOpen(open)
              if (!open) {
                updateCandidateUrl(null)
                setSelectedApolloId(null)
                setSelectedApolloData(null)
              }
            }}
            candidateId={profileCandidateId}
            apolloId={selectedApolloId}
            apolloData={selectedApolloData}
            jobId={id!}
            context="sourcing"
            hasPrev={hasPrev}
            hasNext={hasNext}
            onNavigatePrev={handleNavigatePrev}
            onNavigateNext={handleNavigateNext}
            onStageChanged={() => setPipelineRefresh((v) => v + 1)}
            searchCriteria={{
              title_keywords: job?.standardized_title ? [job.standardized_title] : [],
              skills: job?.skills || job?.standardized_skills || [],
              locations: job?.standardized_location ? [job.standardized_location] : []
            }}
          />
        ) : (
          <CandidateProfileSheet
            open={profileOpen}
            onOpenChange={(open) => {
              setProfileOpen(open)
              if (!open) {
                updateCandidateUrl(null)
                setAutoOpenScorecard(false)
                setAutoOpenScorecardStageId(null)
                setAutoOpenScorecardId(null)
              }
            }}
            candidateId={profileCandidateId}
            jobId={id!}
            hasPrev={hasPrev}
            hasNext={hasNext}
            onNavigatePrev={handleNavigatePrev}
            onNavigateNext={handleNavigateNext}
            onStageChanged={() => setPipelineRefresh((v) => v + 1)}
            autoOpenScorecard={autoOpenScorecard}
            autoOpenScorecardStageId={autoOpenScorecardStageId}
            autoOpenScorecardId={autoOpenScorecardId}
            onScorecardOpened={() => {
              setAutoOpenScorecard(false)
              setAutoOpenScorecardStageId(null)
            }}
            onScorecardChange={(scorecardId) => {
              updateScorecardUrl(scorecardId)
              if (!scorecardId) setAutoOpenScorecardId(null)
            }}
          />
        )}

        <BulkRejectionDialog
          open={showBulkRejectionDialog}
          onOpenChange={setShowBulkRejectionDialog}
          candidateIds={selectedCandidateIds}
          jobId={id!}
          jobTitle={job.title}
          onSuccess={handleBulkRejectionSuccess}
        />

        <MinimizableEmailComposer
          isOpen={showBulkEmailDialog}
          onOpenChange={setShowBulkEmailDialog}
          jobId={id!}
          bulk={{ candidateIds: selectedCandidateIds, jobId: id! }}
          bulkJobTitle={job.title}
          onSuccess={() => {
            setSelectedCandidateIds([])
            setSelectionMode(false)
            setShowBulkEmailDialog(false)
          }}
        />

        {/* Duplicate candidate dialog */}
        <DuplicateFlowDialog
          isOpen={showMergeDialog}
          existingCandidate={duplicateInfo?.existing ?? null}
          incoming={duplicateInfo?.incoming ?? null}
          jobId={id}
          stageId={duplicateInfo?.incoming?.assignedStageId ?? null}
          notes={duplicateInfo?.incoming?.notes ?? null}
          onCancel={handleMergeCancel}
          onResolved={(candidateId) => {
            setPipelineRefresh((v) => v + 1)
            setShowMergeDialog(false)
            setDuplicateInfo(null)
            setShowAddCandidate(false)
            updateCandidateUrl(candidateId)
          }}
        />

        {/* Application Review Sheet */}
        <ApplicationReviewSheet
          open={showApplicationReview}
          onOpenChange={setShowApplicationReview}
          jobId={id!}
          jobTitle={job?.title || ''}
          onComplete={() => {
            setPipelineRefresh((v) => v + 1)
          }}
        />
      </div>
    </div>
    </FitQueueProvider>
  )
}

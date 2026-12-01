"use client";

import { useState, useEffect } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import Loader from "@/components/ui/Loader";
import JobCard from "@/components/dashboard/JobCard";
import ApplyModal from "@/components/dashboard/ApplyModal";
import { SetupProgress } from "@/types/setupProgress";
import { useProfilePreview } from "@/hooks/useProfilePreview";
import { APPLY_PARAM, isApplyJob } from "@/lib/applyLink";

interface Job {
  id: string
  zohoId: string
  recruitmentTitle: string | null
  service: string | null
  jobDescription: string | null
  city: string | null
  state: string | null
  postedAt: string | null
  createdAt: string
}

interface NewsSliderProps {
  jobs: Job[];
  isLoading?: boolean;
  appliedJobIds?: string[];
  setupProgress?: SetupProgress;
}

const CARDS_PER_PAGE = 6; // 3 columns × 2 rows

/** The job's heading: its recruitment title, else "<service> - <city, state>". */
const jobTitle = (job: Job) =>
  job.recruitmentTitle ||
  [job.service, [job.city, job.state].filter(Boolean).join(', ')].filter(Boolean).join(' - ') ||
  'Support Work';

/**
 * Build the service filter options from the jobs actually present.
 *
 * This replaced a hardcoded list:
 *
 *   ['Support Work', 'Cleaning', 'Gardening', 'Physiotherapy',
 *    'Occupational Therapy', 'Exercise Physiology', 'Psychology',
 *    'Behavioural Support', 'Social Work', 'Speech Pathology',
 *    'Personal Training', 'Nursing (RN/EN)', 'Home Modifications']
 *
 * which had drifted from the data it filtered. Measured against the live table:
 * ELEVEN of those thirteen options matched NOTHING. A worker could select
 * "Physiotherapy" and get an empty list with no explanation — indistinguishable
 * from a broken page. Meanwhile "House or yard maintenance", six live jobs, had
 * no option at all and was unreachable except through "All Services".
 *
 * The cause is two vocabularies: the dropdown used short labels, while
 * `service` holds whatever the Zoho sync writes — NDIS support categories like
 * "Assistance with daily personal activities", and the literal "Support Work".
 * Nothing kept them in step, and nothing would have.
 *
 * Deriving from the data means an option can never match nothing, and the list
 * follows Zoho's vocabulary automatically instead of needing to be chased.
 */
function serviceOptions(jobs: Job[]): string[] {
  const seen = new Set<string>()
  for (const job of jobs) {
    const service = job.service?.trim()
    if (service) seen.add(service)
  }
  return [...seen].sort((a, b) => a.localeCompare(b))
}

export default function NewsSlider({ jobs, isLoading = false, appliedJobIds = [], setupProgress }: NewsSliderProps) {
  // Live client-side override: useProfilePreview is reactive (staleTime:0 + window focus + event).
  // Falls back to the server-rendered prop while the query is loading (no flicker).
  const { data: previewData } = useProfilePreview();
  const liveSetupProgress = previewData?.setupProgress ?? setupProgress;
  // Apply is no longer gated on profile completion (product decision, 2026-09-23).
  //
  // This previously read:
  //   const canApply = liveSetupProgress
  //     ? getCompletionPercentage(liveSetupProgress) >= 80
  //     : true
  //
  // and each card then OR'd it with EXEMPT_SERVICES, so cleaning and yard
  // maintenance were applyable before the profile was complete while care roles
  // were not. Both halves are gone: every worker can apply to every job.
  //
  // The matching gate inside ApplyModal was removed at the same time. Removing
  // only this one would have left the card clickable and the modal's submit
  // button dead — worse than the gate it replaced, because the tooltip
  // explaining why would have gone with it.
  //
  // liveSetupProgress is still read below for ProfileCompletionReminder, which
  // is a prompt rather than a gate and is deliberately kept.
  const router = useRouter();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isMobile, setIsMobile] = useState(false);
  const [animClass, setAnimClass] = useState('');
  const [selectedService, setSelectedService] = useState('');
  const [searchArea, setSearchArea] = useState('');
  const [resolvedState, setResolvedState] = useState<string | null>(null);
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [applyJob, setApplyJob] = useState<{ title: string; jobId: string; jobZohoId: string; jobService?: string | null; initialStep?: 'prompt' | 'profile' } | null>(null);
  // Optimistic set — merges server-fetched applied IDs with any applied this session
  const [localAppliedIds, setLocalAppliedIds] = useState<Set<string>>(() => new Set(appliedJobIds));

  // Restore modal from URL on mount / when jobs load (e.g. after returning from profile-building)
  // Also depends on searchParams so it fires if params populate after the initial jobs render
  // A shared link may name the job by its id or its Zoho id (lib/applyLink).
  const applyId = searchParams.get(APPLY_PARAM);
  useEffect(() => {
    if (!applyId || jobs.length === 0) return;
    const job = jobs.find((j) => isApplyJob(j, applyId));
    if (!job) return;
    setApplyJob((prev) => prev ?? { title: jobTitle(job), jobId: job.id, jobZohoId: job.zohoId, jobService: job.service, initialStep: 'profile' });
  }, [jobs, applyId]);
  // The link names no listed job (a typo, or the job closed): say so instead of opening nothing.
  const applyJobMissing = !!applyId && !jobs.some((j) => isApplyJob(j, applyId));

  // The open job lives in the address (?apply=) too, so a reload or a trip to the profile comes back to it.
  const setApplyParam = (id: string | null) => {
    const params = new URLSearchParams(searchParams.toString());
    if (id) params.set(APPLY_PARAM, id);
    else params.delete(APPLY_PARAM);
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname);
  };
  const openJob = (job: Job) => {
    setApplyParam(job.id);
    setApplyJob({ title: jobTitle(job), jobId: job.id, jobZohoId: job.zohoId, jobService: job.service });
  };
  const closeJob = () => {
    setApplyParam(null);
    setApplyJob(null);
  };

  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth <= 768;
      setIsMobile(mobile);
      if (mobile) setCurrentIndex(0);
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Debounced geocode lookup — resolves suburb/city to Australian state
  useEffect(() => {
    setResolvedState(null);
    if (!searchArea.trim()) return;

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(searchArea)}`);
        const { state } = await res.json();
        setResolvedState(state ?? null);
      } catch {
        // silently fail — direct substring match still works
      }
    }, 500);

    return () => clearTimeout(timer);
  }, [searchArea]);

  if (isLoading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '400px' }}>
        <Loader size="lg" />
      </div>
    );
  }

  if (jobs.length === 0) {
    return (
      <div className="text-center py-8">
        <p className="text-gray-500">No job listings available at the moment.</p>
      </div>
    );
  }

  // Options come from the jobs in hand, so every one of them matches something.
  const availableServices = serviceOptions(jobs);

  // Filter jobs by selected service and/or area search, then sort
  const filteredJobs = jobs
    .filter((job) => {
      // Exact match, not substring.
      //
      // The old list held keywords ("Cleaning") that had to match inside longer
      // stored values ("House cleaning and other household activities"), so
      // `includes` was necessary. Options are now whole stored values, and
      // `includes` on those would over-match: any service whose name contains
      // another's would silently pull in the wrong jobs.
      const matchesService = selectedService ? job.service === selectedService : true;

      const matchesArea = searchArea
        ? job.city?.toLowerCase().includes(searchArea.toLowerCase()) ||
          job.state?.toLowerCase().includes(searchArea.toLowerCase()) ||
          (resolvedState != null &&
            job.state?.toLowerCase().includes(resolvedState.toLowerCase()))
        : true;

      return matchesService && matchesArea;
    })
    .sort((a, b) => {
      const dateA = new Date(a.postedAt ?? a.createdAt).getTime();
      const dateB = new Date(b.postedAt ?? b.createdAt).getTime();
      return sortOrder === 'newest' ? dateB - dateA : dateA - dateB;
    });

  const showNavigation = filteredJobs.length > CARDS_PER_PAGE && !isMobile;
  const visibleJobs = isMobile
    ? filteredJobs
    : filteredJobs.slice(currentIndex, currentIndex + CARDS_PER_PAGE);

  const handlePrevious = () => {
    setAnimClass('animate-prev');
    setCurrentIndex((prev) => {
      const next = prev - CARDS_PER_PAGE;
      return next < 0 ? Math.max(0, filteredJobs.length - CARDS_PER_PAGE) : next;
    });
  };

  const handleNext = () => {
    setAnimClass('animate-next');
    setCurrentIndex((prev) => {
      const next = prev + CARDS_PER_PAGE;
      return next >= filteredJobs.length ? 0 : next;
    });
  };

  const handleServiceChange = (value: string) => {
    setSelectedService(value);
    setCurrentIndex(0);
  };

  const handleAreaSearch = (value: string) => {
    setSearchArea(value);
    setCurrentIndex(0);
  };

  return (
    <>
    <div className="news-slider-wrapper">
      <div className="section-header-main">
        <div className="flex items-center gap-3 flex-wrap">
          <h3 className="section-title-main">{filteredJobs.length} Available Job{filteredJobs.length !== 1 ? 's' : ''}</h3>

          {/* Service filter dropdown */}
          <select
            value={selectedService}
            onChange={(e) => handleServiceChange(e.target.value)}
            className="text-sm border border-gray-200 rounded-lg px-3 py-1.5 text-gray-600 bg-white focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent cursor-pointer"
          >
            <option value="">All Services</option>
            {availableServices.map((service) => (
              <option key={service} value={service}>
                {service}
              </option>
            ))}
          </select>

          {/* Area search input */}
          <div className="relative">
            <span className="absolute inset-y-0 left-2.5 flex items-center pointer-events-none text-gray-400">
              <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/>
              </svg>
            </span>
            <input
              type="text"
              value={searchArea}
              onChange={(e) => handleAreaSearch(e.target.value)}
              placeholder="Search by area..."
              className="text-sm border border-gray-200 rounded-lg pl-7 pr-3 py-1.5 text-gray-600 bg-white focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent w-40"
            />
          </div>

          {/* Sort order dropdown */}
          <select
            value={sortOrder}
            onChange={(e) => {
              setSortOrder(e.target.value as 'newest' | 'oldest');
              setCurrentIndex(0);
            }}
            className="text-sm border border-gray-200 rounded-lg px-3 py-1.5 text-gray-600 bg-white focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent cursor-pointer"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
          </select>
        </div>

        {showNavigation && (
          <div className="section-nav-btns">
            <button
              className="nav-arrow-btn"
              onClick={handlePrevious}
              aria-label="Previous jobs"
            >
              ←
            </button>
            <button
              className="nav-arrow-btn"
              onClick={handleNext}
              aria-label="Next jobs"
            >
              →
            </button>
          </div>
        )}
      </div>

      {applyJobMissing && (
        <div className="flex items-start justify-between gap-3 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 mb-4">
          <p className="text-sm text-amber-800">
            The job in your link is no longer available. Have a look at the other jobs below.
          </p>
          <button
            onClick={() => setApplyParam(null)}
            className="text-xs underline font-semibold text-amber-800 cursor-pointer flex-shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Empty state for filter */}
      {filteredJobs.length === 0 ? (
        <div className="text-center py-8">
          <p className="text-gray-500">
            No jobs found
            {selectedService && <> for <span className="font-medium text-gray-700">{selectedService}</span></>}
            {searchArea && <> in <span className="font-medium text-gray-700">{searchArea}</span></>}.
          </p>
        </div>
      ) : isMobile ? (
        /* ── Mobile: horizontal scroll-snap, one card at a time ── */
        <div
          style={{
            display: 'flex',
            overflowX: 'auto',
            scrollSnapType: 'x mandatory',
            WebkitOverflowScrolling: 'touch',
            gap: '1rem',
            paddingBottom: '0.5rem',
            scrollbarWidth: 'none',
          }}
          // hide scrollbar on webkit
          className="hide-scrollbar"
        >
          {filteredJobs.map((job) => (
            <div key={job.id} style={{ flexShrink: 0, width: '100%', scrollSnapAlign: 'start' }}>
              <JobCard job={job} applied={localAppliedIds.has(job.id)} onApply={() => openJob(job)} />
            </div>
          ))}
        </div>
      ) : (
        /* ── Desktop: paginated grid ── */
        <div
          className={['course-cards-grid', animClass].join(' ')}
          onAnimationEnd={() => setAnimClass('')}
        >
          {visibleJobs.map((job) => (
            <JobCard key={job.id} job={job} applied={localAppliedIds.has(job.id)} onApply={() => openJob(job)} />
          ))}
        </div>
      )}
    </div>

    {/* Apply modal — renders the worker's profile as a resume popup */}
    {applyJob && (
      <ApplyModal
        jobTitle={applyJob.title}
        jobId={applyJob.jobId}
        jobZohoId={applyJob.jobZohoId}
        jobService={applyJob.jobService}
        initialStep={applyJob.initialStep}
        onClose={closeJob}
        onApplied={() => {
          // Apply is complete — safe to clear the persisted context now.
          sessionStorage.removeItem('remonta_apply_context');
          setLocalAppliedIds((prev) => new Set([...prev, applyJob.jobId]));
          closeJob();
        }}
      />
    )}
    </>
  );
}

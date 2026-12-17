'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/layout/AppShell';
import { Dialog } from '@/components/ui/Dialog';
import { useRole, Role } from '@/components/layout/RoleContext';
import { useToast } from '@/components/ui/Toast';
import { getFsmBadgeClass } from '@/lib/fsm-badges';
import { RagContractNegotiatorModal } from '@/components/contracts/RagContractNegotiatorModal';
import {
  Layers,
  Loader2,
  FolderOpen,
  ExternalLink,
  Star,
  Plus,
  Send,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  ArrowRight,
  RefreshCw,
  Search,
  X,
  LayoutGrid,
  List,
  ChevronDown,
} from 'lucide-react';

interface Project {
  id: string;
  title: string;
  description: string;
  budget: number;
  status: string;
  skillTags?: string;
  client: { id?: string; name: string; email?: string };
  _count: { proposals: number };
}

interface ProposalItem {
  id: string;
  projectId: string;
  bidAmount: number;
  coverLetter: string;
  aiMatchScore: number;
  status: string;
  createdAt: string;
  freelancer: { id: string; name: string; email?: string };
  ragInsights?: {
    semanticSimilarity: number;
    matchedSignals: string[];
    evidenceSummary: string;
  };
}

function parseTags(raw?: string): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return raw.split(',').map((s) => s.trim()).filter(Boolean);
  }
}

function formatInr(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function normalizeMatchPercent(rawScore: number): number {
  const scaled = rawScore > 1 ? rawScore : rawScore * 100;
  return Math.max(0, Math.min(100, Math.round(scaled)));
}

interface ProjectCardProps {
  project: Project;
  role: Role;
  isSelected?: boolean;
  onSelectProject: (project: Project, openModal?: boolean) => void;
  onOpenProposal: (project: Project) => void;
}

function ProjectCard({ project, role, isSelected = false, onSelectProject, onOpenProposal }: ProjectCardProps) {
  const tags = parseTags(project.skillTags);
  const visibleTags = tags.slice(0, 4);
  const extraTagCount = Math.max(0, tags.length - 4);
  const isFeatured = project.budget >= 2000;

  return (
    <li
      onClick={() => onSelectProject(project, false)}
      className={`card p-0 overflow-hidden group flex flex-col h-full cursor-pointer ${
        isSelected ? 'border-brand-base ring-1 ring-brand-base/30 bg-brand-tint/10' : ''
      }`}
    >
      <div className="p-5 sm:p-6 flex flex-col h-full justify-between gap-4 hover:bg-surface-elevated/35 transition-colors">
        <div className="space-y-3 min-w-0">
          {/* Card Header Row: Title + Budget cleanly aligned */}
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className={getFsmBadgeClass(project.status === 'OPEN' ? 'FUNDED' : project.status)}>
                  {project.status}
                </span>
                {isFeatured && (
                  <span className="badge badge-brand text-[10px]! inline-flex items-center gap-1">
                    <Star className="w-2.5 h-2.5 fill-current" aria-hidden="true" /> Featured
                  </span>
                )}
              </div>
              <h3
                className="font-display text-lg font-bold text-paper group-hover:text-brand-dark dark:group-hover:text-brand-light transition-colors leading-snug line-clamp-2"
                title={project.title}
              >
                {project.title}
              </h3>
            </div>

            <div className="text-right shrink-0 pt-0.5">
              <span className="eyebrow block mb-1">Budget</span>
              <div className="font-display text-xl font-bold text-paper tabular-nums whitespace-nowrap">
                {formatInr(project.budget)}
              </div>
            </div>
          </div>

          <p className="text-sm text-paper-muted leading-relaxed line-clamp-2">
            {project.description}
          </p>

          {visibleTags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              {visibleTags.map((tag) => (
                <span
                  key={tag}
                  className="px-2.5 py-0.5 rounded-full bg-surface-elevated border border-line text-paper-muted text-[11px] font-mono2 font-medium"
                >
                  #{tag}
                </span>
              ))}
              {extraTagCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-surface-elevated border border-line text-paper-faint text-[11px] font-mono2">
                  +{extraTagCount}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Equalized Footer Row */}
        <div className="mt-auto pt-4 border-t border-line flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4 text-xs text-paper-muted font-medium min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="font-mono2 text-[10px] text-paper-faint uppercase tracking-wider shrink-0">
                Client
              </span>
              <span className="text-paper font-semibold truncate">{project.client?.name}</span>
            </div>
            <span className="w-1 h-1 rounded-full bg-line-strong shrink-0" aria-hidden="true" />
            <div className="flex items-center gap-1.5 tabular-nums shrink-0">
              <span className="font-mono2 text-[10px] text-paper-faint uppercase tracking-wider">
                Bids
              </span>
              <span className="font-mono2 font-bold text-paper">{project._count?.proposals || 0}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => onSelectProject(project, typeof window !== 'undefined' && window.innerWidth < 1280)}
              className="btn btn-sm btn-secondary"
            >
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" /> Inspect
            </button>
            {role === 'FREELANCER' && project.status === 'OPEN' && (
              <button
                type="button"
                onClick={() => onOpenProposal(project)}
                className="btn btn-sm btn-primary"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" /> Bid
              </button>
            )}
          </div>
        </div>
      </div>
    </li>
  );
}

export default function ProjectsPage() {
  const router = useRouter();
  const { role, currentPersona } = useRole();
  const toast = useToast();

  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'OPEN' | 'IN_PROGRESS' | 'COMPLETED'>('ALL');
  const [sortBy, setSortBy] = useState<'FEATURED' | 'BUDGET_DESC' | 'PROPOSALS_DESC'>('FEATURED');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  // Modals state
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [isPostModalOpen, setIsPostModalOpen] = useState(false);
  const [isProposalModalOpen, setIsProposalModalOpen] = useState(false);
  const [selectedProposalForRag, setSelectedProposalForRag] = useState<ProposalItem | null>(null);
  const [isRagModalOpen, setIsRagModalOpen] = useState(false);

  // Form states
  const [postTitle, setPostTitle] = useState('');
  const [postDescription, setPostDescription] = useState('');
  const [postBudget, setPostBudget] = useState('');
  const [postTags, setPostTags] = useState('');
  const [bidAmount, setBidAmount] = useState('');
  const [coverLetter, setCoverLetter] = useState('');

  // Proposals for selected project
  const [projectProposals, setProjectProposals] = useState<ProposalItem[]>([]);
  const [loadingProposals, setLoadingProposals] = useState(false);
  const [proposalsNote, setProposalsNote] = useState<string | null>(null);
  const [acceptingProposalId, setAcceptingProposalId] = useState<string | null>(null);

  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const projectsAbortRef = useRef<AbortController | null>(null);
  const proposalsAbortRef = useRef<AbortController | null>(null);

  const fetchProjects = useCallback(async () => {
    if (!currentPersona?.id) return;
    projectsAbortRef.current?.abort();
    const controller = new AbortController();
    projectsAbortRef.current = controller;

    setLoading(true);
    setFetchError(null);
    try {
      const res = await fetch('/api/projects', {
        headers: { 'x-user-id': currentPersona.id },
        signal: controller.signal,
      });
      const data = await res.json();
      if (controller.signal.aborted) return;

      if (!res.ok || !data.success) {
        setFetchError(data?.error?.message || `Failed to load marketplace projects (HTTP ${res.status}).`);
        return;
      }
      const list: Project[] = data.data || [];
      setProjects(list);
      if (list.length > 0) {
        setSelectedProject((prev) => {
          if (prev && list.some((p) => p.id === prev.id)) return prev;
          return list[0];
        });
      }
    } catch (error: unknown) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      setFetchError(error instanceof Error ? error.message : 'Unable to fetch project listings.');
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, [currentPersona?.id]);

  useEffect(() => {
    fetchProjects();
    return () => {
      projectsAbortRef.current?.abort();
      proposalsAbortRef.current?.abort();
    };
  }, [fetchProjects]);

  useEffect(() => {
    setIsDetailsOpen(false);
    setIsPostModalOpen(false);
    setIsProposalModalOpen(false);
    setIsRagModalOpen(false);
    setSelectedProposalForRag(null);
    setProjectProposals([]);
  }, [role, currentPersona?.id]);

  const loadProposalsForProject = useCallback(
    (projectId: string) => {
      proposalsAbortRef.current?.abort();
      setProjectProposals([]);
      setProposalsNote(null);

      if (role !== 'CLIENT' && role !== 'ADMIN') return;
      if (!currentPersona?.id) return;

      const controller = new AbortController();
      proposalsAbortRef.current = controller;
      setLoadingProposals(true);

      fetch(`/api/proposals?projectId=${projectId}`, {
        headers: { 'x-user-id': currentPersona.id },
        signal: controller.signal,
      })
        .then(async (res) => {
          const data = await res.json();
          if (controller.signal.aborted) return;
          if (!res.ok || !data.success) {
            if (res.status === 403) {
              setProposalsNote('Proposal bids are restricted to the project owner and administrators.');
            } else {
              setFormError(data?.error?.message || 'Unable to load proposal bids.');
            }
            return;
          }
          setProjectProposals(data.data || []);
        })
        .catch((err: unknown) => {
          if (err instanceof DOMException && err.name === 'AbortError') return;
          setFormError('Network error loading submitted bids.');
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setLoadingProposals(false);
          }
        });
    },
    [role, currentPersona?.id]
  );

  useEffect(() => {
    if (selectedProject?.id) {
      loadProposalsForProject(selectedProject.id);
    }
  }, [selectedProject?.id, loadProposalsForProject]);

  const handleSelectProject = (project: Project, openModal = false) => {
    setSelectedProject(project);
    setFormError(null);
    setFormSuccess(null);
    if (openModal) {
      setIsDetailsOpen(true);
    }
  };

  const handleAcceptProposal = async (proposal: ProposalItem) => {
    if (!selectedProject || acceptingProposalId) return;
    setAcceptingProposalId(proposal.id);
    setFormError(null);
    setFormSuccess(null);
    try {
      const halfAmount = Math.round((proposal.bidAmount / 2) * 100) / 100;
      const remainder = Math.round((proposal.bidAmount - halfAmount) * 100) / 100;
      const now = new Date();
      const due1 = new Date(now.getTime() + 7 * 24 * 3600 * 1000).toISOString();
      const due2 = new Date(now.getTime() + 14 * 24 * 3600 * 1000).toISOString();

      const res = await fetch('/api/contracts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentPersona.id,
        },
        body: JSON.stringify({
          proposalId: proposal.id,
          milestones: [
            {
              title: 'Milestone 01: Core Architecture & Checksum Pipeline',
              description: 'Implement initial system foundation, data models, and deliverable checksums.',
              amount: halfAmount,
              dueDate: due1,
            },
            {
              title: 'Milestone 02: End-to-End Verification & Final Acceptance',
              description: 'Complete final deliverables, test suites, and cryptographic evidence verification.',
              amount: remainder,
              dueDate: due2,
            },
          ],
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setFormSuccess('Proposal accepted! Contract created in Awaiting Deposit state.');
        toast.success('Contract Formed', 'Proceed to Dashboard to deposit escrow.');
        void fetchProjects();
        setTimeout(() => {
          setIsDetailsOpen(false);
          setFormSuccess(null);
          router.push('/dashboard');
        }, 1200);
      } else {
        setFormError(data.error?.message || 'Failed to form contract.');
      }
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Network error occurred.');
    } finally {
      setAcceptingProposalId(null);
    }
  };

  const handleOpenProposal = (project: Project) => {
    setSelectedProject(project);
    setBidAmount(project.budget.toString());
    setCoverLetter('');
    setFormError(null);
    setFormSuccess(null);
    setIsDetailsOpen(false);
    setIsProposalModalOpen(true);
  };

  const handlePostProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formSubmitting) return;
    setFormError(null);
    setFormSuccess(null);

    const budgetNum = parseFloat(postBudget);
    if (!postTitle || postTitle.length < 5) {
      setFormError('Project title must be at least 5 characters.');
      return;
    }
    if (!postDescription || postDescription.length < 20) {
      setFormError('Project description must be at least 20 characters.');
      return;
    }
    if (isNaN(budgetNum) || budgetNum <= 0) {
      setFormError('Please enter a valid positive budget amount.');
      return;
    }

    const tagsArray = postTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    if (tagsArray.length === 0) {
      setFormError('Provide at least one skill tag (e.g. React, Next.js).');
      return;
    }

    setFormSubmitting(true);
    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentPersona.id,
        },
        body: JSON.stringify({
          title: postTitle,
          description: postDescription,
          budget: budgetNum,
          skillTags: tagsArray,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setFormSuccess('Project posted successfully!');
        toast.success('Project Published', postTitle);
        setPostTitle('');
        setPostDescription('');
        setPostBudget('');
        setPostTags('');
        void fetchProjects();
        setTimeout(() => {
          setIsPostModalOpen(false);
          setFormSuccess(null);
        }, 1000);
      } else {
        setFormError(data.error?.message || 'Failed to post project.');
      }
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Network error occurred.');
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleSubmitProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProject || formSubmitting) return;

    setFormError(null);
    setFormSuccess(null);

    const bidNum = parseFloat(bidAmount);
    if (isNaN(bidNum) || bidNum <= 0) {
      setFormError('Please provide a valid positive bid amount.');
      return;
    }
    if (!coverLetter || coverLetter.length < 20) {
      setFormError('Cover letter must be at least 20 characters.');
      return;
    }

    setFormSubmitting(true);
    try {
      const res = await fetch('/api/proposals', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentPersona.id,
        },
        body: JSON.stringify({
          projectId: selectedProject.id,
          bidAmount: bidNum,
          coverLetter,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setFormSuccess('Proposal submitted! AI semantic match score calculated.');
        toast.success('Proposal Submitted', `Bid: ${formatInr(bidNum)}`);
        void fetchProjects();
        setTimeout(() => {
          setIsProposalModalOpen(false);
          setFormSuccess(null);
        }, 1000);
      } else {
        setFormError(data.error?.message || 'Failed to submit proposal.');
      }
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Network error occurred.');
    } finally {
      setFormSubmitting(false);
    }
  };

  const statusCounts = {
    ALL: projects.length,
    OPEN: projects.filter((p) => p.status === 'OPEN').length,
    IN_PROGRESS: projects.filter((p) => p.status === 'IN_PROGRESS').length,
    COMPLETED: projects.filter((p) => p.status === 'COMPLETED').length,
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredProjects = projects
    .filter((p) => {
      if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
      if (!normalizedQuery) return true;
      const haystack = `${p.title} ${p.description} ${p.client?.name ?? ''} ${p.skillTags ?? ''}`.toLowerCase();
      return haystack.includes(normalizedQuery);
    })
    .sort((a, b) => {
      if (sortBy === 'BUDGET_DESC') return b.budget - a.budget;
      if (sortBy === 'PROPOSALS_DESC') return (b._count?.proposals || 0) - (a._count?.proposals || 0);
      const aFeatured = a.budget >= 2000 ? 1 : 0;
      const bFeatured = b.budget >= 2000 ? 1 : 0;
      if (bFeatured !== aFeatured) return bFeatured - aFeatured;
      return b.budget - a.budget;
    });

  const activeInspectedProject =
    selectedProject && filteredProjects.some((p) => p.id === selectedProject.id)
      ? selectedProject
      : filteredProjects[0] ?? selectedProject;

  const renderProjectInspector = (project: Project) => (
    <div className="space-y-4 text-sm">
      <div className="bento-strip bg-surface-elevated/60 grid grid-cols-2 divide-x divide-y divide-line">
        <div className="p-3.5">
          <span className="text-[10px] font-mono2 uppercase tracking-wider text-paper-faint block mb-0.5">
            Budget
          </span>
          <span className="font-display text-lg font-bold text-brand-dark dark:text-brand-light tabular-nums">
            {formatInr(project.budget)}
          </span>
        </div>
        <div className="p-3.5">
          <span className="text-[10px] font-mono2 uppercase tracking-wider text-paper-faint block mb-0.5">
            Status
          </span>
          <span className={getFsmBadgeClass(project.status === 'OPEN' ? 'FUNDED' : project.status)}>
            {project.status}
          </span>
        </div>
        <div className="p-3.5">
          <span className="text-[10px] font-mono2 uppercase tracking-wider text-paper-faint block mb-0.5">
            Client
          </span>
          <span className="text-xs font-semibold text-paper truncate block">{project.client?.name}</span>
        </div>
        <div className="p-3.5">
          <span className="text-[10px] font-mono2 uppercase tracking-wider text-paper-faint block mb-0.5">
            Submitted Bids
          </span>
          <span className="font-mono2 text-xs text-paper font-bold tabular-nums">
            {project._count?.proposals || 0}
          </span>
        </div>
      </div>

      <div>
        <h4 className="eyebrow mb-1.5">Specification</h4>
        <p className="text-xs sm:text-sm text-paper-muted leading-relaxed whitespace-pre-wrap">
          {project.description}
        </p>
      </div>

      {parseTags(project.skillTags).length > 0 && (
        <div>
          <h4 className="eyebrow mb-1.5">Required Stack</h4>
          <div className="flex flex-wrap gap-1.5">
            {parseTags(project.skillTags).map((tag) => (
              <span
                key={tag}
                className="px-2 py-0.5 rounded bg-surface-elevated border border-line text-brand-dark dark:text-brand-light font-mono2 text-[11px] font-medium"
              >
                #{tag}
              </span>
            ))}
          </div>
        </div>
      )}

      {role === 'FREELANCER' && project.status === 'OPEN' && (
        <button
          type="button"
          onClick={() => handleOpenProposal(project)}
          className="btn btn-md btn-primary w-full"
        >
          <Send className="w-4 h-4" aria-hidden="true" />
          <span>Submit Proposal to Bid</span>
        </button>
      )}

      {project.status === 'IN_PROGRESS' && (
        <div className="p-3.5 rounded-xl bg-brand-tint/50 border border-brand-base/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-brand-dark dark:text-brand-light flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-brand-base" aria-hidden="true" />
              Active Escrow Contract
            </p>
            <p className="text-[11px] text-paper-muted mt-0.5">
              Inspect milestones and SHA-256 proofs.
            </p>
          </div>
          <button
            type="button"
            onClick={() => router.push('/dashboard')}
            className="btn btn-sm btn-primary shrink-0"
          >
            <span>Open Pipeline</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {(role === 'CLIENT' || role === 'ADMIN') && (
        <div className="pt-3 border-t border-line space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="eyebrow flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-brand-base" aria-hidden="true" />
              AI Ranked Bids ({projectProposals.length})
            </h4>
            {loadingProposals && (
              <div className="flex items-center gap-1.5 text-[11px] text-brand-dark dark:text-brand-light font-mono2">
                <Loader2 className="w-3 h-3 animate-spin text-brand-base" aria-hidden="true" />
                <span>Ranking...</span>
              </div>
            )}
          </div>

          {formError && (
            <div role="alert" className="p-2.5 rounded-lg bg-danger-tint border border-danger/35 text-danger dark:text-danger-light text-xs font-medium">
              {formError}
            </div>
          )}
          {formSuccess && (
            <div role="status" className="p-2.5 rounded-lg bg-success-tint border border-success/35 text-success dark:text-success-light text-xs font-medium">
              {formSuccess}
            </div>
          )}

          {proposalsNote ? (
            <div className="p-3.5 rounded-xl bg-surface-elevated border border-line text-center text-xs text-paper-muted">
              {proposalsNote}
            </div>
          ) : projectProposals.length === 0 && !loadingProposals ? (
            <div className="p-4 rounded-xl bg-surface-elevated border border-line text-center text-xs text-paper-muted">
              No proposals submitted yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {projectProposals.map((prop) => {
                const matchPct = normalizeMatchPercent(prop.aiMatchScore);
                const matchTone =
                  matchPct >= 80
                    ? { bar: 'bg-emerald-600 dark:bg-emerald-500', pill: 'badge badge-fsm-released' }
                    : matchPct >= 50
                    ? { bar: 'bg-brand-base', pill: 'badge badge-fsm-timeout' }
                    : { bar: 'bg-slate-400', pill: 'badge badge-default' };

                return (
                  <div
                    key={prop.id}
                    className="p-3.5 rounded-xl bg-surface-elevated/70 border border-line space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-paper text-xs">{prop.freelancer?.name}</span>
                          <span className={prop.status === 'ACCEPTED' ? 'badge badge-success text-[9px]!' : 'badge badge-default text-[9px]!'}>
                            {prop.status}
                          </span>
                        </div>
                        <p className="text-[11px] text-paper-muted font-mono2 tabular-nums mt-0.5">
                          Bid: <strong className="text-paper font-bold">{formatInr(prop.bidAmount)}</strong>
                        </p>
                      </div>
                      <span className={`${matchTone.pill} text-[9px]! py-0! px-1.5! shrink-0`}>
                        {matchPct}% Fit
                      </span>
                    </div>

                    <div
                      role="progressbar"
                      aria-valuenow={matchPct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`AI Match Score: ${matchPct}%`}
                      className="w-full h-1.5 rounded-full bg-surface border border-line overflow-hidden"
                    >
                      <div
                        className={`h-full rounded-full transition-[width] duration-300 ${matchTone.bar}`}
                        style={{ width: `${matchPct}%` }}
                      />
                    </div>

                    <p className="text-[11px] text-paper-muted italic bg-surface p-2.5 rounded-lg border border-line line-clamp-2">
                      &ldquo;{prop.coverLetter}&rdquo;
                    </p>

                    {prop.ragInsights?.evidenceSummary && (
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-paper-muted bg-surface/60 px-2.5 py-1.5 rounded-lg border border-line">
                        <Sparkles className="w-3 h-3 text-brand-base shrink-0" aria-hidden="true" />
                        <span className="flex-1 min-w-[160px]">{prop.ragInsights.evidenceSummary}</span>
                      </div>
                    )}

                    {prop.status === 'PENDING' && (
                      <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
                        <button
                          type="button"
                          disabled={Boolean(acceptingProposalId)}
                          onClick={() => handleAcceptProposal(prop)}
                          className="btn btn-sm btn-secondary text-[11px]!"
                        >
                          {acceptingProposalId === prop.id ? 'Forming...' : 'Quick 50/50'}
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(acceptingProposalId)}
                          onClick={() => {
                            setSelectedProposalForRag(prop);
                            setIsRagModalOpen(true);
                          }}
                          className="btn btn-sm btn-primary text-[11px]!"
                        >
                          <Sparkles className="w-3 h-3" aria-hidden="true" />
                          <span>Launch AI Negotiator</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );

  return (
    <AppShell>
      <div className="space-y-6 pb-12">
        {/* Header */}
        <div className="border-b border-line pb-4 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="eyebrow mb-2">Marketplace</p>
            <h1 className="font-display text-2xl font-bold text-paper tracking-tight flex items-center gap-2">
              <Layers className="w-5 h-5 text-brand-base" aria-hidden="true" />
              Active Projects
            </h1>
            <p className="text-sm text-paper-muted mt-1 font-medium">
              Browse available client projects, inspect AI match scores, and launch RAG contract scoping.
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={fetchProjects}
              disabled={loading}
              className="btn btn-sm btn-secondary"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-brand-base' : ''}`} aria-hidden="true" />
              <span>Refresh</span>
            </button>

            {(role === 'CLIENT' || role === 'ADMIN') && (
              <button
                type="button"
                onClick={() => {
                  setFormError(null);
                  setFormSuccess(null);
                  setIsPostModalOpen(true);
                }}
                className="btn btn-md btn-primary"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Post Project</span>
              </button>
            )}
          </div>
        </div>

        {/* Search, Status Filter Pills & Sort/Layout Toolbar */}
        <div className="bg-surface border border-line rounded-2xl p-3.5 sm:p-4 shadow-xs space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-paper-faint absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search projects"
                placeholder="Search projects by title, tech stack (#nextjs, #solidity), or client..."
                className="w-full pl-9 pr-9 py-2 bg-surface-elevated border border-line rounded-xl text-sm text-paper placeholder:text-paper-faint focus:outline-none focus:border-brand-base transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear project search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-paper-faint hover:text-paper cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="relative">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'FEATURED' | 'BUDGET_DESC' | 'PROPOSALS_DESC')}
                  aria-label="Sort projects"
                  className="bg-surface-elevated border border-line rounded-xl pl-3 pr-8 py-2 text-xs font-mono2 font-semibold text-paper focus:outline-none focus:border-brand-base cursor-pointer"
                >
                  <option value="FEATURED">Sort: Featured First</option>
                  <option value="BUDGET_DESC">Sort: Highest Budget</option>
                  <option value="PROPOSALS_DESC">Sort: Most Proposals</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-paper-faint absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              </div>

              <div className="hidden sm:inline-flex items-center p-1 rounded-xl bg-surface-elevated border border-line" role="group" aria-label="Projects view layout">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  aria-pressed={viewMode === 'grid'}
                  aria-label="Grid view"
                  className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                    viewMode === 'grid'
                      ? 'bg-surface text-paper shadow-xs border border-line'
                      : 'text-paper-muted hover:text-paper'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  aria-pressed={viewMode === 'list'}
                  aria-label="List view"
                  className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                    viewMode === 'list'
                      ? 'bg-surface text-paper shadow-xs border border-line'
                      : 'text-paper-muted hover:text-paper'
                  }`}
                >
                  <List className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-line/70">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter projects by status">
              {(
                [
                  { id: 'ALL', label: 'All' },
                  { id: 'OPEN', label: 'Open' },
                  { id: 'IN_PROGRESS', label: 'In Progress' },
                  { id: 'COMPLETED', label: 'Completed' },
                ] as const
              ).map((tab) => {
                const active = statusFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusFilter(tab.id)}
                    aria-pressed={active}
                    className={`px-3 py-1.5 rounded-lg text-xs font-mono2 font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 border ${
                      active
                        ? 'bg-brand-tint border-brand-base/40 text-brand-dark dark:text-brand-light'
                        : 'bg-surface-elevated border-transparent text-paper-muted hover:text-paper'
                    }`}
                  >
                    <span>{tab.label}</span>{' '}
                    <span className="text-[10px] opacity-80 tabular-nums">({statusCounts[tab.id]})</span>
                  </button>
                );
              })}
            </div>
            <span className="text-xs font-mono2 text-paper-faint tabular-nums">
              Showing {filteredProjects.length} of {projects.length}
            </span>
          </div>
        </div>

        {fetchError && (
          <div
            role="alert"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-xl bg-danger-tint border border-danger/35 text-xs text-danger dark:text-danger-light"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{fetchError}</span>
            </div>
            <button type="button" onClick={fetchProjects} className="btn btn-sm btn-danger shrink-0 self-start sm:self-auto">
              Retry
            </button>
          </div>
        )}

        {/* Split Master-Detail Workspace (Projects List Left + Live Inspector Right on Desktop) */}
        <div
          aria-live="polite"
          aria-atomic="true"
          className="xl:grid xl:grid-cols-[minmax(0,1fr)_430px] xl:gap-6 items-start"
        >
          <div>
            {loading ? (
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4" role="status" aria-label="Loading projects">
                {[0, 1, 2, 3].map((idx) => (
                  <div key={idx} className="bg-surface border border-line rounded-xl p-6 animate-pulse space-y-3">
                    <div className="flex justify-between gap-4">
                      <div className="h-5 w-48 bg-surface-highlight rounded" />
                      <div className="h-6 w-20 bg-surface-elevated rounded" />
                    </div>
                    <div className="h-4 w-3/4 bg-surface-elevated rounded" />
                    <div className="flex gap-2">
                      <div className="h-5 w-16 bg-surface-elevated rounded-full" />
                      <div className="h-5 w-20 bg-surface-elevated rounded-full" />
                    </div>
                  </div>
                ))}
              </div>
            ) : projects.length === 0 ? (
              <div className="py-16 flex flex-col items-center justify-center border border-dashed border-line rounded-2xl bg-surface">
                <div className="w-12 h-12 rounded-2xl bg-surface-elevated border border-line flex items-center justify-center mx-auto mb-3">
                  <FolderOpen className="w-5 h-5 text-paper-faint" aria-hidden="true" />
                </div>
                <h2 className="font-display text-base font-bold text-paper">No Projects Available</h2>
                <p className="text-sm text-paper-muted mt-1 text-center">
                  There are currently no open projects in the marketplace.
                </p>
              </div>
            ) : filteredProjects.length === 0 ? (
              <div className="py-14 flex flex-col items-center justify-center border border-dashed border-line rounded-2xl bg-surface">
                <div className="w-11 h-11 rounded-2xl bg-surface-elevated border border-line flex items-center justify-center mx-auto mb-3">
                  <Search className="w-5 h-5 text-paper-faint" aria-hidden="true" />
                </div>
                <h2 className="font-display text-base font-bold text-paper">No Matching Projects</h2>
                <p className="text-sm text-paper-muted mt-1 text-center">
                  No projects match your current search query or status filter.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setStatusFilter('ALL');
                  }}
                  className="btn btn-sm btn-secondary mt-4"
                >
                  Clear Filters
                </button>
              </div>
            ) : (
              <ul
                className={`grid gap-4 list-none p-0 m-0 ${
                  viewMode === 'grid' ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'
                }`}
              >
                {filteredProjects.map((project) => (
                  <ProjectCard
                    key={project.id}
                    project={project}
                    role={role}
                    isSelected={activeInspectedProject?.id === project.id}
                    onSelectProject={handleSelectProject}
                    onOpenProposal={handleOpenProposal}
                  />
                ))}
              </ul>
            )}
          </div>

          {/* Sticky Live Inspector Panel (Desktop xl+) */}
          <aside className="hidden xl:block sticky top-28 bento-strip shadow-sm">
            <div className="px-5 py-3.5 border-b border-line bg-surface-elevated/45 flex items-center justify-between gap-2">
              <span className="eyebrow">Live Project Inspector</span>
              {activeInspectedProject && (
                <button
                  type="button"
                  onClick={() => setIsDetailsOpen(true)}
                  className="text-[11px] font-mono2 text-brand-dark dark:text-brand-light hover:underline cursor-pointer"
                >
                  Expand Modal ↗
                </button>
              )}
            </div>
            <div className="p-5 max-h-[calc(100vh-180px)] overflow-y-auto">
              {activeInspectedProject ? (
                <div className="space-y-4">
                  <h2 className="font-display text-lg font-bold text-paper leading-snug">
                    {activeInspectedProject.title}
                  </h2>
                  {renderProjectInspector(activeInspectedProject)}
                </div>
              ) : (
                <div className="py-12 text-center text-xs text-paper-muted">
                  Select a project from the catalog to inspect requirements and bids.
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>

      {/* Project Details Modal (Mobile / Expand fallback) */}
      <Dialog
        isOpen={isDetailsOpen}
        onClose={() => setIsDetailsOpen(false)}
        maxWidthClass="max-w-2xl"
        title={selectedProject?.title || 'Project Details'}
        description="Review project specifications, AI-ranked bids, and launch RAG contract negotiation."
        footer={
          <div className="flex items-center justify-between w-full">
            <button
              type="button"
              onClick={() => setIsDetailsOpen(false)}
              className="btn btn-md btn-ghost"
            >
              Close
            </button>
            {role === 'FREELANCER' && selectedProject && selectedProject.status === 'OPEN' && (
              <button
                type="button"
                onClick={() => handleOpenProposal(selectedProject)}
                className="btn btn-md btn-primary"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                <span>Submit Proposal</span>
              </button>
            )}
          </div>
        }
      >
        {selectedProject && (
          <div className="py-1">
            {renderProjectInspector(selectedProject)}
          </div>
        )}
      </Dialog>

      {/* Post Project Modal (CLIENT) */}
      <Dialog
        isOpen={isPostModalOpen}
        onClose={() => !formSubmitting && setIsPostModalOpen(false)}
        title="Post New Client Project"
        description="Publish a project scope to the marketplace. Escrow is allocated upon milestone acceptance."
        footer={
          <>
            <button
              type="button"
              disabled={formSubmitting}
              onClick={() => setIsPostModalOpen(false)}
              className="btn btn-md btn-ghost"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="post-project-form"
              disabled={formSubmitting}
              className="btn btn-md btn-primary"
            >
              {formSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Posting...</span>
                </>
              ) : (
                'Publish Project'
              )}
            </button>
          </>
        }
      >
        <form id="post-project-form" onSubmit={handlePostProject} className="space-y-4 py-2">
          {formError && (
            <div role="alert" className="p-3 bg-danger-tint border border-danger/40 rounded-xl text-xs text-danger dark:text-danger-light flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}
          {formSuccess && (
            <div role="status" className="p-3 bg-success-tint border border-success/40 rounded-xl text-xs text-success dark:text-success-light flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{formSuccess}</span>
            </div>
          )}

          <div>
            <label htmlFor="post-title" className="block text-xs font-semibold text-paper mb-1.5">
              Project Title
            </label>
            <input
              id="post-title"
              type="text"
              required
              value={postTitle}
              onChange={(e) => setPostTitle(e.target.value)}
              placeholder="e.g. Next.js Escrow Management Dashboard"
              className="w-full bg-surface-elevated border border-line rounded-xl px-3.5 py-2.5 text-sm text-paper focus:outline-none focus:border-brand-base"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="post-budget" className="block text-xs font-semibold text-paper mb-1.5">
                Total Budget (₹)
              </label>
              <input
                id="post-budget"
                type="number"
                step="0.01"
                min="1"
                required
                value={postBudget}
                onChange={(e) => setPostBudget(e.target.value)}
                placeholder="2000.00"
                className="w-full bg-surface-elevated border border-line rounded-xl px-3.5 py-2.5 text-sm text-paper focus:outline-none focus:border-brand-base font-mono2 tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="post-tags" className="block text-xs font-semibold text-paper mb-1.5">
                Skill Tags (comma-separated)
              </label>
              <input
                id="post-tags"
                type="text"
                required
                value={postTags}
                onChange={(e) => setPostTags(e.target.value)}
                placeholder="react, typescript, nextjs"
                className="w-full bg-surface-elevated border border-line rounded-xl px-3.5 py-2.5 text-sm text-paper focus:outline-none focus:border-brand-base"
              />
            </div>
          </div>

          <div>
            <label htmlFor="post-description" className="block text-xs font-semibold text-paper mb-1.5">
              Detailed Scope &amp; Requirements (min 20 chars)
            </label>
            <textarea
              id="post-description"
              required
              rows={4}
              value={postDescription}
              onChange={(e) => setPostDescription(e.target.value)}
              placeholder="Describe deliverables, technical constraints, milestones, and testing expectations..."
              className="w-full bg-surface-elevated border border-line rounded-xl p-3 text-sm text-paper focus:outline-none focus:border-brand-base resize-none"
            />
            <p className="text-[11px] text-paper-faint mt-1 tabular-nums">
              {postDescription.length}/20 characters minimum
            </p>
          </div>
        </form>
      </Dialog>

      {/* Submit Proposal Modal (FREELANCER) */}
      <Dialog
        isOpen={isProposalModalOpen}
        onClose={() => !formSubmitting && setIsProposalModalOpen(false)}
        title={`Submit Proposal: ${selectedProject?.title || ''}`}
        description="Engine 02 computes an AI semantic match score from your DevScore, skills, and bid ratio."
        footer={
          <>
            <button
              type="button"
              disabled={formSubmitting}
              onClick={() => setIsProposalModalOpen(false)}
              className="btn btn-md btn-ghost"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="submit-proposal-form"
              disabled={formSubmitting}
              className="btn btn-md btn-primary"
            >
              {formSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Submitting...</span>
                </>
              ) : (
                'Send Proposal'
              )}
            </button>
          </>
        }
      >
        <form id="submit-proposal-form" onSubmit={handleSubmitProposal} className="space-y-4 py-2">
          {formError && (
            <div role="alert" className="p-3 bg-danger-tint border border-danger/40 rounded-xl text-xs text-danger dark:text-danger-light flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}
          {formSuccess && (
            <div role="status" className="p-3 bg-success-tint border border-success/40 rounded-xl text-xs text-success dark:text-success-light flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{formSuccess}</span>
            </div>
          )}

          <div>
            <label htmlFor="proposal-bid" className="block text-xs font-semibold text-paper mb-1.5">
              Proposed Bid Amount (₹)
            </label>
            <input
              id="proposal-bid"
              type="number"
              step="0.01"
              min="1"
              required
              value={bidAmount}
              onChange={(e) => setBidAmount(e.target.value)}
              className="w-full bg-surface-elevated border border-line rounded-xl px-3.5 py-2.5 text-sm text-paper focus:outline-none focus:border-brand-base font-mono2 tabular-nums"
            />
            {selectedProject && (
              <p className="text-[11px] text-paper-faint mt-1 tabular-nums">
                Client Budget: {formatInr(selectedProject.budget)}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="proposal-cover" className="block text-xs font-semibold text-paper mb-1.5">
              Cover Letter &amp; Approach (min 20 chars)
            </label>
            <textarea
              id="proposal-cover"
              required
              rows={4}
              value={coverLetter}
              onChange={(e) => setCoverLetter(e.target.value)}
              placeholder="Outline your engineering approach, previous experience, and timeline..."
              className="w-full bg-surface-elevated border border-line rounded-xl p-3 text-sm text-paper focus:outline-none focus:border-brand-base resize-none"
            />
            <p className="text-[11px] text-paper-faint mt-1 tabular-nums">
              {coverLetter.length}/20 characters minimum
            </p>
          </div>
        </form>
      </Dialog>

      {/* RAG Milestone Contract Architect Modal */}
      {selectedProject && selectedProposalForRag && (
        <RagContractNegotiatorModal
          isOpen={isRagModalOpen}
          onClose={() => {
            setIsRagModalOpen(false);
            setSelectedProposalForRag(null);
          }}
          project={{
            id: selectedProject.id,
            title: selectedProject.title,
            budget: selectedProject.budget,
            skillTags: parseTags(selectedProject.skillTags),
            description: selectedProject.description,
          }}
          proposal={{
            id: selectedProposalForRag.id,
            freelancerId: selectedProposalForRag.freelancer.id,
            freelancerName: selectedProposalForRag.freelancer.name,
            bidAmount: selectedProposalForRag.bidAmount,
            coverLetter: selectedProposalForRag.coverLetter,
          }}
          currentUserId={currentPersona.id}
          onContractCreated={() => {
            void fetchProjects();
            setIsDetailsOpen(false);
            router.push('/dashboard');
          }}
        />
      )}
    </AppShell>
  );
}

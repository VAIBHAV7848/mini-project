'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/layout/AppShell';
import { useRole } from '@/components/layout/RoleContext';
import { getFsmBadgeClass } from '@/lib/fsm-badges';
import { getWaitingStatusLabel } from '@/lib/dashboard-lifecycle';
import { calculateProjectProgress } from '@/core/engine-04-web/project-progress';
import { MilestoneFsmGraph } from '@/components/milestones/MilestoneFsmGraph';
import { ProjectProgressCard } from '@/components/milestones/ProjectProgressCard';
import { DeliverableInspector } from '@/components/evidence/DeliverableInspector';
import {
  ShieldCheck,
  FolderOpen,
  ExternalLink,
  Wallet,
  Clock,
  ChevronDown,
  Lock,
  CheckCircle2,
  ArrowRight,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';

interface Milestone {
  id: string;
  title: string;
  amount: number;
  status: string;
  sequenceOrder: number;
  reviewDeadline: string | null;
  deliverable?: {
    id: string;
    fileName: string;
    fileUrl: string;
    sha256Checksum: string;
    submissionNotes?: string | null;
    submittedAt?: string;
  } | null;
}

interface Contract {
  id: string;
  status: string;
  totalAmount: number;
  escrowBalance: number;
  createdAt: string;
  project: { title: string; budget: number };
  client: { id: string; name: string };
  freelancer: { id: string; name: string };
  milestones: Milestone[];
}

function formatInr(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function ContractsPage() {
  const { role, currentPersona } = useRole();
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'COMPLETED' | 'DISPUTED'>('ALL');
  const [expandedContractId, setExpandedContractId] = useState<string | null>(null);
  const [selectedMilestoneMap, setSelectedMilestoneMap] = useState<Record<string, string>>({});
  const abortRef = useRef<AbortController | null>(null);

  const fetchContracts = useCallback(async () => {
    if (!currentPersona?.id) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/contracts', {
        headers: { 'x-user-id': currentPersona.id },
        signal: controller.signal,
      });
      const data = await res.json();
      if (controller.signal.aborted) return;

      if (!res.ok || !data.success) {
        setError(data?.error?.message || `Failed to load contracts (HTTP ${res.status}).`);
        return;
      }

      const list: Contract[] = data.data || [];
      setContracts(list);
      setExpandedContractId((prev) => {
        if (prev && list.some((c) => c.id === prev)) return prev;
        return list[0]?.id ?? null;
      });
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'Unable to fetch contract pipeline.');
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, [currentPersona?.id]);

  useEffect(() => {
    fetchContracts();
    return () => {
      abortRef.current?.abort();
    };
  }, [fetchContracts]);

  const totalContracts = contracts.length;
  const totalEscrowLocked = contracts.reduce((sum, c) => sum + (c.escrowBalance || 0), 0);
  const activeContracts = contracts.filter(
    (c) => !['RELEASED', 'REFUNDED'].includes(c.status)
  ).length;
  const completedContracts = contracts.filter((c) => ['RELEASED', 'REFUNDED'].includes(c.status)).length;
  const disputedContracts = contracts.filter((c) => c.status === 'DISPUTED').length;

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredContracts = contracts.filter((contract) => {
    if (statusFilter === 'ACTIVE' && ['RELEASED', 'REFUNDED', 'DISPUTED'].includes(contract.status)) {
      return false;
    }
    if (statusFilter === 'COMPLETED' && !['RELEASED', 'REFUNDED'].includes(contract.status)) {
      return false;
    }
    if (statusFilter === 'DISPUTED' && contract.status !== 'DISPUTED') {
      return false;
    }
    if (!normalizedQuery) return true;
    const haystack = `${contract.id} ${contract.project?.title ?? ''} ${contract.client?.name ?? ''} ${contract.freelancer?.name ?? ''}`.toLowerCase();
    return haystack.includes(normalizedQuery);
  });

  const getStatusBadge = (status: string) => {
    const className = getFsmBadgeClass(status);
    switch (status) {
      case 'AWAITING_DEPOSIT':
        return <span className={className}>Awaiting Deposit</span>;
      case 'FUNDED':
        return <span className={className}>Funded · Locked</span>;
      case 'IN_PROGRESS':
        return <span className={className}>In Progress</span>;
      case 'SUBMITTED':
      case 'UNDER_REVIEW':
        return <span className={className}>Under Review</span>;
      case 'APPROVED':
        return <span className={className}>Approved</span>;
      case 'RELEASED':
        return <span className={className}>Released</span>;
      case 'REVIEW_TIMEOUT':
        return <span className={className}>Review Timeout</span>;
      case 'REFUNDED':
        return <span className={className}>Refunded</span>;
      case 'DISPUTED':
        return <span className={className}>Disputed · Frozen</span>;
      default:
        return <span className={className}>{status.replace(/_/g, ' ')}</span>;
    }
  };

  return (
    <AppShell>
      <div className="space-y-6 pb-12">
        {/* Header */}
        <div className="border-b border-line pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="eyebrow mb-2">Escrow Management</p>
            <h1 className="font-display text-2xl font-bold text-paper tracking-tight flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-brand-base" aria-hidden="true" />
              Contracts &amp; Milestone Pipeline
            </h1>
            <p className="text-sm text-paper-muted mt-1 font-medium">
              Inspect FR-12 sequential milestones, live FSM transitions, review deadlines, and SHA-256 proofs.
            </p>
          </div>
          <button
            type="button"
            onClick={fetchContracts}
            disabled={loading}
            className="btn btn-sm btn-secondary self-start sm:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-brand-base' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>

        {/* Connected Hairline Summary Strip */}
        <div className="bento-strip grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-line shadow-xs">
          <div className="p-4 sm:p-5 flex items-center gap-4">
            <div className="w-9 h-9 rounded-lg bg-surface-elevated border border-line flex items-center justify-center shrink-0">
              <FolderOpen className="w-4 h-4 text-paper-muted" aria-hidden="true" />
            </div>
            <div>
              <p className="text-[11px] font-mono2 uppercase tracking-wider text-paper-faint font-semibold mb-0.5">Total Contracts</p>
              <p className="font-display text-xl font-bold text-paper tabular-nums">{totalContracts}</p>
            </div>
          </div>
          <div className="p-4 sm:p-5 flex items-center gap-4">
            <div className="w-9 h-9 rounded-lg bg-brand-tint border border-brand-base/25 flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4 text-brand-dark dark:text-brand-base" aria-hidden="true" />
            </div>
            <div>
              <p className="text-[11px] font-mono2 uppercase tracking-wider text-paper-faint font-semibold mb-0.5">Total Escrow Locked</p>
              <p className="font-mono2 text-xl font-bold text-paper tabular-nums">
                {formatInr(totalEscrowLocked)}
              </p>
            </div>
          </div>
          <div className="p-4 sm:p-5 flex items-center gap-4">
            <div className="w-9 h-9 rounded-lg bg-surface-elevated border border-line flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4 text-paper-muted" aria-hidden="true" />
            </div>
            <div>
              <p className="text-[11px] font-mono2 uppercase tracking-wider text-paper-faint font-semibold mb-0.5">Active Contracts</p>
              <p className="font-display text-xl font-bold text-paper tabular-nums">{activeContracts}</p>
            </div>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-xl bg-danger-tint border border-danger/35 text-xs text-danger dark:text-danger-light"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
            <button type="button" onClick={fetchContracts} className="btn btn-sm btn-danger shrink-0 self-start sm:self-auto">
              Retry
            </button>
          </div>
        )}

        {/* Filter & Search Toolbar */}
        <div className="bg-surface border border-line rounded-2xl p-3.5 sm:p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter contracts by status">
            {(
              [
                { id: 'ALL', label: 'All', count: totalContracts },
                { id: 'ACTIVE', label: 'Active Escrow', count: activeContracts - disputedContracts },
                { id: 'COMPLETED', label: 'Completed', count: completedContracts },
                { id: 'DISPUTED', label: 'Disputed', count: disputedContracts },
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
                  <span className="text-[10px] opacity-80 tabular-nums">({tab.count})</span>
                </button>
              );
            })}
          </div>

          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search contracts"
            placeholder="Filter by contract ID, project, or counterparty..."
            className="w-full lg:w-72 px-3.5 py-2 bg-surface-elevated border border-line rounded-xl text-xs text-paper placeholder:text-paper-faint focus:outline-none focus:border-brand-base transition-colors"
          />
        </div>

        {/* Contract Pipeline Workspace */}
        <div aria-live="polite" className="space-y-4">
          {loading ? (
            <div className="space-y-4" role="status" aria-label="Loading contracts">
              {[0, 1].map((idx) => (
                <div key={idx} className="bg-surface rounded-2xl border border-line p-6 animate-pulse space-y-4">
                  <div className="flex justify-between items-center">
                    <div className="h-5 w-64 bg-surface-highlight rounded" />
                    <div className="h-6 w-28 bg-surface-elevated rounded-full" />
                  </div>
                  <div className="h-20 w-full bg-surface-elevated rounded-xl" />
                </div>
              ))}
            </div>
          ) : contracts.length === 0 ? (
            <div className="flex items-center gap-4 p-6 rounded-2xl bg-surface border border-dashed border-line">
              <div className="w-10 h-10 rounded-xl bg-surface-elevated border border-line flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5 text-paper-faint" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-display text-sm font-bold text-paper">No contracts found</h3>
                <p className="text-[13px] text-paper-muted">You do not have any contracts assigned yet.</p>
              </div>
            </div>
          ) : filteredContracts.length === 0 ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-2xl bg-surface border border-dashed border-line">
              <div>
                <h3 className="font-display text-sm font-bold text-paper">No Matching Contracts</h3>
                <p className="text-[13px] text-paper-muted">No contracts match your active search or status filter.</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('ALL');
                }}
                className="btn btn-sm btn-secondary shrink-0 self-start sm:self-auto"
              >
                Clear Filters
              </button>
            </div>
          ) : (
            filteredContracts.map((contract) => {
              const sortedMilestones = [...(contract.milestones ?? [])].sort(
                (a, b) => a.sequenceOrder - b.sequenceOrder
              );
              const counterparty =
                role === 'CLIENT' ? contract.freelancer : contract.client;
              const summary = calculateProjectProgress(
                sortedMilestones,
                contract.totalAmount,
                contract.escrowBalance
              );
              const isExpanded = expandedContractId === contract.id;
              const chosenMilestoneId =
                selectedMilestoneMap[contract.id] ?? summary.currentMilestone?.id ?? sortedMilestones[0]?.id;
              const inspectedMilestone =
                sortedMilestones.find((m) => m.id === chosenMilestoneId) ?? sortedMilestones[0] ?? null;

              return (
                <article
                  key={contract.id}
                  className="bg-surface rounded-2xl border border-line shadow-xs overflow-hidden transition-[border-color,box-shadow] duration-150"
                >
                  {/* Scannable Contract Summary Header */}
                  <div className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-surface hover:bg-surface-elevated/40 transition-colors">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono2 text-[11px] px-2 py-0.5 rounded-md bg-surface-elevated border border-line text-paper-muted tabular-nums">
                          #{contract.id.substring(0, 8)}
                        </span>
                        {getStatusBadge(contract.status)}
                        <span className="text-[11px] font-mono2 text-paper-faint tabular-nums">
                          Created {new Date(contract.createdAt).toLocaleDateString('en-IN')}
                        </span>
                      </div>
                      <h2
                        className="font-display text-lg font-bold text-paper truncate"
                        title={contract.project?.title}
                      >
                        {contract.project?.title || 'Escrow Contract'}
                      </h2>
                      <p className="text-xs text-paper-muted">
                        Counterparty: <strong className="text-paper font-medium">{counterparty?.name}</strong>
                        <span className="mx-2 text-paper-faint">·</span>
                        <span className="font-mono2 tabular-nums">
                          {summary.completedMilestones}/{summary.totalMilestones} milestones ({summary.progressPercentage}%)
                        </span>
                      </p>
                    </div>

                    <div className="flex flex-wrap sm:flex-nowrap items-center justify-between lg:justify-end gap-4 shrink-0">
                      <div className="text-left lg:text-right tabular-nums">
                        <span className="text-[10px] font-mono2 uppercase text-paper-faint block">
                          Escrow / Total
                        </span>
                        <p className="font-mono2 text-sm font-bold text-paper">
                          <span className="text-brand-dark dark:text-brand-light">
                            {formatInr(contract.escrowBalance)}
                          </span>{' '}
                          <span className="text-paper-faint font-normal">/ {formatInr(contract.totalAmount)}</span>
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() =>
                            setExpandedContractId(isExpanded ? null : contract.id)
                          }
                          className="btn btn-sm btn-secondary"
                        >
                          <span>{isExpanded ? 'Hide Pipeline' : 'Inspect Pipeline'}</span>
                          <ChevronDown
                            className={`w-3.5 h-3.5 transition-transform duration-150 ${
                              isExpanded ? 'rotate-180 text-brand-base' : ''
                            }`}
                            aria-hidden="true"
                          />
                        </button>

                        <Link href="/dashboard" className="btn btn-sm btn-primary">
                          <span>Execute</span>
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  </div>

                  {/* Expanded Sequential Pipeline & Evidence Workspace */}
                  {isExpanded && (
                    <div className="p-4 sm:p-6 border-t border-line bg-charcoal/50 space-y-6">
                      <ProjectProgressCard
                        contractId={contract.id}
                        contractStatus={contract.status}
                        projectTitle={contract.project?.title || 'Escrow Contract'}
                        totalAmount={contract.totalAmount}
                        escrowBalance={contract.escrowBalance}
                        milestones={sortedMilestones}
                        userRole={role}
                      />

                      {/* FR-12 Sequential Pipeline Selector (Milestone 1 -> 2 -> 3) */}
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <h3 className="eyebrow">
                            FR-12 Sequential Execution Pipeline (Click milestone to inspect)
                          </h3>
                          <span className="text-[11px] font-mono2 text-paper-faint tabular-nums">
                            {sortedMilestones.length} sequential step{sortedMilestones.length === 1 ? '' : 's'}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          {sortedMilestones.map((m, idx) => {
                            const isSelected = inspectedMilestone?.id === m.id;
                            const isLocked =
                              m.status === 'PENDING' &&
                              sortedMilestones.some(
                                (prev) =>
                                  prev.sequenceOrder < m.sequenceOrder &&
                                  !['RELEASED', 'REFUNDED'].includes(prev.status)
                              );
                            const isDone = m.status === 'RELEASED' || m.status === 'REFUNDED';

                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() =>
                                  setSelectedMilestoneMap((prev) => ({
                                    ...prev,
                                    [contract.id]: m.id,
                                  }))
                                }
                                className={`relative text-left p-4 rounded-xl border transition-[border-color,background-color,box-shadow] duration-150 cursor-pointer flex flex-col justify-between gap-2.5 ${
                                  isSelected
                                    ? 'bg-surface border-brand-base ring-2 ring-brand-base/20 shadow-sm'
                                    : isLocked
                                    ? 'bg-surface-elevated/70 border-dashed border-line-strong'
                                    : 'bg-surface border-line hover:border-line-strong'
                                }`}
                              >
                                <div className="space-y-1.5">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="inline-flex items-center gap-1 text-[10px] font-mono2 font-bold text-paper-faint tabular-nums">
                                      M-{String(m.sequenceOrder).padStart(2, '0')}
                                      {idx < sortedMilestones.length - 1 && (
                                        <ArrowRight className="w-3 h-3 text-paper-faint ml-0.5 hidden md:inline" aria-hidden="true" />
                                      )}
                                    </span>
                                    {getStatusBadge(m.status)}
                                  </div>

                                  <p className="text-sm font-bold text-paper line-clamp-1" title={m.title}>
                                    {m.title}
                                  </p>

                                  <p className="text-[11px] text-paper-muted flex items-center gap-1.5">
                                    {isLocked ? (
                                      <>
                                        <Lock className="w-3 h-3 text-paper-faint shrink-0" aria-hidden="true" />
                                        <span>Locked until M-{String(m.sequenceOrder - 1).padStart(2, '0')} settles</span>
                                      </>
                                    ) : isDone ? (
                                      <>
                                        <CheckCircle2 className="w-3 h-3 text-success dark:text-success-light shrink-0" aria-hidden="true" />
                                        <span>{getWaitingStatusLabel(m.status)}</span>
                                      </>
                                    ) : (
                                      <span>{getWaitingStatusLabel(m.status)}</span>
                                    )}
                                  </p>
                                </div>

                                <div className="pt-2 border-t border-line flex items-center justify-between gap-2 text-xs font-mono2 tabular-nums">
                                  <span className="font-bold text-paper">{formatInr(m.amount)}</span>
                                  {m.reviewDeadline ? (
                                    <span className="text-[10px] text-brand-dark dark:text-brand-light">
                                      SLA: {new Date(m.reviewDeadline).toLocaleDateString('en-IN')}
                                    </span>
                                  ) : (
                                    <span className="text-[10px] text-paper-faint">
                                      {m.deliverable ? 'SHA-256 Sealed' : isLocked ? 'Sequential Hold' : 'Active'}
                                    </span>
                                  )}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Inspect Selected Milestone FSM + Deliverable Hash */}
                      {inspectedMilestone && (
                        <div className="space-y-4">
                          <MilestoneFsmGraph
                            currentState={inspectedMilestone.status}
                            milestoneTitle={`Milestone ${String(inspectedMilestone.sequenceOrder).padStart(2, '0')}: ${inspectedMilestone.title}`}
                            reviewDeadline={inspectedMilestone.reviewDeadline}
                            userRole={role}
                          />

                          {inspectedMilestone.deliverable?.sha256Checksum && (
                            <DeliverableInspector
                              expectedChecksum={inspectedMilestone.deliverable.sha256Checksum}
                              milestoneId={inspectedMilestone.id}
                              milestoneTitle={`M-${String(inspectedMilestone.sequenceOrder).padStart(2, '0')}: ${inspectedMilestone.title}`}
                              fileName={inspectedMilestone.deliverable.fileName}
                              fileUrl={inspectedMilestone.deliverable.fileUrl}
                            />
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      </div>
    </AppShell>
  );
}

'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  ArrowRight,
  ShieldCheck,
  Lock,
  Layers,
  FileCheck2,
  Sparkles,
  Unlock,
} from 'lucide-react';
import {
  calculateProjectProgress,
  MilestoneProgressInput,
} from '@/core/engine-04-web/project-progress';
import { getFsmBadgeClass } from '@/lib/fsm-badges';
import { getMilestoneLifecycleActions } from '@/lib/dashboard-lifecycle';

export interface MilestoneProgressItem extends MilestoneProgressInput {}

const ProgressReviewCountdown = React.memo(function ProgressReviewCountdown({
  reviewDeadline,
}: {
  reviewDeadline: string | Date;
}) {
  const [timeLeft, setTimeLeft] = useState<{
    days: number;
    hours: number;
    minutes: number;
    seconds: number;
    isExpired: boolean;
  }>({
    days: 0,
    hours: 0,
    minutes: 0,
    seconds: 0,
    isExpired: false,
  });

  useEffect(() => {
    const deadline = new Date(reviewDeadline).getTime();
    if (isNaN(deadline)) return;

    const updateCountdown = () => {
      const diff = deadline - Date.now();
      if (diff <= 0) {
        setTimeLeft({ days: 0, hours: 0, minutes: 0, seconds: 0, isExpired: true });
      } else {
        setTimeLeft({
          days: Math.floor(diff / (1000 * 60 * 60 * 24)),
          hours: Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60)),
          minutes: Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60)),
          seconds: Math.floor((diff % (1000 * 60)) / 1000),
          isExpired: false,
        });
      }
    };

    updateCountdown();
    const timer = setInterval(updateCountdown, 1000);
    return () => clearInterval(timer);
  }, [reviewDeadline]);

  return (
    <div className="flex items-center gap-2 pt-1 font-mono2 text-xs">
      <Clock className="w-3.5 h-3.5 text-brand-base" aria-hidden="true" />
      <span className="text-paper-faint">Review Window:</span>
      {timeLeft.isExpired ? (
        <span className="text-amber-700 dark:text-amber-400 font-bold">
          EXPIRED · AUTO-RELEASE READY
        </span>
      ) : (
        <span className="text-brand-dark dark:text-brand-light font-bold tabular-nums">
          {timeLeft.days > 0 ? `${timeLeft.days}d ` : ''}
          {String(timeLeft.hours).padStart(2, '0')}h :{' '}
          {String(timeLeft.minutes).padStart(2, '0')}m :{' '}
          {String(timeLeft.seconds).padStart(2, '0')}s
        </span>
      )}
    </div>
  );
});

export interface ProjectProgressCardProps {
  contractId: string;
  contractStatus?: string;
  projectTitle: string;
  totalAmount: number;
  escrowBalance: number;
  milestones: MilestoneProgressItem[];
  userRole: 'CLIENT' | 'FREELANCER' | 'REVIEWER' | 'ADMIN';
  onAction?: (action: string, milestoneId?: string) => void;
}

export function ProjectProgressCard({
  contractStatus,
  totalAmount,
  escrowBalance,
  milestones,
  userRole,
  onAction,
}: ProjectProgressCardProps) {
  const sortedMilestones = [...milestones].sort((a, b) => a.sequenceOrder - b.sequenceOrder);
  const summary = calculateProjectProgress(sortedMilestones, totalAmount, escrowBalance);
  const {
    totalMilestones,
    completedMilestones,
    progressPercentage,
    releasedAmount,
    currentMilestone,
  } = summary;

  const formatRupee = (val: number) =>
    `₹${Number(val || 0).toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const effectiveContractStatus = contractStatus ?? currentMilestone?.status ?? 'FUNDED';
  const spotlightActions =
    currentMilestone && onAction
      ? getMilestoneLifecycleActions(effectiveContractStatus, currentMilestone, userRole)
      : [];

  return (
    <section
      aria-label="Project execution progress and active milestone"
      className="bg-surface-elevated/60 border border-line rounded-2xl p-4 sm:p-5 mb-6 space-y-5"
    >
      {/* 1. Header Metrics */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-brand-base" aria-hidden="true" />
            <h4 className="text-xs font-mono2 font-bold uppercase tracking-wider text-paper-muted flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-brand-base" aria-hidden="true" /> Project Progress
            </h4>
          </div>
          <p className="text-lg sm:text-xl font-display font-bold text-paper mt-1 tabular-nums">
            {completedMilestones} of {totalMilestones} Milestones Completed{' '}
            <span className="text-brand-dark dark:text-brand-base font-mono2 text-base sm:text-lg">
              ({progressPercentage}%)
            </span>
          </p>
        </div>

        {/* Financial Escrow Breakdown */}
        <div className="flex items-center gap-3 bg-surface border border-line px-4 py-2.5 rounded-xl text-left sm:text-right shadow-xs tabular-nums">
          <div>
            <span className="text-[10px] font-mono2 text-paper-faint block uppercase">
              Settled / Total
            </span>
            <span className="font-mono2 text-xs font-bold text-emerald-700 dark:text-emerald-400">
              {formatRupee(releasedAmount)}{' '}
              <span className="text-paper-muted font-normal">/ {formatRupee(totalAmount)}</span>
            </span>
          </div>
          <div className="w-px h-7 bg-line" aria-hidden="true" />
          <div>
            <span className="text-[10px] font-mono2 text-paper-faint block uppercase">
              In Escrow
            </span>
            <span className="font-mono2 text-xs font-bold text-brand-dark dark:text-brand-light flex items-center gap-1 sm:justify-end">
              <Lock className="w-3 h-3 text-brand-base shrink-0" aria-hidden="true" />{' '}
              {formatRupee(escrowBalance)}
            </span>
          </div>
        </div>
      </div>

      {/* 2. Visual Segmented Multi-State Progress Bar */}
      <div>
        <div
          role="progressbar"
          aria-valuenow={progressPercentage}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Project milestone progress: ${progressPercentage}%`}
          className="w-full h-3 bg-surface border border-line rounded-full flex gap-1 p-0.5"
        >
          {sortedMilestones.map((m) => {
            const isReleased = m.status === 'RELEASED' || m.status === 'COMPLETED';
            const isApproved = m.status === 'APPROVED';
            const isDisputed = m.status === 'DISPUTED';
            const isActive = currentMilestone?.id === m.id && !isReleased;
            return (
              <div
                key={m.id}
                title={`M-${m.sequenceOrder}: ${m.title} (${m.status})`}
                className={`h-full rounded-full flex-1 transition-colors duration-300 ${
                  isReleased
                    ? 'bg-emerald-600 dark:bg-emerald-500'
                    : isApproved
                    ? 'bg-emerald-500 dark:bg-emerald-400'
                    : isDisputed
                    ? 'bg-danger'
                    : isActive
                    ? 'bg-brand-base'
                    : 'bg-slate-200 dark:bg-white/15'
                }`}
              />
            );
          })}
        </div>

        {/* Segment Labels */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 mt-2.5">
          {sortedMilestones.map((m) => {
            const isReleased = m.status === 'RELEASED' || m.status === 'COMPLETED';
            const isApproved = m.status === 'APPROVED';
            const isLocked = m.status === 'PENDING';
            const isActive = currentMilestone?.id === m.id && !isReleased;
            return (
              <div
                key={m.id}
                title={`M-${String(m.sequenceOrder).padStart(2, '0')}: ${m.title}`}
                className="text-[11px] font-mono2 flex items-center gap-1.5 min-w-0"
              >
                {isReleased ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                ) : isApproved ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                ) : isLocked ? (
                  <Lock className="w-3 h-3 text-paper-faint shrink-0" aria-hidden="true" />
                ) : isActive ? (
                  <span className="w-2 h-2 rounded-full bg-brand-base shrink-0" aria-hidden="true" />
                ) : (
                  <span className="w-2 h-2 rounded-full bg-slate-400 dark:bg-white/30 shrink-0" aria-hidden="true" />
                )}
                <span className="sr-only">
                  ({isReleased ? 'Completed' : isApproved ? 'Approved' : isLocked ? 'Locked' : isActive ? 'Active' : 'Upcoming'})
                </span>
                <span
                  className={`truncate ${
                    isActive
                      ? 'font-bold text-brand-dark dark:text-brand-light'
                      : isReleased || isApproved
                      ? 'text-paper-muted line-through'
                      : 'text-paper-faint'
                  }`}
                >
                  M-{String(m.sequenceOrder).padStart(2, '0')}: {m.title}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. CURRENT ACTIVE MILESTONE SPOTLIGHT BANNER */}
      {currentMilestone && (
        <div
          className={`rounded-xl border p-4 shadow-xs ${
            currentMilestone.status === 'DISPUTED'
              ? 'bg-danger-tint/70 border-danger/35'
              : currentMilestone.status === 'SUBMITTED' ||
                currentMilestone.status === 'UNDER_REVIEW' ||
                currentMilestone.status === 'REVIEW_TIMEOUT'
              ? 'bg-brand-tint/45 border-brand-base/35'
              : currentMilestone.status === 'APPROVED'
              ? 'bg-success-tint/60 border-success/35'
              : 'bg-surface border-line'
          }`}
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="space-y-1.5 min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono2 text-[10px] font-bold uppercase tracking-wider text-brand-fg bg-brand-base px-2 py-0.5 rounded-md shadow-xs tabular-nums">
                  Current Milestone: M-{String(currentMilestone.sequenceOrder).padStart(2, '0')}
                </span>
                <span className="text-[12px] font-mono2 text-paper-faint tabular-nums">
                  Amount:{' '}
                  <strong className="text-paper">{formatRupee(currentMilestone.amount)}</strong>
                </span>
                <span className={`${getFsmBadgeClass(currentMilestone.status)} text-[10px]! uppercase`}>
                  {currentMilestone.status.replace(/_/g, ' ')}
                </span>
              </div>

              <h5 className="text-base font-bold text-paper truncate">
                {currentMilestone.title}
              </h5>

              <div className="text-xs text-paper-muted">
                {(currentMilestone.status === 'SUBMITTED' || currentMilestone.status === 'UNDER_REVIEW') &&
                  userRole === 'CLIENT' && (
                    <span className="text-brand-dark dark:text-brand-light font-medium flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 text-brand-base inline shrink-0" aria-hidden="true" />
                      Deliverable submitted with verified SHA-256 cryptographic proof. Review required.
                    </span>
                  )}
                {(currentMilestone.status === 'SUBMITTED' || currentMilestone.status === 'UNDER_REVIEW') &&
                  userRole === 'FREELANCER' && (
                    <span>Deliverable submitted. Waiting for client verification and approval.</span>
                  )}
                {currentMilestone.status === 'IN_PROGRESS' && userRole === 'FREELANCER' && (
                  <span>
                    Funds locked in escrow. Milestone commenced — submit verified deliverables when ready.
                  </span>
                )}
                {currentMilestone.status === 'IN_PROGRESS' && userRole === 'CLIENT' && (
                  <span>
                    Freelancer is actively working on this milestone. Escrow funds remain safely protected.
                  </span>
                )}
                {currentMilestone.status === 'FUNDED' && userRole === 'FREELANCER' && (
                  <span className="text-brand-dark dark:text-brand-light font-medium">
                    Escrow deposit confirmed. Ready to start development.
                  </span>
                )}
                {(currentMilestone.status === 'AWAITING_DEPOSIT' || effectiveContractStatus === 'AWAITING_DEPOSIT') &&
                  userRole === 'CLIENT' && (
                    <span className="text-amber-700 dark:text-amber-400 font-medium">
                      Escrow deposit required to unlock milestone work.
                    </span>
                  )}
                {currentMilestone.status === 'REVIEW_TIMEOUT' && (
                  <span className="text-brand-dark dark:text-brand-light font-medium">
                    Review window elapsed without objection. Unilateral release or settlement is ready.
                  </span>
                )}
                {currentMilestone.status === 'APPROVED' && userRole === 'CLIENT' && (
                  <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                    Deliverable approved! Release escrow funds to disburse payment to freelancer.
                  </span>
                )}
                {currentMilestone.status === 'DISPUTED' && (
                  <span className="text-danger dark:text-danger-light font-medium">
                    Escrow frozen. Dispute reviewer arbitration currently in progress.
                  </span>
                )}
              </div>

              {(currentMilestone.status === 'SUBMITTED' || currentMilestone.status === 'UNDER_REVIEW') &&
                currentMilestone.reviewDeadline && (
                  <ProgressReviewCountdown reviewDeadline={currentMilestone.reviewDeadline} />
                )}
            </div>

            {/* Direct Action Trigger Buttons */}
            {spotlightActions.length > 0 && (
              <div className="shrink-0 flex items-center gap-2 flex-wrap pt-2 md:pt-0">
                {spotlightActions.map((item) => {
                  if (item.href) {
                    return (
                      <Link key={item.label} href={item.href} className="btn btn-sm btn-secondary">
                        <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        {item.label}
                      </Link>
                    );
                  }
                  const act = item.action!;
                  const Icon =
                    act === 'DEPOSIT'
                      ? Lock
                      : act === 'START_WORK'
                      ? ArrowRight
                      : act === 'SUBMIT_DELIVERABLE'
                      ? FileCheck2
                      : act === 'APPROVE_MILESTONE'
                      ? CheckCircle2
                      : act === 'RELEASE_ESCROW'
                      ? Unlock
                      : AlertTriangle;
                  const variantCls =
                    item.variant === 'primary'
                      ? 'btn-primary'
                      : item.variant === 'danger'
                      ? 'btn-danger'
                      : 'btn-secondary';
                  return (
                    <button
                      key={act}
                      type="button"
                      onClick={() => onAction?.(act, currentMilestone.id)}
                      className={`btn btn-sm ${variantCls}`}
                    >
                      <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                      {item.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

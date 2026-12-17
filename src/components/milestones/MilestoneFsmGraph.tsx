'use client';

import React, { useMemo, useState, useEffect } from 'react';
import {
  Lock,
  Play,
  FileCheck2,
  Clock,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  ShieldCheck,
  Info,
  Timer,
} from 'lucide-react';
import { getFsmBadgeClass } from '@/lib/fsm-badges';

export type FsmState =
  | 'AWAITING_DEPOSIT'
  | 'FUNDED'
  | 'IN_PROGRESS'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'APPROVED'
  | 'RELEASED'
  | 'DISPUTED'
  | 'REVIEW_TIMEOUT'
  | 'REFUNDED';

interface MilestoneFsmGraphProps {
  currentState: FsmState | string;
  milestoneTitle?: string;
  reviewDeadline?: string | null;
  userRole?: 'CLIENT' | 'FREELANCER' | 'REVIEWER' | 'ADMIN';
  onActionClick?: (action: string) => void;
}

interface StateStep {
  id: FsmState;
  label: string;
  sublabel: string;
  icon: React.ElementType;
  actor: 'Client' | 'Freelancer' | 'Arbitrator' | 'System';
}

const LINEAR_STEPS: StateStep[] = [
  {
    id: 'AWAITING_DEPOSIT',
    label: 'Deposit',
    sublabel: 'Awaiting Lock',
    icon: Lock,
    actor: 'Client',
  },
  {
    id: 'FUNDED',
    label: 'Funded',
    sublabel: 'Escrow Locked',
    icon: ShieldCheck,
    actor: 'System',
  },
  {
    id: 'IN_PROGRESS',
    label: 'In Progress',
    sublabel: 'Active Work',
    icon: Play,
    actor: 'Freelancer',
  },
  {
    id: 'UNDER_REVIEW',
    label: 'Under Review',
    sublabel: 'SHA-256 Proof',
    icon: FileCheck2,
    actor: 'Client',
  },
  {
    id: 'RELEASED',
    label: 'Released',
    sublabel: 'Disbursed',
    icon: CheckCircle2,
    actor: 'System',
  },
];

const FsmReviewCountdown = React.memo(function FsmReviewCountdown({
  reviewDeadline,
}: {
  reviewDeadline: string;
}) {
  const [timeLeft, setTimeLeft] = useState<{
    hours: number;
    minutes: number;
    seconds: number;
    isExpired: boolean;
  }>({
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
        setTimeLeft({ hours: 0, minutes: 0, seconds: 0, isExpired: true });
      } else {
        setTimeLeft({
          hours: Math.floor(diff / (1000 * 60 * 60)),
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
    <div className="text-left sm:text-right shrink-0">
      {timeLeft.isExpired ? (
        <div className="px-3 py-1.5 rounded-lg bg-warning-tint border border-warning/40 text-warning dark:text-warning-light text-xs font-bold font-mono2">
          TIMEOUT EXPIRED · CLAIM UNLOCKED
        </div>
      ) : (
        <div className="font-mono2 text-xs">
          <span className="text-paper-faint text-[10px] block uppercase">Time Remaining</span>
          <span className="text-brand-dark dark:text-brand-light font-bold text-sm tabular-nums">
            {String(timeLeft.hours).padStart(2, '0')}h : {String(timeLeft.minutes).padStart(2, '0')}m :{' '}
            {String(timeLeft.seconds).padStart(2, '0')}s
          </span>
        </div>
      )}
    </div>
  );
});

export function MilestoneFsmGraph({
  currentState,
  milestoneTitle,
  reviewDeadline,
}: MilestoneFsmGraphProps) {
  const normalizedState =
    currentState === 'PENDING'
      ? 'AWAITING_DEPOSIT'
      : currentState === 'SUBMITTED' ||
        currentState === 'APPROVED' ||
        currentState === 'REVIEW_TIMEOUT' ||
        currentState === 'SETTLING'
      ? 'UNDER_REVIEW'
      : currentState;

  const isTerminalAlternative =
    currentState === 'DISPUTED' || currentState === 'REFUNDED' || currentState === 'REFUND_PENDING';

  const activeIndex = useMemo(() => {
    if (isTerminalAlternative) return -1;
    const found = LINEAR_STEPS.findIndex((s) => s.id === normalizedState);
    return found !== -1 ? found : 0;
  }, [isTerminalAlternative, normalizedState]);

  const badgeClass = getFsmBadgeClass(currentState);

  return (
    <div className="rounded-2xl border border-line bg-surface overflow-hidden shadow-xs">
      {/* Header */}
      <div className="px-4 sm:px-5 py-3.5 border-b border-line bg-surface-elevated/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono2 text-[10px] font-bold uppercase tracking-wider text-brand-dark dark:text-brand-light px-2 py-0.5 rounded-md bg-brand-tint border border-brand-base/25 shrink-0">
            Engine 01 · OS FSM
          </span>
          <span className="text-xs text-paper font-bold truncate" title={milestoneTitle}>
            {milestoneTitle || 'Milestone State Lifecycle'}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] font-mono2 text-paper-faint">FSM State:</span>
          <span className={badgeClass}>{currentState.replace(/_/g, ' ')}</span>
        </div>
      </div>

      <div className="p-4 sm:p-5 space-y-5">
        {/* Branch Alerts */}
        {currentState === 'DISPUTED' && (
          <div className="p-3.5 rounded-xl bg-danger-tint border border-danger/35 text-danger dark:text-danger-light flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-xs space-y-1">
              <p className="font-bold">FSM Branch: Escrow Frozen in Arbitration</p>
              <p className="text-paper-muted">
                Linear progression halted. Funds remain locked until an assigned Dispute Reviewer issues a binding ruling via Engine 03 atomic ledger settlement.
              </p>
            </div>
          </div>
        )}

        {currentState === 'REVIEW_TIMEOUT' && (
          <div className="p-3.5 rounded-xl bg-brand-tint/60 border border-brand-base/35 text-brand-dark dark:text-brand-light flex items-start gap-3">
            <Timer className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-xs space-y-1">
              <p className="font-bold">FSM Watchdog Triggered: Review Window Expired</p>
              <p className="text-paper-muted">
                The 7-day client review SLA has elapsed without a dispute. Freelancer unilateral release claim or client release is now unlocked.
              </p>
            </div>
          </div>
        )}

        {currentState === 'REFUNDED' && (
          <div className="p-3.5 rounded-xl bg-warning-tint border border-warning/35 text-warning dark:text-warning-light flex items-start gap-3">
            <RotateCcw className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-xs space-y-1">
              <p className="font-bold">FSM Terminal State: Escrow Refunded to Client</p>
              <p className="text-paper-muted">
                Arbitrator ruled in favor of client refund or cancellation occurred. Escrow balance returned to client wallet.
              </p>
            </div>
          </div>
        )}

        {/* 5-State Linear FSM Progress Track */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {LINEAR_STEPS.map((step, idx) => {
            const Icon = step.icon;
            const isHalted = isTerminalAlternative;
            const isPast = !isHalted && activeIndex > idx;
            const isCurrent = !isHalted && activeIndex === idx;

            return (
              <div
                key={step.id}
                className={`p-3 rounded-xl border text-center relative flex flex-col items-center justify-between gap-2 transition-[border-color,background-color,box-shadow] duration-150 ${
                  isCurrent
                    ? 'bg-surface border-brand-base ring-2 ring-brand-base/25 shadow-sm'
                    : isPast
                    ? 'bg-surface-elevated border-success/35'
                    : 'bg-surface-elevated/60 border-dashed border-line-strong'
                }`}
              >
                <span className="text-[10px] font-mono2 uppercase tracking-wider text-paper-faint">
                  {step.actor}
                </span>

                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                    isCurrent
                      ? 'bg-brand-base text-brand-fg font-bold shadow-xs'
                      : isPast
                      ? 'bg-success-tint text-success dark:text-success-light border border-success/30'
                      : 'bg-surface border border-line text-paper-muted'
                  }`}
                >
                  <Icon className="w-4 h-4" aria-hidden="true" />
                </div>

                <div className="w-full min-w-0">
                  <p
                    className={`text-xs font-bold leading-tight truncate ${
                      isCurrent
                        ? 'text-brand-dark dark:text-brand-light'
                        : isPast
                        ? 'text-paper'
                        : 'text-paper-muted'
                    }`}
                  >
                    {step.label}
                  </p>
                  <p className="text-[10px] font-mono2 text-paper-faint truncate mt-0.5">
                    {step.sublabel}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Review Timeout Section (Engine 01 Timeout Mechanics) */}
        {(currentState === 'SUBMITTED' || currentState === 'UNDER_REVIEW') && reviewDeadline && (
          <div className="p-3.5 rounded-xl bg-surface-elevated border border-line flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-brand-tint border border-brand-base/25 flex items-center justify-center text-brand-dark dark:text-brand-base shrink-0">
                <Clock className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="text-xs min-w-0">
                <p className="font-bold text-paper">Engine 01 Review Timeout Scheduler</p>
                <p className="text-paper-muted">
                  Strict 7-day client review window. On expiry without dispute, freelancer may claim unilateral escrow release.
                </p>
              </div>
            </div>

            <FsmReviewCountdown reviewDeadline={reviewDeadline} />
          </div>
        )}

        <div className="flex items-center gap-2 text-[11px] font-mono2 text-paper-faint pt-0.5">
          <Info className="w-3.5 h-3.5 text-brand-base shrink-0" aria-hidden="true" />
          <span>Formally verified FSM: KeyedMutex serialized, atomic lock on deposit, role-enforced transitions.</span>
        </div>
      </div>
    </div>
  );
}

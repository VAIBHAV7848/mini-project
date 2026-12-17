/**
 * Canonical Escrow FSM status badge mapping.
 * Pairs with .badge + .badge-fsm-* utilities in src/app/globals.css.
 */
export type EscrowFsmBadgeState =
  | 'AWAITING_DEPOSIT'
  | 'FUNDED'
  | 'IN_PROGRESS'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'APPROVED'
  | 'RELEASED'
  | 'DISPUTED'
  | 'REVIEW_TIMEOUT'
  | 'REFUNDED'
  | 'SETTLING'
  | 'REFUND_PENDING'
  | 'PENDING';

const FSM_BADGE_MAP: Record<string, { className: string; label: string }> = {
  AWAITING_DEPOSIT: { className: 'badge badge-fsm-awaiting', label: 'Awaiting Deposit' },
  PENDING: { className: 'badge badge-fsm-awaiting', label: 'Pending' },
  FUNDED: { className: 'badge badge-fsm-funded', label: 'Funded · Locked' },
  IN_PROGRESS: { className: 'badge badge-fsm-progress', label: 'In Progress' },
  SUBMITTED: { className: 'badge badge-fsm-submitted', label: 'Submitted' },
  UNDER_REVIEW: { className: 'badge badge-fsm-submitted', label: 'Under Review' },
  APPROVED: { className: 'badge badge-fsm-approved', label: 'Approved' },
  RELEASED: { className: 'badge badge-fsm-released', label: 'Released' },
  DISPUTED: { className: 'badge badge-fsm-disputed', label: 'Disputed · Frozen' },
  REVIEW_TIMEOUT: { className: 'badge badge-fsm-timeout', label: 'Review Timeout' },
  REFUNDED: { className: 'badge badge-fsm-refunded', label: 'Refunded' },
  SETTLING: { className: 'badge badge-fsm-funded', label: 'Settling' },
  REFUND_PENDING: { className: 'badge badge-fsm-refunded', label: 'Refund Pending' },
};

export function getFsmBadgeMeta(status: string): { className: string; label: string } {
  return (
    FSM_BADGE_MAP[status] ?? {
      className: 'badge badge-default',
      label: status.replace(/_/g, ' '),
    }
  );
}

export function getFsmBadgeClass(status: string): string {
  return FSM_BADGE_MAP[status]?.className ?? 'badge badge-default';
}

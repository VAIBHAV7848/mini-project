import type { Role } from '@/components/layout/RoleContext';

export type LifecycleActionType =
  | 'DEPOSIT'
  | 'START_WORK'
  | 'SUBMIT_DELIVERABLE'
  | 'APPROVE_MILESTONE'
  | 'RELEASE_ESCROW'
  | 'RAISE_DISPUTE';

export interface LifecycleActionItem {
  action?: LifecycleActionType;
  href?: string;
  label: string;
  variant: 'primary' | 'secondary' | 'danger';
}

export const WAITING_STATUS_LABELS: Record<string, string> = {
  AWAITING_DEPOSIT: 'Waiting for client escrow deposit',
  PENDING: 'Queued behind preceding milestone',
  FUNDED: 'Escrow locked — ready to start work',
  IN_PROGRESS: 'Active execution in progress',
  SUBMITTED: 'Deliverable submitted — awaiting review',
  UNDER_REVIEW: 'Client reviewing deliverable evidence',
  APPROVED: 'Approved — ready to release funds',
  REVIEW_TIMEOUT: 'Review window expired — release unlocked',
  SETTLING: 'Settlement payout in flight',
  RELEASED: 'Funds released to freelancer',
  DISPUTED: 'Escrow frozen — dispute in arbitration',
  REFUND_PENDING: 'Refund reversal pending',
  REFUNDED: 'Escrow refunded to client',
};

export function getWaitingStatusLabel(status: string): string {
  return WAITING_STATUS_LABELS[status] ?? status.replace(/_/g, ' ');
}

/**
 * Returns role- and FSM-valid lifecycle actions for a single milestone,
 * matching ContractManager & /api/contracts/[id]/milestones authorization rules.
 */
export function getMilestoneLifecycleActions(
  contractStatus: string,
  milestone: { id: string; status: string; sequenceOrder: number },
  role: Role
): LifecycleActionItem[] {
  const status = milestone.status;
  const actions: LifecycleActionItem[] = [];

  if (contractStatus === 'AWAITING_DEPOSIT' && role === 'CLIENT' && milestone.sequenceOrder === 1) {
    actions.push({
      action: 'DEPOSIT',
      label: 'Deposit Escrow',
      variant: 'primary',
    });
    return actions;
  }

  if (status === 'FUNDED') {
    if (role === 'FREELANCER') {
      actions.push({ action: 'START_WORK', label: 'Start Work', variant: 'primary' });
    }
    if (role === 'CLIENT' || role === 'FREELANCER') {
      actions.push({ action: 'RAISE_DISPUTE', label: 'Dispute', variant: 'danger' });
    }
    return actions;
  }

  if (status === 'IN_PROGRESS') {
    if (role === 'FREELANCER') {
      actions.push({
        action: 'SUBMIT_DELIVERABLE',
        label: 'Submit Evidence',
        variant: 'primary',
      });
    }
    if (role === 'CLIENT' || role === 'FREELANCER') {
      actions.push({ action: 'RAISE_DISPUTE', label: 'Dispute', variant: 'danger' });
    }
    return actions;
  }

  if (status === 'SUBMITTED' || status === 'UNDER_REVIEW') {
    if (role === 'CLIENT') {
      actions.push({
        action: 'APPROVE_MILESTONE',
        label: 'Approve Work',
        variant: 'primary',
      });
    }
    if (role === 'CLIENT' || role === 'FREELANCER') {
      actions.push({ action: 'RAISE_DISPUTE', label: 'Dispute', variant: 'danger' });
    }
    return actions;
  }

  if (status === 'REVIEW_TIMEOUT') {
    if (role === 'FREELANCER') {
      actions.push({
        action: 'RELEASE_ESCROW',
        label: 'Claim Timeout Release',
        variant: 'primary',
      });
    } else if (role === 'CLIENT' || role === 'ADMIN') {
      actions.push({
        action: 'RELEASE_ESCROW',
        label: 'Release Funds',
        variant: 'primary',
      });
    }
    if (role === 'CLIENT' || role === 'FREELANCER') {
      actions.push({ action: 'RAISE_DISPUTE', label: 'Dispute', variant: 'danger' });
    }
    return actions;
  }

  if (status === 'APPROVED') {
    if (role === 'CLIENT' || role === 'ADMIN') {
      actions.push({
        action: 'RELEASE_ESCROW',
        label: 'Release Funds',
        variant: 'primary',
      });
    }
    if (role === 'CLIENT' || role === 'FREELANCER') {
      actions.push({ action: 'RAISE_DISPUTE', label: 'Dispute', variant: 'danger' });
    }
    return actions;
  }

  if (status === 'DISPUTED') {
    if (role === 'REVIEWER' || role === 'ADMIN') {
      actions.push({
        href: '/disputes',
        label: 'Open Case File',
        variant: 'secondary',
      });
    } else {
      actions.push({
        href: '/disputes',
        label: 'View Dispute',
        variant: 'secondary',
      });
    }
  }

  return actions;
}

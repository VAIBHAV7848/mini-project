export const MILESTONE_SUM_TOLERANCE = 0.01;

export interface MilestoneAmountInput {
  amount: number;
}

export interface MilestoneValidationSummary {
  totalAmount: number;
  delta: number;
  isWithinTolerance: boolean;
  allPositive: boolean;
  isBalanced: boolean;
}

/**
 * Computes sum diagnostics aligned with ContractManager's backend tolerance (<= ₹0.01)
 * and Zod's strict > 0 per-milestone check.
 */
export function validateMilestoneAmounts(
  milestones: ReadonlyArray<MilestoneAmountInput>,
  targetBidAmount: number
): MilestoneValidationSummary {
  if (milestones.length === 0) {
    return {
      totalAmount: 0,
      delta: -targetBidAmount,
      isWithinTolerance: false,
      allPositive: false,
      isBalanced: false,
    };
  }

  let totalCents = 0;
  let allPositive = true;

  for (const m of milestones) {
    const num = Number(m.amount);
    if (!Number.isFinite(num) || num <= 0) {
      allPositive = false;
    }
    totalCents += Math.round((Number.isFinite(num) ? num : 0) * 100);
  }

  const totalAmount = totalCents / 100;
  const targetCents = Math.round(Number(targetBidAmount || 0) * 100);
  const delta = (totalCents - targetCents) / 100;
  const isWithinTolerance =
    Math.abs(totalCents - targetCents) <= Math.round(MILESTONE_SUM_TOLERANCE * 100);

  return {
    totalAmount,
    delta,
    isWithinTolerance,
    allPositive,
    isBalanced: allPositive && isWithinTolerance,
  };
}

/**
 * Adjusts the final milestone so all amounts stay strictly > 0 and their total equals
 * targetBidAmount down to the exact paisa (0.01 unit). Falls back to even positive split
 * if prior milestones already consume >= targetBidAmount.
 */
export function autoBalanceMilestones<T extends MilestoneAmountInput>(
  milestones: ReadonlyArray<T>,
  targetBidAmount: number
): T[] {
  if (milestones.length === 0) return [];

  const targetPaise = Math.max(milestones.length, Math.round(Number(targetBidAmount || 0) * 100));

  if (milestones.length === 1) {
    return [{ ...milestones[0], amount: targetPaise / 100 }];
  }

  const sanitized = milestones.map((m) => {
    const val = Number(m.amount);
    return Number.isFinite(val) && val > 0 ? Math.max(1, Math.round(val * 100)) : 100;
  });

  const prefixSum = sanitized.slice(0, -1).reduce((acc, p) => acc + p, 0);
  const lastIndex = sanitized.length - 1;
  const remainingPaise = targetPaise - prefixSum;

  // If preceding milestones already leave <= 0 paise for the final milestone, rebalance proportionally
  if (remainingPaise <= 0) {
    const totalRaw = sanitized.reduce((acc, p) => acc + p, 0);
    let distributed = 0;
    return milestones.map((m, idx) => {
      if (idx === lastIndex) {
        return { ...m, amount: (targetPaise - distributed) / 100 };
      }
      const share = Math.max(
        1,
        Math.min(
          targetPaise - distributed - (sanitized.length - 1 - idx),
          Math.round((sanitized[idx] / totalRaw) * targetPaise)
        )
      );
      distributed += share;
      return { ...m, amount: share / 100 };
    });
  }

  return milestones.map((m, idx) =>
    idx === lastIndex
      ? { ...m, amount: remainingPaise / 100 }
      : { ...m, amount: sanitized[idx] / 100 }
  );
}

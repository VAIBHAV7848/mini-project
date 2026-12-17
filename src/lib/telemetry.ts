import { isIP } from 'node:net';
import prisma from '@/lib/db';

const FALLBACK_HASHES = [
  '0x9f7a..3c2e',
  '0x4d12..8b91',
  '0xe28f..65a4',
  '0x7c30..19f8',
] as const;

export const TELEMETRY_TTL_MS = 15_000;
const TELEMETRY_ERROR_COOLDOWN_MS = 5_000;
const TELEMETRY_QUERY_TIMEOUT_MS = 4_000;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 60;
const RATE_LIMIT_MAX_BUCKETS = 1024;

export type FsmTone = 'emerald' | 'amber' | 'cyan';

export interface FsmTelemetryFrame {
  label: string;
  tone: FsmTone;
  count: number;
}

export interface ProtocolTelemetrySnapshot {
  fsmState: string;
  fsmTone: FsmTone;
  frames: FsmTelemetryFrame[];
  hashes: string[];
  dbLatencyMs: number;
  source: 'database' | 'fallback';
  checkedAt: string;
}

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const FSM_TONE_BY_STATE: Record<string, FsmTone> = {
  LOCKED: 'emerald',
  IN_REVIEW: 'amber',
  VERIFIED: 'emerald',
};

let cachedSnapshot: ProtocolTelemetrySnapshot | null = null;
let cacheExpiresAt = 0;
let cooldownUntil = 0;
let inFlightRefresh: Promise<ProtocolTelemetrySnapshot> | null = null;
const rateLimitBuckets = new Map<string, RateLimitBucket>();

function normalizeIpCandidate(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().replace(/^::ffff:/i, '');
  return isIP(trimmed) ? trimmed : null;
}

/**
 * Extracts caller IP cleanly, respecting verified edge headers first when deployed behind a proxy
 * and validating IP syntax to avoid arbitrary key rotation.
 */
export function extractTelemetryClientIp(headers: Headers): string {
  if (process.env.VERCEL === '1') {
    const vercelIp = normalizeIpCandidate(headers.get('x-vercel-forwarded-for')?.split(',')[0]);
    if (vercelIp) return vercelIp;
  }

  const trustedHeader = process.env.TRUSTED_IP_HEADER?.trim().toLowerCase();
  if (trustedHeader) {
    const trustedIp = normalizeIpCandidate(headers.get(trustedHeader)?.split(',')[0]);
    if (trustedIp) return trustedIp;
  }

  const realIp = normalizeIpCandidate(headers.get('x-real-ip'));
  if (realIp) return realIp;

  const forwarded = headers.get('x-forwarded-for');
  if (forwarded) {
    const hops = forwarded.split(',').map((part) => part.trim()).filter(Boolean);
    for (let i = hops.length - 1; i >= 0; i -= 1) {
      const valid = normalizeIpCandidate(hops[i]);
      if (valid) return valid;
    }
  }

  return 'local';
}

export function checkTelemetryRateLimit(
  clientKey: string,
  now = Date.now()
): { allowed: boolean; retryAfterSec: number } {
  const existing = rateLimitBuckets.get(clientKey);
  if (existing) {
    if (existing.resetAt <= now) {
      rateLimitBuckets.delete(clientKey);
    } else if (existing.count >= RATE_LIMIT_MAX_REQUESTS) {
      return {
        allowed: false,
        retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
      };
    } else {
      existing.count += 1;
      return { allowed: true, retryAfterSec: 0 };
    }
  }

  if (rateLimitBuckets.size >= RATE_LIMIT_MAX_BUCKETS) {
    for (const [key, bucket] of rateLimitBuckets.entries()) {
      if (bucket.resetAt <= now) {
        rateLimitBuckets.delete(key);
      }
    }
    // Never evict unexpired blocked buckets; reject overflow bursts safely
    if (rateLimitBuckets.size >= RATE_LIMIT_MAX_BUCKETS) {
      return { allowed: false, retryAfterSec: 5 };
    }
  }

  rateLimitBuckets.set(clientKey, {
    count: 1,
    resetAt: now + RATE_LIMIT_WINDOW_MS,
  });
  return { allowed: true, retryAfterSec: 0 };
}

function formatShortHash(rawHash: string): string {
  const clean = rawHash.replace(/^0x/i, '').toLowerCase();
  if (clean.length < 8) {
    return FALLBACK_HASHES[0];
  }
  return `0x${clean.slice(0, 4)}..${clean.slice(-4)}`;
}

async function computeFreshTelemetry(): Promise<ProtocolTelemetrySnapshot> {
  const startedAt = performance.now();

  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error('Telemetry query timeout')), TELEMETRY_QUERY_TIMEOUT_MS);
  });

  const queryPromise = Promise.all([
    prisma.auditLog.findMany({
      orderBy: { timestamp: 'desc' },
      take: 6,
      select: { verificationHash: true },
    }),
    prisma.contract.count(),
    prisma.milestone.groupBy({
      by: ['status'],
      _count: { _all: true },
    }),
  ]);

  let recentLogs: Array<{ verificationHash: string }>;
  let contractCount: number;
  let milestoneGroups: Array<{ status: string; _count: { _all: number } }>;

  try {
    [recentLogs, contractCount, milestoneGroups] = await Promise.race([
      queryPromise,
      timeoutPromise,
    ]);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }

  const rawDurationMs = performance.now() - startedAt;
  const dbLatencyMs = Math.max(0.1, Math.round(rawDurationMs * 10) / 10);

  let lockedCount = 0;
  let reviewCount = 0;
  let releasedCount = 0;

  for (const row of milestoneGroups) {
    const count = row._count._all;
    if (row.status === 'FUNDED' || row.status === 'IN_PROGRESS') {
      lockedCount += count;
    } else if (
      row.status === 'SUBMITTED' ||
      row.status === 'UNDER_REVIEW' ||
      row.status === 'REVIEW_TIMEOUT' ||
      row.status === 'DISPUTED'
    ) {
      reviewCount += count;
    } else if (row.status === 'APPROVED' || row.status === 'SETTLING' || row.status === 'RELEASED') {
      releasedCount += count;
    }
  }

  const hashesFromDb = recentLogs
    .map((entry) => formatShortHash(entry.verificationHash))
    .filter((value, index, self) => self.indexOf(value) === index);

  const hashes = hashesFromDb.length > 0 ? hashesFromDb : [...FALLBACK_HASHES];

  const frames: FsmTelemetryFrame[] = [
    {
      label: lockedCount > 0 ? `LOCKED:${lockedCount}` : 'LOCKED',
      tone: 'emerald',
      count: lockedCount,
    },
    {
      label: reviewCount > 0 ? `REVIEW:${reviewCount}` : 'ESCROW_SYNC',
      tone: reviewCount > 0 ? 'amber' : 'cyan',
      count: reviewCount,
    },
    {
      label: releasedCount > 0 ? `SETTLED:${releasedCount}` : `ESCROWS:${contractCount}`,
      tone: 'emerald',
      count: releasedCount > 0 ? releasedCount : contractCount,
    },
  ];

  const primaryFsmState =
    lockedCount > 0
      ? 'LOCKED'
      : reviewCount > 0
        ? 'IN_REVIEW'
        : releasedCount > 0
          ? 'VERIFIED'
          : 'LOCKED';
  const primaryTone = FSM_TONE_BY_STATE[primaryFsmState] ?? 'emerald';

  return {
    fsmState: primaryFsmState,
    fsmTone: primaryTone,
    frames,
    hashes,
    dbLatencyMs,
    source: 'database',
    checkedAt: new Date().toISOString(),
  };
}

export async function getProtocolTelemetrySnapshot(now = Date.now()): Promise<{
  snapshot: ProtocolTelemetrySnapshot;
  remainingTtlSec: number;
}> {
  if (cachedSnapshot && now < cacheExpiresAt) {
    return {
      snapshot: cachedSnapshot,
      remainingTtlSec: Math.max(1, Math.floor((cacheExpiresAt - now) / 1000)),
    };
  }

  if (now < cooldownUntil) {
    if (cachedSnapshot) {
      return { snapshot: cachedSnapshot, remainingTtlSec: 5 };
    }
    throw new Error('Telemetry cooldown active');
  }

  if (!inFlightRefresh) {
    inFlightRefresh = computeFreshTelemetry()
      .then((snapshot) => {
        cachedSnapshot = snapshot;
        cacheExpiresAt = Date.now() + TELEMETRY_TTL_MS;
        cooldownUntil = 0;
        return snapshot;
      })
      .catch((err) => {
        cooldownUntil = Date.now() + TELEMETRY_ERROR_COOLDOWN_MS;
        throw err;
      })
      .finally(() => {
        inFlightRefresh = null;
      });
  }

  const snapshot = await inFlightRefresh;
  return {
    snapshot,
    remainingTtlSec: Math.max(1, Math.floor((cacheExpiresAt - Date.now()) / 1000)),
  };
}

/**
 * Resets cached snapshots and IP rate limits (intended for automated tests).
 */
export function resetTelemetryCacheForTests(): void {
  cachedSnapshot = null;
  cacheExpiresAt = 0;
  cooldownUntil = 0;
  inFlightRefresh = null;
  rateLimitBuckets.clear();
}

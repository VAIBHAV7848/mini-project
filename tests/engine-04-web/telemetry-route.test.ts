import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET as telemetryHandler } from '@/app/api/telemetry/route';
import { resetTelemetryCacheForTests } from '@/lib/telemetry';
import prisma from '@/lib/db';
import { middleware } from '@/middleware';

describe('Engine 04 (Web) — Public Protocol Telemetry API', () => {
  beforeEach(() => {
    resetTelemetryCacheForTests();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('allows unauthenticated access to /api/telemetry and /assets/ video in middleware while protecting /admin assets', async () => {
    const telemetryRes = await middleware(new NextRequest('http://localhost:3000/api/telemetry'));
    expect(telemetryRes.status).toBe(200);
    expect(telemetryRes.headers.get('location')).toBeNull();

    const videoRes = await middleware(new NextRequest('http://localhost:3000/assets/desktop-header.webm'));
    expect(videoRes.status).toBe(200);
    expect(videoRes.headers.get('location')).toBeNull();

    const protectedRes = await middleware(new NextRequest('http://localhost:3000/admin/leak.js'));
    expect(protectedRes.status).toBe(307);
    expect(protectedRes.headers.get('location')).toContain('/login');
  });

  it('returns server-truncated hashes, EscrowStatus-aligned FSM frames, singleflight coalescing, and TTL cache hit', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-25T10:00:00Z'));

    let resolveLogs!: (value: unknown) => void;
    const delayedLogs = new Promise((resolve) => {
      resolveLogs = resolve;
    });

    const findManySpy = vi
      .spyOn(prisma.auditLog, 'findMany')
      .mockImplementation(() => delayedLogs as never);
    vi.spyOn(prisma.contract, 'count').mockResolvedValue(4);
    vi.spyOn(prisma.milestone, 'groupBy').mockResolvedValue([
      { status: 'IN_PROGRESS', _count: { _all: 3 } },
      { status: 'SUBMITTED', _count: { _all: 2 } },
      { status: 'RELEASED', _count: { _all: 5 } },
    ] as never);

    // Concurrent calls share one singleflight refresh
    const p1 = telemetryHandler(
      new NextRequest('http://localhost:3000/api/telemetry', {
        headers: { 'x-real-ip': '203.0.113.10' },
      })
    );
    const p2 = telemetryHandler(
      new NextRequest('http://localhost:3000/api/telemetry', {
        headers: { 'x-real-ip': '203.0.113.11' },
      })
    );

    resolveLogs([
      {
        verificationHash: 'abcdef1234567890abcdef1234567890abcdef1234567890abcdef1298765432',
      },
    ]);

    const [res1, res2] = await Promise.all([p1, p2]);
    const json = await res1.json();

    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);
    expect(findManySpy).toHaveBeenCalledTimes(1);
    expect(findManySpy).toHaveBeenCalledWith({
      orderBy: { timestamp: 'desc' },
      take: 6,
      select: { verificationHash: true },
    });
    expect(json.success).toBe(true);
    expect(json.data.hashes).toEqual(['0xabcd..5432']);
    expect(json.data.hashes[0]).not.toContain('abcdef1234567890');
    expect(json.data.fsmState).toBe('LOCKED');
    expect(json.data.fsmTone).toBe('emerald');
    expect(json.data.frames.map((f: { label: string }) => f.label)).toEqual([
      'LOCKED:3',
      'REVIEW:2',
      'SETTLED:5',
    ]);

    // Sequential call within 15s TTL must hit cache without querying DB again
    vi.advanceTimersByTime(5_000);
    const cachedRes = await telemetryHandler(
      new NextRequest('http://localhost:3000/api/telemetry', {
        headers: { 'x-real-ip': '203.0.113.12' },
      })
    );
    expect(cachedRes.status).toBe(200);
    expect(findManySpy).toHaveBeenCalledTimes(1);

    // After 15s TTL expiration, next request refreshes from DB
    vi.advanceTimersByTime(11_000);
    const refreshedRes = await telemetryHandler(
      new NextRequest('http://localhost:3000/api/telemetry', {
        headers: { 'x-real-ip': '203.0.113.13' },
      })
    );
    expect(refreshedRes.status).toBe(200);
    expect(findManySpy).toHaveBeenCalledTimes(2);
  });

  it('sanitizes database failures into 503 TELEMETRY_UNAVAILABLE with cooldown backoff', async () => {
    vi.spyOn(prisma.auditLog, 'findMany').mockRejectedValueOnce(
      new Error('SQLITE_BUSY: database is locked')
    );
    vi.spyOn(prisma.contract, 'count').mockResolvedValueOnce(0);
    vi.spyOn(prisma.milestone, 'groupBy').mockResolvedValueOnce([] as never);

    const res = await telemetryHandler(
      new NextRequest('http://localhost:3000/api/telemetry', {
        headers: { 'x-real-ip': '203.0.113.20' },
      })
    );
    const json = await res.json();

    expect(res.status).toBe(503);
    expect(res.headers.get('retry-after')).toBe('5');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(json.success).toBe(false);
    expect(json.error.code).toBe('TELEMETRY_UNAVAILABLE');
    expect(JSON.stringify(json)).not.toContain('SQLITE_BUSY');
  });

  it('uses rightmost x-forwarded-for hop and enforces per-IP rate limiting', async () => {
    vi.spyOn(prisma.auditLog, 'findMany').mockResolvedValue([] as never);
    vi.spyOn(prisma.contract, 'count').mockResolvedValue(0);
    vi.spyOn(prisma.milestone, 'groupBy').mockResolvedValue([] as never);

    for (let i = 0; i < 60; i++) {
      const okRes = await telemetryHandler(
        new NextRequest('http://localhost:3000/api/telemetry', {
          headers: { 'x-forwarded-for': `10.0.0.${i}, 198.51.100.77` },
        })
      );
      expect(okRes.status).toBe(200);
    }

    const blockedRes = await telemetryHandler(
      new NextRequest('http://localhost:3000/api/telemetry', {
        headers: { 'x-forwarded-for': '10.0.99.99, 198.51.100.77' },
      })
    );
    expect(blockedRes.status).toBe(429);
    expect(blockedRes.headers.get('retry-after')).toBeTruthy();
    expect(blockedRes.headers.get('cache-control')).toBe('no-store');
  });
});

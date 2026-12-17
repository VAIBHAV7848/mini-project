import { NextRequest, NextResponse } from 'next/server';
import { formatSuccessResponse } from '@/lib/errors';
import {
  checkTelemetryRateLimit,
  extractTelemetryClientIp,
  getProtocolTelemetrySnapshot,
} from '@/lib/telemetry';

export const dynamic = 'force-dynamic';

/**
 * Public aggregate protocol telemetry endpoint.
 * Strictly read-only, server-cached, rate-limited, and zero-PII.
 */
export async function GET(request: NextRequest) {
  try {
    const now = Date.now();
    const clientIp = extractTelemetryClientIp(request.headers);
    const limit = checkTelemetryRateLimit(clientIp, now);

    if (!limit.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'RATE_LIMITED',
            message: 'Telemetry polling rate limit exceeded. Please retry shortly.',
          },
          meta: {
            timestamp: new Date().toISOString(),
            requestId: 'req-system',
          },
        },
        {
          status: 429,
          headers: {
            'Retry-After': String(limit.retryAfterSec),
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
          },
        }
      );
    }

    const { snapshot, remainingTtlSec } = await getProtocolTelemetrySnapshot(now);
    return NextResponse.json(formatSuccessResponse(snapshot), {
      status: 200,
      headers: {
        'Cache-Control': `public, s-maxage=${remainingTtlSec}, stale-while-revalidate=15`,
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'TELEMETRY_UNAVAILABLE',
          message: 'Telemetry temporarily unavailable.',
        },
        meta: {
          timestamp: new Date().toISOString(),
          requestId: 'req-system',
        },
      },
      {
        status: 503,
        headers: {
          'Retry-After': '5',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      }
    );
  }
}

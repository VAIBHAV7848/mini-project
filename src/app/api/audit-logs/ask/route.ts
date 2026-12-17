import { NextResponse } from 'next/server';
import { z } from 'zod';
import { SessionService } from '@/core/engine-04-web/session';
import { RbacEnforcer } from '@/core/engine-04-web/rbac';
import { RagAuditCopilot } from '@/core/engine-02-dsa-se/rag-audit-copilot';
import { formatSuccessResponse, formatErrorResponse, AuthenticationError } from '@/lib/errors';

const askAuditSchema = z.object({
  question: z.string().trim().min(4).max(500),
});

export async function POST(request: Request) {
  try {
    const session = await SessionService.getSessionFromHeaders(request.headers);
    if (!session) {
      throw new AuthenticationError('Authentication required.');
    }
    RbacEnforcer.enforceRole(session, ['ADMIN', 'REVIEWER']);

    const body = await request.json();
    const validated = askAuditSchema.parse(body);

    const result = await RagAuditCopilot.answerQuestion(validated.question, session);

    return NextResponse.json(formatSuccessResponse(result));
  } catch (error) {
    const err = formatErrorResponse(error);
    return NextResponse.json(err.body, { status: err.status });
  }
}

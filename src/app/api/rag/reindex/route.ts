import { NextResponse } from 'next/server';
import { SessionService } from '@/core/engine-04-web/session';
import { RbacEnforcer } from '@/core/engine-04-web/rbac';
import { RagIndexer } from '@/core/engine-02-dsa-se/rag-indexer';
import { formatSuccessResponse, formatErrorResponse, AuthenticationError } from '@/lib/errors';

export async function POST(request: Request) {
  try {
    const session = await SessionService.getSessionFromHeaders(request.headers);
    if (!session) {
      throw new AuthenticationError('Authentication required.');
    }
    RbacEnforcer.enforceRole(session, ['ADMIN']);

    const stats = await RagIndexer.syncAllFromDatabase();

    return NextResponse.json(
      formatSuccessResponse({
        message: 'RAG KnowledgeChunk vector index synchronized successfully.',
        ...stats,
      })
    );
  } catch (error) {
    const err = formatErrorResponse(error);
    return NextResponse.json(err.body, { status: err.status });
  }
}

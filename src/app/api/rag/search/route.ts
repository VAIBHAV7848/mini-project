import { NextResponse } from 'next/server';
import { z } from 'zod';
import { SessionService } from '@/core/engine-04-web/session';
import { HybridRagRetriever } from '@/core/engine-02-dsa-se/rag-retriever';
import { RagSourceType } from '@/core/engine-02-dsa-se/rag-indexer';
import { formatSuccessResponse, formatErrorResponse } from '@/lib/errors';

const ragSearchSchema = z.object({
  query: z.string().trim().min(2).max(1000),
  sourceTypes: z
    .array(
      z.enum([
        'CORPUS',
        'PROJECT',
        'GIG',
        'CONTRACT',
        'DELIVERABLE',
        'DISPUTE',
        'TRANSCRIPT',
        'AUDIT',
      ])
    )
    .optional(),
  topK: z.number().int().min(1).max(25).optional().default(6),
});

export async function POST(request: Request) {
  try {
    const session = await SessionService.getSessionFromHeaders(request.headers);
    const body = await request.json();
    const validated = ragSearchSchema.parse(body);

    const results = await HybridRagRetriever.search(validated.query, {
      session,
      sourceTypes: validated.sourceTypes as RagSourceType[] | undefined,
      topK: validated.topK,
    });

    return NextResponse.json(
      formatSuccessResponse({
        query: validated.query,
        scopedRole: session?.role ?? 'ANONYMOUS',
        totalResults: results.length,
        results: results.map((r) => ({
          id: r.id,
          sourceType: r.sourceType,
          sourceId: r.sourceId,
          title: r.title,
          snippet: r.content.slice(0, 360),
          visibility: r.visibility,
          denseScore: r.denseScore,
          lexicalScore: r.lexicalScore,
          hybridScore: r.hybridScore,
          matchedTokens: r.matchedTokens,
          metadata: r.metadata,
        })),
      })
    );
  } catch (error) {
    const err = formatErrorResponse(error);
    return NextResponse.json(err.body, { status: err.status });
  }
}

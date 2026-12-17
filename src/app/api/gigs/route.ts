import { NextResponse } from 'next/server';
import prisma from '@/lib/db';
import { createGigSchema } from '@/lib/validation';
import { SessionService } from '@/core/engine-04-web/session';
import { RbacEnforcer } from '@/core/engine-04-web/rbac';
import { globalAuditLogger } from '@/core/engine-03-dbms/audit-logger';
import { RagIndexer } from '@/core/engine-02-dsa-se/rag-indexer';
import { HybridRagRetriever } from '@/core/engine-02-dsa-se/rag-retriever';
import { formatSuccessResponse, formatErrorResponse, AuthenticationError } from '@/lib/errors';

function parseTiers(rawTiers: unknown) {
  if (typeof rawTiers === 'string') {
    try {
      const parsed = JSON.parse(rawTiers);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return Array.isArray(rawTiers) ? rawTiers : [];
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url, 'http://localhost');
    const category = searchParams.get('category')?.trim();
    const search = searchParams.get('search')?.trim();
    const mode = searchParams.get('mode')?.trim();
    const parsedPage = parseInt(searchParams.get('page') || '1', 10);
    const parsedLimit = parseInt(searchParams.get('limit') || '10', 10);
    const page = Number.isInteger(parsedPage) && parsedPage >= 1 ? parsedPage : 1;
    const limit = Number.isInteger(parsedLimit) && parsedLimit >= 1 ? Math.min(100, parsedLimit) : 10;
    const skip = (page - 1) * limit;

    if (mode === 'semantic' && search) {
      try {
        const indexedCount = await prisma.knowledgeChunk.count({
          where: { sourceType: 'GIG' },
        });
        if (indexedCount === 0) {
          const allGigs = await prisma.gig.findMany({ select: { id: true }, take: 100 });
          for (const g of allGigs) {
            await RagIndexer.indexGig(g.id);
          }
        }
      } catch {
        // Non-fatal fallback
      }

      const hits = await HybridRagRetriever.search(search, {
        session: null,
        sourceTypes: ['GIG'],
        topK: 100,
        minScore: 0.2,
      });

      const hitByGigId = new Map(hits.map((h) => [h.sourceId, h]));
      const rankedIds = hits.map((h) => h.sourceId);

      if (rankedIds.length === 0) {
        return NextResponse.json(
          formatSuccessResponse({
            items: [],
            searchMode: 'semantic',
            pagination: {
              total: 0,
              page,
              limit,
              totalPages: 1,
            },
          })
        );
      }

      const whereSemantic: Record<string, unknown> = {
        id: { in: rankedIds },
      };
      if (category && category !== 'all') {
        whereSemantic.category = category;
      }

      const candidateGigs = await prisma.gig.findMany({
        where: whereSemantic,
        include: {
          freelancer: {
            select: { id: true, name: true, devScore: true, githubProfile: true },
          },
          _count: {
            select: { orders: true },
          },
        },
      });

      const orderedGigs = candidateGigs
        .map((g) => {
          const hit = hitByGigId.get(g.id);
          return {
            ...g,
            tiers: parseTiers(g.tiers),
            semanticScore: hit ? hit.hybridScore : 0,
            matchedTokens: hit ? hit.matchedTokens : [],
          };
        })
        .sort((a, b) => b.semanticScore - a.semanticScore);

      const total = orderedGigs.length;
      const paged = orderedGigs.slice(skip, skip + limit);

      return NextResponse.json(
        formatSuccessResponse({
          items: paged,
          searchMode: 'semantic',
          pagination: {
            total,
            page,
            limit,
            totalPages: Math.max(1, Math.ceil(total / limit)),
          },
        })
      );
    }

    const where: Record<string, unknown> = {};
    if (category && category !== 'all') {
      where.category = category;
    }
    if (search) {
      where.OR = [
        { title: { contains: search } },
        { description: { contains: search } },
      ];
    }

    const [gigs, total] = await Promise.all([
      prisma.gig.findMany({
        where,
        include: {
          freelancer: {
            select: { id: true, name: true, devScore: true, githubProfile: true },
          },
          _count: {
            select: { orders: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.gig.count({ where }),
    ]);

    const formattedGigs = gigs.map((g) => ({
      ...g,
      tiers: parseTiers(g.tiers),
    }));

    return NextResponse.json(
      formatSuccessResponse({
        items: formattedGigs,
        searchMode: 'keyword',
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
      })
    );
  } catch (error) {
    const err = formatErrorResponse(error);
    return NextResponse.json(err.body, { status: err.status });
  }
}

export async function POST(request: Request) {
  try {
    const session = await SessionService.getSessionFromHeaders(request.headers);
    if (!session) {
      throw new AuthenticationError('Authentication required.');
    }
    RbacEnforcer.enforceRole(session, ['FREELANCER', 'ADMIN']);

    const body = await request.json();
    const validated = createGigSchema.parse(body);

    const gig = await prisma.gig.create({
      data: {
        freelancerId: session.userId,
        title: validated.title,
        description: validated.description,
        category: validated.category,
        tiers: JSON.stringify(validated.tiers),
      },
      include: {
        freelancer: {
          select: { id: true, name: true, devScore: true },
        },
      },
    });

    await globalAuditLogger.logAction({
      actorId: session.userId,
      entityName: 'Gig',
      entityId: gig.id,
      action: 'CREATE_GIG',
      previousState: null,
      newState: 'ACTIVE',
    });

    try {
      await RagIndexer.indexGig(gig.id);
    } catch {
      // Non-fatal RAG indexing hook
    }

    return NextResponse.json(
      formatSuccessResponse({
        ...gig,
        tiers: validated.tiers,
      }),
      { status: 201 }
    );
  } catch (error) {
    const err = formatErrorResponse(error);
    return NextResponse.json(err.body, { status: err.status });
  }
}

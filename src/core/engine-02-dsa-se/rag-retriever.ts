/**
 * Engine 02 (DSA & SE) — Hybrid RBAC-Scoped RAG Retriever
 *
 * Combines dense cosine similarity (from persisted KnowledgeChunk embeddings) with
 * lexical TF-IDF token matching via Reciprocal Rank Fusion (RRF), strictly scoped by
 * caller RBAC session permissions BEFORE any retrieved context reaches an LLM.
 */

import prisma from '@/lib/db';
import { SessionContext } from '@/types';
import { cosineSimilarity, embedSingleText, parseEmbeddingJson } from '@/lib/embeddings';
import {
  MILESTONE_KNOWLEDGE_CORPUS,
  tokenizeText,
  VectorSpaceRetriever,
} from './rag-knowledge-base';
import { RagIndexer, RagSourceType } from './rag-indexer';

export interface HybridRetrievalOptions {
  session?: SessionContext | null;
  sourceTypes?: RagSourceType[];
  sourceId?: string;
  excludeCategories?: string[];
  topK?: number;
  minScore?: number;
  deduplicateSources?: boolean;
  includePrecedentsOnly?: boolean;
}

export interface HybridRetrievedChunk {
  id: string;
  sourceType: RagSourceType;
  sourceId: string;
  chunkIndex: number;
  title: string;
  content: string;
  metadata: Record<string, unknown>;
  visibility: string;
  denseScore: number;
  lexicalScore: number;
  hybridScore: number;
  matchedTokens: string[];
}

function isKnowledgeStoreAvailable(): boolean {
  return Boolean(
    prisma &&
      (prisma as unknown as { knowledgeChunk?: { findMany?: unknown } }).knowledgeChunk &&
      typeof (prisma as unknown as { knowledgeChunk?: { findMany?: unknown } }).knowledgeChunk?.findMany === 'function'
  );
}

export function buildRbacVisibilityWhere(session?: SessionContext | null): Record<string, unknown> {
  if (!session) {
    return { visibility: 'PUBLIC' };
  }
  if (session.role === 'ADMIN' || session.role === 'REVIEWER') {
    return { visibility: { in: ['PUBLIC', 'PARTICIPANTS', 'ADMIN_ONLY'] } };
  }
  return {
    OR: [
      { visibility: 'PUBLIC' },
      { visibility: 'PARTICIPANTS', clientId: session.userId },
      { visibility: 'PARTICIPANTS', freelancerId: session.userId },
    ],
  };
}

function parseMetadata(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export class HybridRagRetriever {
  /**
   * Executes RBAC-scoped hybrid retrieval (Dense Vector Cosine + Lexical TF-IDF + RRF).
   */
  static async search(
    query: string,
    options: HybridRetrievalOptions = {}
  ): Promise<HybridRetrievedChunk[]> {
    const topK = Math.max(1, options.topK ?? 5);
    const sourceTypes = options.sourceTypes;
    const excludeCategories = new Set(options.excludeCategories || []);

    if (!isKnowledgeStoreAvailable()) {
      return this.fallbackInMemorySearch(query, topK, excludeCategories);
    }

    // Ensure static corpus chunks are present when CORPUS is requested
    const wantsCorpus = !sourceTypes || sourceTypes.includes('CORPUS');
    if (wantsCorpus) {
      try {
        const corpusCount = await prisma.knowledgeChunk.count({
          where: { sourceType: 'CORPUS' },
        });
        if (corpusCount === 0) {
          await RagIndexer.indexStaticCorpus();
        }
      } catch {
        // Non-fatal in mocked environments
      }
    }

    const visibilityWhere = buildRbacVisibilityWhere(options.session);
    const where: Record<string, unknown> = { ...visibilityWhere };
    if (sourceTypes && sourceTypes.length > 0) {
      where.sourceType = { in: sourceTypes };
    }
    if (options.sourceId) {
      where.sourceId = options.sourceId;
    }

    let rows: Array<{
      id: string;
      sourceType: string;
      sourceId: string;
      chunkIndex: number;
      title: string;
      content: string;
      metadata: string;
      visibility: string;
      embeddingJson: string;
    }> = [];

    try {
      rows = await prisma.knowledgeChunk.findMany({
        where,
        take: 400,
        orderBy: { updatedAt: 'desc' },
      });
    } catch {
      return wantsCorpus ? this.fallbackInMemorySearch(query, topK, excludeCategories) : [];
    }

    if (rows.length === 0) {
      return wantsCorpus ? this.fallbackInMemorySearch(query, topK, excludeCategories) : [];
    }

    const filteredRows = rows
      .map((row) => ({
        row,
        metadata: parseMetadata(row.metadata),
      }))
      .filter(({ metadata }) => {
        const cat = typeof metadata.category === 'string' ? metadata.category : '';
        if (cat && excludeCategories.has(cat)) return false;
        if (options.includePrecedentsOnly && metadata.isPrecedent !== true) return false;
        return true;
      });

    if (filteredRows.length === 0) {
      return [];
    }

    const { embedding: queryVec } = await embedSingleText(query);
    const queryTokens = tokenizeText(query);
    const queryTokenSet = new Set(queryTokens);

    // Compute document frequencies across candidate chunks for IDF-weighted lexical scoring
    const docFreq = new Map<string, number>();
    const rowTokensList = filteredRows.map(({ row }) => {
      const tokens = tokenizeText(`${row.title} ${row.content}`);
      const unique = new Set(tokens);
      for (const tok of unique) {
        docFreq.set(tok, (docFreq.get(tok) || 0) + 1);
      }
      return tokens;
    });

    const totalDocs = filteredRows.length;
    const scored = filteredRows.map(({ row, metadata }, idx) => {
      const chunkVec = parseEmbeddingJson(row.embeddingJson);
      const denseScore = cosineSimilarity(queryVec, chunkVec);

      const docTokens = rowTokensList[idx];
      const matchedTokens: string[] = [];
      let lexicalNumerator = 0;
      let lexicalNorm = 0;

      if (queryTokenSet.size > 0 && docTokens.length > 0) {
        const docTf = new Map<string, number>();
        for (const t of docTokens) {
          docTf.set(t, (docTf.get(t) || 0) + 1);
        }

        for (const qt of queryTokenSet) {
          const tf = (docTf.get(qt) || 0) / docTokens.length;
          const df = docFreq.get(qt) || 1;
          const idf = Math.log(1 + totalDocs / df);
          lexicalNorm += idf;
          if (tf > 0) {
            matchedTokens.push(qt);
            lexicalNumerator += Math.min(1, tf * 12) * idf;
          }
        }
      }

      const lexicalScore =
        lexicalNorm > 0 ? Math.min(1, Number((lexicalNumerator / lexicalNorm).toFixed(4))) : 0;

      return {
        id: row.id,
        sourceType: row.sourceType as RagSourceType,
        sourceId: row.sourceId,
        chunkIndex: row.chunkIndex,
        title: row.title,
        content: row.content,
        metadata,
        visibility: row.visibility,
        denseScore,
        lexicalScore,
        hybridScore: 0,
        matchedTokens,
      };
    });

    // Filter out pure zero-signal or random-hash noise chunks when no lexical match exists
    const nonZeroScored = scored.filter(
      (item) => item.lexicalScore > 0 || item.denseScore >= 0.16
    );
    if (nonZeroScored.length === 0) {
      return [];
    }

    // Reciprocal Rank Fusion (RRF) only over chunks with meaningful dense or lexical signal
    const denseRanked = [...nonZeroScored]
      .filter((i) => i.denseScore >= 0.16)
      .sort((a, b) => b.denseScore - a.denseScore);
    const lexicalRanked = [...nonZeroScored]
      .filter((i) => i.lexicalScore > 0)
      .sort((a, b) => b.lexicalScore - a.lexicalScore);
    const denseRankMap = new Map<string, number>();
    const lexicalRankMap = new Map<string, number>();
    denseRanked.forEach((item, i) => denseRankMap.set(item.id, i + 1));
    lexicalRanked.forEach((item, i) => lexicalRankMap.set(item.id, i + 1));

    const maxPossibleRrf = 2 / 61;
    for (const item of nonZeroScored) {
      const rDense = denseRankMap.get(item.id);
      const rLex = lexicalRankMap.get(item.id);
      const rrf =
        (rDense ? 1 / (60 + rDense) : 0) +
        (rLex ? 1 / (60 + rLex) : 0);
      const rrfNorm = rrf / maxPossibleRrf;
      const combined = 0.55 * item.denseScore + 0.3 * item.lexicalScore + 0.15 * rrfNorm;
      item.hybridScore = Math.min(1, Number(combined.toFixed(4)));
    }

    nonZeroScored.sort((a, b) => b.hybridScore - a.hybridScore);

    let results = nonZeroScored;
    if (options.deduplicateSources !== false) {
      const seenSources = new Set<string>();
      results = nonZeroScored.filter((item) => {
        const key = `${item.sourceType}:${item.sourceId}`;
        if (seenSources.has(key)) return false;
        seenSources.add(key);
        return true;
      });
    }

    const minScore = options.minScore ?? 0;
    if (minScore > 0) {
      results = results.filter((r) => r.hybridScore >= minScore);
    }

    return results.slice(0, topK);
  }

  private static fallbackInMemorySearch(
    query: string,
    topK: number,
    excludeCategories: Set<string>
  ): HybridRetrievedChunk[] {
    const retriever = new VectorSpaceRetriever(MILESTONE_KNOWLEDGE_CORPUS);
    const hits = retriever.search(query, topK, {
      excludeCategories: Array.from(excludeCategories) as Array<
        (typeof MILESTONE_KNOWLEDGE_CORPUS)[number]['category']
      >,
    });

    return hits.map((hit) => ({
      id: `mem-${hit.document.id}`,
      sourceType: 'CORPUS',
      sourceId: hit.document.id,
      chunkIndex: 0,
      title: hit.document.title,
      content: hit.document.summary,
      metadata: {
        category: hit.document.category,
        tags: hit.document.tags,
        suggestedMilestones: hit.document.suggestedMilestones || [],
        legalClauses: hit.document.legalClauses || [],
      },
      visibility: 'PUBLIC',
      denseScore: hit.similarityScore,
      lexicalScore: hit.similarityScore,
      hybridScore: hit.similarityScore,
      matchedTokens: hit.matchedTokens,
    }));
  }
}

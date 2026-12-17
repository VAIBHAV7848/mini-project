/**
 * Engine 02 (DSA & SE) — Persistent RAG Knowledge Indexer
 *
 * Incrementally chunks, PII-redacts, SHA-256 deduplicates, embeds, and stores
 * platform entities (corpus templates, projects, gigs, contracts, deliverables,
 * disputes, and audit records) into Prisma's KnowledgeChunk table.
 */

import prisma from '@/lib/db';
import { embedTexts, getActiveEmbeddingProviderName } from '@/lib/embeddings';
import { MILESTONE_KNOWLEDGE_CORPUS } from './rag-knowledge-base';
import { chunkText, computeContentHash, redactPii } from './rag-chunker';

export type RagSourceType =
  | 'CORPUS'
  | 'PROJECT'
  | 'GIG'
  | 'CONTRACT'
  | 'DELIVERABLE'
  | 'DISPUTE'
  | 'TRANSCRIPT'
  | 'AUDIT';

export type RagVisibility = 'PUBLIC' | 'PARTICIPANTS' | 'ADMIN_ONLY';

export interface UpsertRagDocumentInput {
  sourceType: RagSourceType;
  sourceId: string;
  title: string;
  text: string;
  metadata?: Record<string, unknown>;
  visibility: RagVisibility;
  clientId?: string | null;
  freelancerId?: string | null;
  redact?: boolean;
  maxChars?: number;
}

function isKnowledgeStoreAvailable(): boolean {
  return Boolean(
    prisma &&
      (prisma as unknown as { knowledgeChunk?: { findMany?: unknown } }).knowledgeChunk &&
      typeof (prisma as unknown as { knowledgeChunk?: { findMany?: unknown } }).knowledgeChunk?.findMany === 'function'
  );
}

function safeParseArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map((v) => String(v)) : [];
  } catch {
    return raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
}

export class RagIndexer {
  /**
   * Incrementally chunks and indexes a single logical document using SHA-256 content hashes.
   * Only changed or newly created chunks trigger embedding generation.
   */
  static async upsertDocumentChunks(input: UpsertRagDocumentInput): Promise<number> {
    if (!isKnowledgeStoreAvailable()) {
      return 0;
    }

    const sanitizedText = input.redact === false ? input.text : redactPii(input.text);
    const chunks = chunkText(sanitizedText, { maxChars: input.maxChars ?? 1100, overlapChars: 160 });
    if (chunks.length === 0) {
      await prisma.knowledgeChunk.deleteMany({
        where: { sourceType: input.sourceType, sourceId: input.sourceId },
      });
      return 0;
    }

    const metadataJson = JSON.stringify(input.metadata || {});
    const activeProvider = getActiveEmbeddingProviderName();
    const existingRows = await prisma.knowledgeChunk.findMany({
      where: { sourceType: input.sourceType, sourceId: input.sourceId },
      select: { chunkIndex: true, contentHash: true, embeddingProvider: true },
    });
    const existingByIndex = new Map(existingRows.map((row) => [row.chunkIndex, row]));

    const pendingChunks: Array<{ idx: number; content: string; contentHash: string }> = [];
    for (let idx = 0; idx < chunks.length; idx++) {
      const content = chunks[idx];
      const contentHash = computeContentHash(`${input.title}\n${content}`, metadataJson);
      const prev = existingByIndex.get(idx);
      if (!prev || prev.contentHash !== contentHash || prev.embeddingProvider !== activeProvider) {
        pendingChunks.push({ idx, content, contentHash });
      }
    }

    if (pendingChunks.length > 0) {
      const batch = await embedTexts(
        pendingChunks.map((c) => `${input.title}\n${c.content}`)
      );

      for (let i = 0; i < pendingChunks.length; i++) {
        const item = pendingChunks[i];
        const vec = batch.embeddings[i] || [];
        await prisma.knowledgeChunk.upsert({
          where: {
            sourceType_sourceId_chunkIndex: {
              sourceType: input.sourceType,
              sourceId: input.sourceId,
              chunkIndex: item.idx,
            },
          },
          update: {
            title: input.title,
            content: item.content,
            metadata: metadataJson,
            visibility: input.visibility,
            clientId: input.clientId ?? null,
            freelancerId: input.freelancerId ?? null,
            contentHash: item.contentHash,
            embeddingJson: JSON.stringify(vec),
            embeddingDim: batch.dimensions || vec.length,
            embeddingProvider: batch.provider,
          },
          create: {
            sourceType: input.sourceType,
            sourceId: input.sourceId,
            chunkIndex: item.idx,
            title: input.title,
            content: item.content,
            metadata: metadataJson,
            visibility: input.visibility,
            clientId: input.clientId ?? null,
            freelancerId: input.freelancerId ?? null,
            contentHash: item.contentHash,
            embeddingJson: JSON.stringify(vec),
            embeddingDim: batch.dimensions || vec.length,
            embeddingProvider: batch.provider,
          },
        });
      }
    }

    // Remove trailing obsolete chunks if the document shrank
    await prisma.knowledgeChunk.deleteMany({
      where: {
        sourceType: input.sourceType,
        sourceId: input.sourceId,
        chunkIndex: { gte: chunks.length },
      },
    });

    return chunks.length;
  }

  static async indexStaticCorpus(): Promise<number> {
    if (!isKnowledgeStoreAvailable()) return 0;
    let total = 0;
    for (const doc of MILESTONE_KNOWLEDGE_CORPUS) {
      const milestonesSummary = (doc.suggestedMilestones || [])
        .map(
          (m) =>
            `${m.title} (${m.relativeBudgetPercent}%, ${m.estimatedDays}d): ${m.description} Checklist: ${m.acceptanceChecklist.join('; ')}`
        )
        .join('\n');
      const clausesSummary = (doc.legalClauses || []).join('\n');
      const fullText = [
        doc.summary,
        `Tags: ${doc.tags.join(', ')}`,
        milestonesSummary,
        clausesSummary,
      ]
        .filter(Boolean)
        .join('\n\n');

      total += await this.upsertDocumentChunks({
        sourceType: 'CORPUS',
        sourceId: doc.id,
        title: doc.title,
        text: fullText,
        metadata: {
          category: doc.category,
          tags: doc.tags,
          suggestedMilestones: doc.suggestedMilestones || [],
          legalClauses: doc.legalClauses || [],
        },
        visibility: 'PUBLIC',
        redact: false,
      });
    }
    return total;
  }

  static async indexProject(projectId: string): Promise<number> {
    if (!isKnowledgeStoreAvailable()) return 0;
    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: {
        id: true,
        clientId: true,
        title: true,
        description: true,
        budget: true,
        skillTags: true,
        status: true,
      },
    });
    if (!project) return 0;

    const tags = safeParseArray(project.skillTags);
    const text = [
      `Project: ${project.title}`,
      `Status: ${project.status} | Budget: INR ${project.budget}`,
      `Required Skills: ${tags.join(', ')}`,
      project.description,
    ].join('\n');

    return this.upsertDocumentChunks({
      sourceType: 'PROJECT',
      sourceId: project.id,
      title: project.title,
      text,
      metadata: {
        projectId: project.id,
        budget: project.budget,
        status: project.status,
        tags,
      },
      visibility: project.status === 'OPEN' ? 'PUBLIC' : 'PARTICIPANTS',
      clientId: project.clientId,
    });
  }

  static async indexGig(gigId: string): Promise<number> {
    if (!isKnowledgeStoreAvailable()) return 0;
    const gig = await prisma.gig.findUnique({
      where: { id: gigId },
      include: {
        freelancer: { select: { id: true, name: true, devScore: true } },
      },
    });
    if (!gig) return 0;

    let tiers: Array<{ name: string; price: number; deliveryDays: number; description: string }> = [];
    try {
      const parsed = JSON.parse(gig.tiers || '[]');
      tiers = Array.isArray(parsed) ? parsed : [];
    } catch {
      tiers = [];
    }

    const tiersSummary = tiers
      .map((t) => `${t.name} (INR ${t.price}, ${t.deliveryDays}d): ${t.description}`)
      .join('\n');

    const text = [
      `Service Category: ${gig.category}`,
      `Freelancer DevScore: ${gig.freelancer.devScore}/100`,
      gig.description,
      tiersSummary ? `Packages:\n${tiersSummary}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    return this.upsertDocumentChunks({
      sourceType: 'GIG',
      sourceId: gig.id,
      title: gig.title,
      text,
      metadata: {
        gigId: gig.id,
        category: gig.category,
        freelancerId: gig.freelancerId,
        freelancerName: gig.freelancer.name,
        devScore: gig.freelancer.devScore,
        tiers,
      },
      visibility: 'PUBLIC',
      freelancerId: gig.freelancerId,
    });
  }

  static async indexContract(
    contractId: string,
    options?: { transcriptSummary?: string }
  ): Promise<number> {
    if (!isKnowledgeStoreAvailable()) return 0;
    const contract = await prisma.contract.findUnique({
      where: { id: contractId },
      include: {
        project: { select: { id: true, title: true, description: true, skillTags: true } },
        milestones: {
          orderBy: { sequenceOrder: 'asc' },
          include: { deliverable: true },
        },
      },
    });
    if (!contract) return 0;

    const tags = safeParseArray(contract.project.skillTags);
    const milestoneLines = contract.milestones
      .map((m) => {
        const pct = contract.totalAmount > 0 ? Math.round((m.amount / contract.totalAmount) * 100) : 0;
        const deliverableNote = m.deliverable
          ? ` | Deliverable: ${m.deliverable.fileName} (${m.deliverable.submissionNotes || 'no notes'})`
          : '';
        return `Milestone ${m.sequenceOrder}: ${m.title} (${pct}%, INR ${m.amount}, ${m.status})\n${m.description}${deliverableNote}`;
      })
      .join('\n\n');

    const privateText = [
      `Contract Status: ${contract.status} | Total: INR ${contract.totalAmount}`,
      `Project: ${contract.project.title}`,
      `Skills: ${tags.join(', ')}`,
      contract.project.description,
      milestoneLines,
      options?.transcriptSummary ? `Negotiation Summary:\n${options.transcriptSummary}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    let count = await this.upsertDocumentChunks({
      sourceType: 'CONTRACT',
      sourceId: contract.id,
      title: `Contract: ${contract.project.title}`,
      text: privateText,
      metadata: {
        contractId: contract.id,
        projectId: contract.projectId,
        status: contract.status,
        tags,
      },
      visibility: 'PARTICIPANTS',
      clientId: contract.clientId,
      freelancerId: contract.freelancerId,
    });

    if (options?.transcriptSummary && options.transcriptSummary.trim().length > 0) {
      count += await this.upsertDocumentChunks({
        sourceType: 'TRANSCRIPT',
        sourceId: contract.id,
        title: `Negotiation Transcript: ${contract.project.title}`,
        text: options.transcriptSummary,
        metadata: {
          contractId: contract.id,
          projectId: contract.projectId,
          tags,
        },
        visibility: 'PARTICIPANTS',
        clientId: contract.clientId,
        freelancerId: contract.freelancerId,
      });
    }

    // Store anonymized structural template as PUBLIC precedent once completed/released
    if (
      (contract.status === 'RELEASED' || contract.status === 'COMPLETED') &&
      contract.totalAmount > 0 &&
      contract.milestones.length >= 2
    ) {
      const suggestedMilestones = contract.milestones.map((m, idx) => ({
        title: m.title,
        description: redactPii(m.description),
        relativeBudgetPercent: Math.max(1, Math.round((m.amount / contract.totalAmount) * 100)),
        estimatedDays: (idx + 1) * 6,
        acceptanceChecklist: ['Verified deliverable matching historical completed escrow milestone'],
      }));

      const publicSummary = [
        `Completed Milestone Precedent: ${contract.project.title}`,
        `Tags: ${tags.join(', ')}`,
        contract.project.description,
        suggestedMilestones
          .map((m) => `${m.title} (${m.relativeBudgetPercent}%): ${m.description}`)
          .join('\n'),
      ].join('\n\n');

      count += await this.upsertDocumentChunks({
        sourceType: 'CONTRACT',
        sourceId: `precedent-${contract.id}`,
        title: `Precedent: ${contract.project.title}`,
        text: publicSummary,
        metadata: {
          category: 'systems',
          tags,
          isPrecedent: true,
          contractId: contract.id,
          suggestedMilestones,
        },
        visibility: 'PUBLIC',
      });
    }

    return count;
  }

  static async indexDispute(disputeId: string): Promise<number> {
    if (!isKnowledgeStoreAvailable()) return 0;
    const dispute = await prisma.dispute.findUnique({
      where: { id: disputeId },
      include: {
        milestone: {
          include: {
            deliverable: true,
            contract: {
              include: {
                project: { select: { title: true, description: true, skillTags: true } },
              },
            },
          },
        },
        evidenceItems: {
          include: { submittedBy: { select: { role: true } } },
          orderBy: { submittedAt: 'asc' },
        },
      },
    });
    if (!dispute) return 0;

    const contract = dispute.milestone.contract;
    const tags = safeParseArray(contract.project.skillTags);
    const evidenceLines = dispute.evidenceItems
      .map(
        (ev, idx) =>
          `Exhibit #${idx + 1} (${ev.submittedBy.role}, sha256:${ev.sha256Checksum.slice(0, 12)}): ${ev.description}`
      )
      .join('\n');

    const deliverableLine = dispute.milestone.deliverable
      ? `Deliverable: ${dispute.milestone.deliverable.fileName} (sha256:${dispute.milestone.deliverable.sha256Checksum.slice(0, 12)})\nNotes: ${dispute.milestone.deliverable.submissionNotes || 'None'}`
      : 'No deliverable uploaded.';

    const caseText = [
      `Dispute Status: ${dispute.status} | Milestone: ${dispute.milestone.title}`,
      `Project: ${contract.project.title}`,
      `Claim Reason: ${dispute.reason}`,
      `Milestone Specification:\n${dispute.milestone.description}`,
      deliverableLine,
      evidenceLines ? `Submitted Evidence:\n${evidenceLines}` : '',
      dispute.ruling ? `Ruling: ${dispute.ruling}\nRationale: ${dispute.rulingNotes || ''}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    let count = await this.upsertDocumentChunks({
      sourceType: 'DISPUTE',
      sourceId: dispute.id,
      title: `Dispute Case: ${dispute.milestone.title}`,
      text: caseText,
      metadata: {
        disputeId: dispute.id,
        milestoneId: dispute.milestoneId,
        contractId: contract.id,
        status: dispute.status,
        ruling: dispute.ruling,
        tags,
      },
      visibility: 'PARTICIPANTS',
      clientId: contract.clientId,
      freelancerId: contract.freelancerId,
    });

    if (dispute.status === 'RESOLVED' && dispute.ruling) {
      const precedentText = [
        `Resolved Dispute Precedent (${dispute.ruling})`,
        `Domain: ${contract.project.title} (${tags.join(', ')})`,
        `Milestone: ${dispute.milestone.title}`,
        `Issue: ${dispute.reason}`,
        `Evidence Count: ${dispute.evidenceItems.length}`,
        `Arbitrator Rationale: ${dispute.rulingNotes || ''}`,
      ].join('\n');

      count += await this.upsertDocumentChunks({
        sourceType: 'DISPUTE',
        sourceId: `precedent-${dispute.id}`,
        title: `Arbitration Precedent: ${dispute.milestone.title}`,
        text: precedentText,
        metadata: {
          isPrecedent: true,
          disputeId: dispute.id,
          ruling: dispute.ruling,
          tags,
        },
        visibility: 'ADMIN_ONLY',
      });
    }

    return count;
  }

  static async indexAuditRecords(limit = 100): Promise<number> {
    if (!isKnowledgeStoreAvailable()) return 0;
    const logs = await prisma.auditLog.findMany({
      orderBy: { timestamp: 'desc' },
      take: limit,
    });
    if (logs.length === 0) return 0;

    // Group audit entries in batches of 10 chronological events for compact retrieval
    const batchSize = 10;
    let total = 0;
    for (let i = 0; i < logs.length; i += batchSize) {
      const slice = logs.slice(i, i + batchSize);
      const batchId = `audit-batch-${Math.floor(i / batchSize)}`;
      const text = slice
        .map(
          (l) =>
            `[${l.timestamp.toISOString()}] ${l.entityName}(${l.entityId}) action=${l.action} prev=${l.previousState || 'NONE'} next=${l.newState} actor=${l.actorId} hash=${l.verificationHash.slice(0, 12)}`
        )
        .join('\n');

      total += await this.upsertDocumentChunks({
        sourceType: 'AUDIT',
        sourceId: batchId,
        title: `Audit Ledger Window #${Math.floor(i / batchSize) + 1}`,
        text,
        metadata: {
          recordIds: slice.map((s) => s.id),
          actions: [...new Set(slice.map((s) => s.action))],
          entities: [...new Set(slice.map((s) => s.entityName))],
        },
        visibility: 'ADMIN_ONLY',
        redact: false,
        maxChars: 1600,
      });
    }
    return total;
  }

  static async syncAllFromDatabase(): Promise<{
    corpusChunks: number;
    projectChunks: number;
    gigChunks: number;
    contractChunks: number;
    disputeChunks: number;
    auditChunks: number;
    totalChunks: number;
  }> {
    const corpusChunks = await this.indexStaticCorpus();

    const [projects, gigs, contracts, disputes] = await Promise.all([
      prisma.project.findMany({ select: { id: true } }),
      prisma.gig.findMany({ select: { id: true } }),
      prisma.contract.findMany({ select: { id: true } }),
      prisma.dispute.findMany({ select: { id: true } }),
    ]);

    let projectChunks = 0;
    for (const p of projects) projectChunks += await this.indexProject(p.id);

    let gigChunks = 0;
    for (const g of gigs) gigChunks += await this.indexGig(g.id);

    let contractChunks = 0;
    for (const c of contracts) contractChunks += await this.indexContract(c.id);

    let disputeChunks = 0;
    for (const d of disputes) disputeChunks += await this.indexDispute(d.id);

    const auditChunks = await this.indexAuditRecords(100);

    return {
      corpusChunks,
      projectChunks,
      gigChunks,
      contractChunks,
      disputeChunks,
      auditChunks,
      totalChunks:
        corpusChunks +
        projectChunks +
        gigChunks +
        contractChunks +
        disputeChunks +
        auditChunks,
    };
  }
}

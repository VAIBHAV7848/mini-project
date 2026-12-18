import { NextResponse } from 'next/server';
import prisma from '@/lib/db';
import { SessionService } from '@/core/engine-04-web/session';
import { RbacEnforcer } from '@/core/engine-04-web/rbac';
import { entityIdSchema } from '@/lib/validation';
import { MAX_DELIVERABLE_CHUNK_BYTES } from '@/lib/deliverable-blob';
import {
  AuthorizationError,
  NotFoundError,
  ValidationError,
  formatErrorResponse,
  formatSuccessResponse,
} from '@/lib/errors';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function parseBoundedInt(raw: string | null, name: string, min: number, max: number): number {
  if (raw === null || !/^\d+$/.test(raw.trim())) {
    throw new ValidationError(`Invalid or missing ${name}.`);
  }
  const value = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new ValidationError(`${name} must be between ${min} and ${max}.`);
  }
  return value;
}

export async function POST(request: Request) {
  try {
    const session = await SessionService.getSessionFromHeaders(request.headers);
    if (!session) {
      return NextResponse.json(
        { success: false, error: { code: 'UNAUTHENTICATED', message: 'Authentication required.' } },
        { status: 401 }
      );
    }

    RbacEnforcer.enforceRole(session, ['FREELANCER', 'ADMIN']);

    const url = new URL(request.url);
    const uploadId = entityIdSchema.parse(
      request.headers.get('x-upload-id') ?? url.searchParams.get('uploadId') ?? ''
    );
    const milestoneId = entityIdSchema.parse(
      request.headers.get('x-milestone-id') ?? url.searchParams.get('milestoneId') ?? ''
    );
    const totalChunks = parseBoundedInt(
      request.headers.get('x-total-chunks') ?? url.searchParams.get('totalChunks'),
      'totalChunks',
      1,
      100_000
    );
    const chunkIndex = parseBoundedInt(
      request.headers.get('x-chunk-index') ?? url.searchParams.get('chunkIndex'),
      'chunkIndex',
      0,
      totalChunks - 1
    );

    const milestone = await prisma.milestone.findUnique({
      where: { id: milestoneId },
      include: {
        contract: {
          select: { id: true, freelancerId: true },
        },
      },
    });

    if (!milestone) {
      throw new NotFoundError('Milestone', milestoneId);
    }

    if (session.role !== 'ADMIN' && milestone.contract.freelancerId !== session.userId) {
      throw new AuthorizationError(
        'Only the assigned freelancer can upload deliverables for this milestone.'
      );
    }

    const arrayBuffer = await request.arrayBuffer();
    if (arrayBuffer.byteLength > MAX_DELIVERABLE_CHUNK_BYTES) {
      throw new ValidationError(
        `Chunk size (${arrayBuffer.byteLength} bytes) exceeds ${MAX_DELIVERABLE_CHUNK_BYTES} bytes.`
      );
    }

    // Lazily clear abandoned unattached chunk uploads older than 2 hours
    if (chunkIndex === 0) {
      const staleBefore = new Date(Date.now() - 2 * 60 * 60 * 1000);
      await prisma.deliverableChunk.deleteMany({
        where: { deliverableId: null, createdAt: { lt: staleBefore } },
      });
    }

    const buffer = Buffer.from(arrayBuffer);
    await prisma.deliverableChunk.upsert({
      where: {
        uploadId_chunkIndex: {
          uploadId,
          chunkIndex,
        },
      },
      update: {
        milestoneId,
        uploaderId: session.userId,
        byteLength: buffer.byteLength,
        data: buffer,
      },
      create: {
        uploadId,
        milestoneId,
        uploaderId: session.userId,
        chunkIndex,
        byteLength: buffer.byteLength,
        data: buffer,
      },
    });

    return NextResponse.json(
      formatSuccessResponse({
        uploadId,
        milestoneId,
        chunkIndex,
        byteLength: buffer.byteLength,
      }),
      { status: 201 }
    );
  } catch (error) {
    const err = formatErrorResponse(error);
    return NextResponse.json(err.body, { status: err.status });
  }
}

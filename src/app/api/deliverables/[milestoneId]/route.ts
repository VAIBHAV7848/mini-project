import { NextResponse } from 'next/server';
import { get as getVercelBlob } from '@vercel/blob';
import prisma from '@/lib/db';
import { SessionService } from '@/core/engine-04-web/session';
import { RbacEnforcer } from '@/core/engine-04-web/rbac';
import { sanitizeDeliverableFileName } from '@/lib/deliverable-blob';
import { formatErrorResponse, NotFoundError } from '@/lib/errors';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ milestoneId: string }> }
) {
  try {
    const { milestoneId } = await params;
    const session = await SessionService.getSessionFromHeaders(request.headers);
    if (!session) {
      return NextResponse.json(
        { success: false, error: { code: 'UNAUTHENTICATED', message: 'Authentication required.' } },
        { status: 401 }
      );
    }

    const deliverable = await prisma.deliverable.findUnique({
      where: { milestoneId },
      include: {
        milestone: {
          include: {
            contract: {
              select: {
                id: true,
                clientId: true,
                freelancerId: true,
              },
            },
          },
        },
      },
    });

    if (!deliverable) {
      throw new NotFoundError('Deliverable', milestoneId);
    }

    RbacEnforcer.enforceContractAccess(session, deliverable.milestone.contract);

    const safeName = sanitizeDeliverableFileName(deliverable.fileName);
    const baseHeaders: Record<string, string> = {
      'Content-Disposition': `attachment; filename="${safeName}"`,
      'X-Deliverable-SHA256': deliverable.sha256Checksum,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    };

    if (deliverable.blobUrl) {
      const blobResult = await getVercelBlob(deliverable.blobUrl, {
        access: 'private',
        useCache: false,
      });

      if (!blobResult || blobResult.statusCode !== 200 || !blobResult.stream) {
        throw new NotFoundError('Deliverable blob artifact', milestoneId);
      }

      const contentLength = deliverable.fileSize ?? blobResult.blob.size;
      return new NextResponse(blobResult.stream, {
        status: 200,
        headers: {
          ...baseHeaders,
          'Content-Type':
            deliverable.contentType || blobResult.blob.contentType || 'application/octet-stream',
          ...(contentLength !== null && contentLength !== undefined
            ? { 'Content-Length': String(contentLength) }
            : {}),
        },
      });
    }

    if (deliverable.chunkCount > 0) {
      const totalChunks = deliverable.chunkCount;
      const deliverableId = deliverable.id;
      let nextChunkIndex = 0;

      const chunkStream = new ReadableStream<Uint8Array>({
        async pull(controller) {
          try {
            if (nextChunkIndex >= totalChunks) {
              controller.close();
              return;
            }

            const chunk = await prisma.deliverableChunk.findFirst({
              where: {
                deliverableId,
                chunkIndex: nextChunkIndex,
              },
              select: { data: true },
            });

            if (!chunk) {
              controller.error(
                new Error(`Deliverable chunk ${nextChunkIndex} is missing for '${milestoneId}'.`)
              );
              return;
            }

            nextChunkIndex += 1;
            controller.enqueue(new Uint8Array(chunk.data));
          } catch (streamError) {
            controller.error(streamError);
          }
        },
      });

      return new NextResponse(chunkStream, {
        status: 200,
        headers: {
          ...baseHeaders,
          'Content-Type': deliverable.contentType || 'application/octet-stream',
          ...(deliverable.fileSize !== null && deliverable.fileSize !== undefined
            ? { 'Content-Length': String(deliverable.fileSize) }
            : {}),
        },
      });
    }

    if (deliverable.fileData) {
      const buffer = Buffer.from(deliverable.fileData, 'base64');
      return new NextResponse(buffer, {
        status: 200,
        headers: {
          ...baseHeaders,
          'Content-Type': deliverable.contentType || 'application/octet-stream',
          'Content-Length': String(buffer.byteLength),
        },
      });
    }

    const proofManifest = {
      milestoneId: deliverable.milestoneId,
      contractId: deliverable.milestone.contract.id,
      fileName: deliverable.fileName,
      sha256Checksum: deliverable.sha256Checksum,
      submissionNotes: deliverable.submissionNotes,
      submittedAt: deliverable.submittedAt.toISOString(),
      note: 'Metadata and SHA-256 integrity proof only; binary bytes were not uploaded with this submission.',
    };

    const jsonBody = JSON.stringify(proofManifest, null, 2);
    return new NextResponse(jsonBody, {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="${safeName}.sha256-proof.json"`,
        'X-Deliverable-SHA256': deliverable.sha256Checksum,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    const err = formatErrorResponse(error);
    return NextResponse.json(err.body, { status: err.status });
  }
}

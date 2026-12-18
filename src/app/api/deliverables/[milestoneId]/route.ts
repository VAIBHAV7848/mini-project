import { NextResponse } from 'next/server';
import prisma from '@/lib/db';
import { SessionService } from '@/core/engine-04-web/session';
import { RbacEnforcer } from '@/core/engine-04-web/rbac';
import { formatErrorResponse, NotFoundError } from '@/lib/errors';

function sanitizeDownloadFilename(rawName: string): string {
  const cleaned = rawName.replace(/[\r\n"\\\/]/g, '_').trim();
  return cleaned || 'deliverable-artifact';
}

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

    const safeName = sanitizeDownloadFilename(deliverable.fileName);

    if (deliverable.fileData) {
      const buffer = Buffer.from(deliverable.fileData, 'base64');
      return new NextResponse(buffer, {
        status: 200,
        headers: {
          'Content-Type': deliverable.contentType || 'application/octet-stream',
          'Content-Length': String(buffer.byteLength),
          'Content-Disposition': `attachment; filename="${safeName}"`,
          'X-Deliverable-SHA256': deliverable.sha256Checksum,
          'Cache-Control': 'private, no-store',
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
      },
    });
  } catch (error) {
    const err = formatErrorResponse(error);
    return NextResponse.json(err.body, { status: err.status });
  }
}

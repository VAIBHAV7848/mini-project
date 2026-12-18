import { NextResponse } from 'next/server';
import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import prisma from '@/lib/db';
import { SessionService } from '@/core/engine-04-web/session';
import { RbacEnforcer } from '@/core/engine-04-web/rbac';
import { entityIdSchema } from '@/lib/validation';
import { DELIVERABLE_CHUNK_BYTES, isVercelBlobConfigured } from '@/lib/deliverable-blob';
import { AuthorizationError, NotFoundError, ValidationError, formatErrorResponse, formatSuccessResponse } from '@/lib/errors';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const session = await SessionService.getSessionFromHeaders(request.headers);
    if (!session) {
      return NextResponse.json(
        { success: false, error: { code: 'UNAUTHENTICATED', message: 'Authentication required.' } },
        { status: 401 }
      );
    }

    return NextResponse.json(
      formatSuccessResponse({
        blobEnabled: isVercelBlobConfigured(),
        chunkSizeBytes: DELIVERABLE_CHUNK_BYTES,
      })
    );
  } catch (error) {
    const err = formatErrorResponse(error);
    return NextResponse.json(err.body, { status: err.status });
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as HandleUploadBody;

    if (!isVercelBlobConfigured()) {
      throw new ValidationError('Vercel Blob storage is not configured on this environment.');
    }

    let authorizedSession: Awaited<ReturnType<typeof SessionService.getSessionFromHeaders>> = null;
    if (body?.type === 'blob.generate-client-token') {
      authorizedSession = await SessionService.getSessionFromHeaders(request.headers);
      if (!authorizedSession) {
        return NextResponse.json(
          { success: false, error: { code: 'UNAUTHENTICATED', message: 'Authentication required.' } },
          { status: 401 }
        );
      }
      RbacEnforcer.enforceRole(authorizedSession, ['FREELANCER', 'ADMIN']);
    }

    const jsonResponse = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        if (!authorizedSession) {
          throw new AuthorizationError('Authentication required.');
        }

        let parsedPayload: { milestoneId?: string } = {};
        try {
          parsedPayload = clientPayload ? JSON.parse(clientPayload) : {};
        } catch {
          throw new ValidationError('Invalid upload clientPayload metadata.');
        }

        const milestoneId = entityIdSchema.parse(parsedPayload.milestoneId);
        if (!pathname.startsWith(`deliverables/${milestoneId}/`)) {
          throw new ValidationError('Deliverable blob pathname must be scoped to the milestone.');
        }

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

        if (
          authorizedSession.role !== 'ADMIN' &&
          milestone.contract.freelancerId !== authorizedSession.userId
        ) {
          throw new AuthorizationError(
            'Only the assigned freelancer can upload deliverables for this milestone.'
          );
        }

        return {
          addRandomSuffix: true,
          tokenPayload: JSON.stringify({
            milestoneId,
            userId: authorizedSession.userId,
          }),
        };
      },
    });

    return NextResponse.json(jsonResponse);
  } catch (error) {
    const err = formatErrorResponse(error);
    return NextResponse.json(err.body, { status: err.status });
  }
}

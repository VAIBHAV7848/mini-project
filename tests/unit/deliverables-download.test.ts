import { describe, it, expect, beforeEach, vi } from 'vitest';
import crypto from 'node:crypto';
import prisma from '@/lib/db';
import { GET } from '@/app/api/deliverables/[milestoneId]/route';
import { POST as uploadChunkPOST } from '@/app/api/deliverables/chunks/route';
import { globalContractManager } from '@/core/engine-03-dbms/contract-manager';
import { StreamingSha256 } from '@/lib/crypto-hash';
import { isTrustedDeliverableBlobUrl } from '@/lib/deliverable-blob';
import { SessionService } from '@/core/engine-04-web/session';

const { mockGetBlob } = vi.hoisted(() => ({
  mockGetBlob: vi.fn(),
}));

vi.mock('@vercel/blob', () => ({
  get: mockGetBlob,
}));

describe('GET /api/deliverables/[milestoneId]', () => {
  let clientId: string;
  let devId: string;
  let outsiderId: string;
  let milestoneWithBinaryId: string;
  let milestoneMetadataOnlyId: string;
  let milestoneForChunksId: string;

  beforeEach(async () => {
    mockGetBlob.mockReset();
    const ts = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const client = await prisma.user.create({
      data: {
        email: `deliv-client-${ts}@test.local`,
        passwordHash: 'hash',
        name: 'Deliverable Client',
        role: 'CLIENT',
        balance: 5000,
      },
    });
    const dev = await prisma.user.create({
      data: {
        email: `deliv-dev-${ts}@test.local`,
        passwordHash: 'hash',
        name: 'Deliverable Dev',
        role: 'FREELANCER',
        balance: 0,
      },
    });
    const outsider = await prisma.user.create({
      data: {
        email: `deliv-out-${ts}@test.local`,
        passwordHash: 'hash',
        name: 'Outsider User',
        role: 'CLIENT',
        balance: 0,
      },
    });
    clientId = client.id;
    devId = dev.id;
    outsiderId = outsider.id;

    const project = await prisma.project.create({
      data: {
        clientId,
        title: 'Deliverable Download Project',
        description: 'Testing deliverable streaming and proof fallback.',
        budget: 1000,
        skillTags: JSON.stringify(['typescript']),
        status: 'IN_PROGRESS',
      },
    });

    const contract = await prisma.contract.create({
      data: {
        projectId: project.id,
        clientId,
        freelancerId: devId,
        totalAmount: 1000,
        escrowBalance: 1000,
        status: 'FUNDED',
      },
    });

    const m1 = await prisma.milestone.create({
      data: {
        contractId: contract.id,
        title: 'Binary Deliverable',
        description: 'Stored artifact payload',
        amount: 500,
        dueDate: new Date(Date.now() + 86400000),
        sequenceOrder: 1,
        status: 'SUBMITTED',
      },
    });
    const m2 = await prisma.milestone.create({
      data: {
        contractId: contract.id,
        title: 'Legacy Metadata Deliverable',
        description: 'Metadata only record',
        amount: 500,
        dueDate: new Date(Date.now() + 86400000 * 2),
        sequenceOrder: 2,
        status: 'SUBMITTED',
      },
    });

    const m3 = await prisma.milestone.create({
      data: {
        contractId: contract.id,
        title: 'Chunked Multi-Part Deliverable',
        description: 'Large file split across chunks',
        amount: 500,
        dueDate: new Date(Date.now() + 86400000 * 3),
        sequenceOrder: 3,
        status: 'IN_PROGRESS',
      },
    });

    milestoneWithBinaryId = m1.id;
    milestoneMetadataOnlyId = m2.id;
    milestoneForChunksId = m3.id;

    const rawBytes = Buffer.from('PK\x03\x04pptx-demo-binary-content');
    const sha = crypto.createHash('sha256').update(rawBytes).digest('hex');

    await prisma.deliverable.create({
      data: {
        milestoneId: m1.id,
        fileName: 'Ch1-3_Exercise_Solutions.pptx',
        fileUrl: `/api/deliverables/${m1.id}`,
        contentType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        fileData: rawBytes.toString('base64'),
        sha256Checksum: sha,
      },
    });

    await prisma.deliverable.create({
      data: {
        milestoneId: m2.id,
        fileName: 'legacy-slides.pptx',
        fileUrl: `https://storage.escrow.local/deliverables/${m2.id}/legacy-slides.pptx`,
        sha256Checksum: 'a'.repeat(64),
        submissionNotes: 'Legacy metadata submission',
      },
    });
  });

  it('rejects unauthenticated requests with 401 and unrelated users with 403', async () => {
    const unauthRes = await GET(new Request('http://localhost/api/deliverables/m'), {
      params: Promise.resolve({ milestoneId: milestoneWithBinaryId }),
    });
    expect(unauthRes.status).toBe(401);

    const token = SessionService.createToken({
      id: outsiderId,
      email: 'out@test.local',
      role: 'CLIENT',
      name: 'Outsider',
    });
    const forbiddenRes = await GET(
      new Request('http://localhost/api/deliverables/m', {
        headers: { cookie: `${SessionService.COOKIE_NAME}=${token}` },
      }),
      { params: Promise.resolve({ milestoneId: milestoneWithBinaryId }) }
    );
    expect(forbiddenRes.status).toBe(403);
  });

  it('streams stored deliverable binary bytes to authorized contract participants', async () => {
    const token = SessionService.createToken({
      id: clientId,
      email: 'client@test.local',
      role: 'CLIENT',
      name: 'Deliverable Client',
    });
    const res = await GET(
      new Request(`http://localhost/api/deliverables/${milestoneWithBinaryId}`, {
        headers: { cookie: `${SessionService.COOKIE_NAME}=${token}` },
      }),
      { params: Promise.resolve({ milestoneId: milestoneWithBinaryId }) }
    );

    expect(res.status).toBe(200);
    expect(res.headers.get('content-disposition')).toContain('Ch1-3_Exercise_Solutions.pptx');
    expect(res.headers.get('content-type')).toContain('presentationml.presentation');
    const buf = Buffer.from(await res.arrayBuffer());
    expect(buf.toString()).toContain('pptx-demo-binary-content');
  });

  it('serves downloadable JSON SHA-256 proof manifest when binary fileData is absent', async () => {
    const token = SessionService.createToken({
      id: devId,
      email: 'dev@test.local',
      role: 'FREELANCER',
      name: 'Deliverable Dev',
    });
    const res = await GET(
      new Request(`http://localhost/api/deliverables/${milestoneMetadataOnlyId}`, {
        headers: { cookie: `${SessionService.COOKIE_NAME}=${token}` },
      }),
      { params: Promise.resolve({ milestoneId: milestoneMetadataOnlyId }) }
    );

    expect(res.status).toBe(200);
    expect(res.headers.get('content-disposition')).toContain('legacy-slides.pptx.sha256-proof.json');
    const manifest = await res.json();
    expect(manifest.fileName).toBe('legacy-slides.pptx');
    expect(manifest.sha256Checksum).toBe('a'.repeat(64));
  });

  it('uploads arbitrary multi-chunk binary artifacts, attaches on submit, and streams exact bytes on download', async () => {
    const devToken = SessionService.createToken({
      id: devId,
      email: 'dev@test.local',
      role: 'FREELANCER',
      name: 'Deliverable Dev',
    });
    const clientToken = SessionService.createToken({
      id: clientId,
      email: 'client@test.local',
      role: 'CLIENT',
      name: 'Deliverable Client',
    });

    // Rejects unrelated user attempting to upload chunks
    const outsiderToken = SessionService.createToken({
      id: outsiderId,
      email: 'out@test.local',
      role: 'FREELANCER',
      name: 'Outsider',
    });
    const uploadId = `upload_${Date.now()}`;
    const chunkA = Buffer.from('PART-ONE-SLIDE-DECK-BINARY-');
    const chunkB = Buffer.from('PART-TWO-HIGH-RES-MEDIA-PAYLOAD-END');
    const fullBuffer = Buffer.concat([chunkA, chunkB]);
    const fullSha = crypto.createHash('sha256').update(fullBuffer).digest('hex');

    const forbiddenChunkRes = await uploadChunkPOST(
      new Request('http://localhost/api/deliverables/chunks', {
        method: 'POST',
        headers: {
          cookie: `${SessionService.COOKIE_NAME}=${outsiderToken}`,
          'Content-Type': 'application/octet-stream',
          'x-upload-id': uploadId,
          'x-milestone-id': milestoneForChunksId,
          'x-chunk-index': '0',
          'x-total-chunks': '2',
        },
        body: chunkA,
      })
    );
    expect(forbiddenChunkRes.status).toBe(403);

    const resA = await uploadChunkPOST(
      new Request('http://localhost/api/deliverables/chunks', {
        method: 'POST',
        headers: {
          cookie: `${SessionService.COOKIE_NAME}=${devToken}`,
          'Content-Type': 'application/octet-stream',
          'x-upload-id': uploadId,
          'x-milestone-id': milestoneForChunksId,
          'x-chunk-index': '0',
          'x-total-chunks': '2',
        },
        body: chunkA,
      })
    );
    expect(resA.status).toBe(201);

    const resB = await uploadChunkPOST(
      new Request('http://localhost/api/deliverables/chunks', {
        method: 'POST',
        headers: {
          cookie: `${SessionService.COOKIE_NAME}=${devToken}`,
          'Content-Type': 'application/octet-stream',
          'x-upload-id': uploadId,
          'x-milestone-id': milestoneForChunksId,
          'x-chunk-index': '1',
          'x-total-chunks': '2',
        },
        body: chunkB,
      })
    );
    expect(resB.status).toBe(201);

    await globalContractManager.submitMilestoneDeliverable({
      milestoneId: milestoneForChunksId,
      freelancerId: devId,
      actorRole: 'FREELANCER',
      fileName: 'Large_Presentation_Deck.pptx',
      fileUrl: `/api/deliverables/${milestoneForChunksId}`,
      contentType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      fileSize: fullBuffer.byteLength,
      uploadId,
      sha256Checksum: fullSha,
      submissionNotes: 'Multi-chunk upload test',
    });

    const dlRes = await GET(
      new Request(`http://localhost/api/deliverables/${milestoneForChunksId}`, {
        headers: { cookie: `${SessionService.COOKIE_NAME}=${clientToken}` },
      }),
      { params: Promise.resolve({ milestoneId: milestoneForChunksId }) }
    );

    expect(dlRes.status).toBe(200);
    expect(dlRes.headers.get('content-length')).toBe(String(fullBuffer.byteLength));
    expect(dlRes.headers.get('content-disposition')).toContain('Large_Presentation_Deck.pptx');
    const downloaded = Buffer.from(await dlRes.arrayBuffer());
    expect(downloaded.equals(fullBuffer)).toBe(true);
  });

  it('streams private Vercel Blob artifacts cleanly and validates trusted blob URLs', async () => {
    const trustedUrl = `https://store_123.private.blob.vercel-storage.com/deliverables/${milestoneForChunksId}/archive-xyz.zip`;
    expect(isTrustedDeliverableBlobUrl(trustedUrl, milestoneForChunksId)).toBe(true);
    expect(isTrustedDeliverableBlobUrl('http://169.254.169.254/latest/meta-data', milestoneForChunksId)).toBe(false);
    expect(
      isTrustedDeliverableBlobUrl(
        'https://store_123.private.blob.vercel-storage.com/deliverables/other-milestone/file.zip',
        milestoneForChunksId
      )
    ).toBe(false);

    const blobPayload = Buffer.from('VERCEL-BLOB-PRIVATE-ZIP-STREAM-BYTES');
    const blobSha = crypto.createHash('sha256').update(blobPayload).digest('hex');

    await globalContractManager.submitMilestoneDeliverable({
      milestoneId: milestoneForChunksId,
      freelancerId: devId,
      actorRole: 'FREELANCER',
      fileName: 'project-release.zip',
      fileUrl: `/api/deliverables/${milestoneForChunksId}`,
      contentType: 'application/zip',
      fileSize: blobPayload.byteLength,
      blobUrl: trustedUrl,
      sha256Checksum: blobSha,
    });

    mockGetBlob.mockResolvedValue({
      statusCode: 200,
      stream: new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new Uint8Array(blobPayload));
          controller.close();
        },
      }),
      headers: new Headers(),
      blob: {
        url: trustedUrl,
        downloadUrl: trustedUrl,
        pathname: `deliverables/${milestoneForChunksId}/archive-xyz.zip`,
        contentType: 'application/zip',
        contentDisposition: 'attachment; filename="project-release.zip"',
        cacheControl: 'private, no-store',
        uploadedAt: new Date(),
        etag: 'etag-1',
        size: blobPayload.byteLength,
      },
    });

    const clientToken = SessionService.createToken({
      id: clientId,
      email: 'client@test.local',
      role: 'CLIENT',
      name: 'Deliverable Client',
    });

    const res = await GET(
      new Request(`http://localhost/api/deliverables/${milestoneForChunksId}`, {
        headers: { cookie: `${SessionService.COOKIE_NAME}=${clientToken}` },
      }),
      { params: Promise.resolve({ milestoneId: milestoneForChunksId }) }
    );

    expect(res.status).toBe(200);
    expect(mockGetBlob).toHaveBeenCalledWith(trustedUrl, {
      access: 'private',
      useCache: false,
    });
    expect(res.headers.get('content-disposition')).toContain('project-release.zip');
    expect(Buffer.from(await res.arrayBuffer()).equals(blobPayload)).toBe(true);
  });

  it('computes identical SHA-256 digests with StreamingSha256 across boundary sizes', () => {
    const samples = [
      Buffer.alloc(0),
      Buffer.from('a'),
      Buffer.alloc(55, 0x41),
      Buffer.alloc(56, 0x42),
      Buffer.alloc(64, 0x43),
      crypto.randomBytes(200_123),
    ];

    for (const sample of samples) {
      const expected = crypto.createHash('sha256').update(sample).digest('hex');
      const hasher = new StreamingSha256();
      // Feed irregular slice sizes to exercise partial block buffering
      for (let i = 0; i < sample.length; i += 37) {
        hasher.update(sample.subarray(i, Math.min(sample.length, i + 37)));
      }
      expect(hasher.digestHex()).toBe(expected);
    }
  });
});

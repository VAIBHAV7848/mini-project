import { describe, it, expect, beforeEach } from 'vitest';
import crypto from 'node:crypto';
import prisma from '@/lib/db';
import { GET } from '@/app/api/deliverables/[milestoneId]/route';
import { SessionService } from '@/core/engine-04-web/session';

describe('GET /api/deliverables/[milestoneId]', () => {
  let clientId: string;
  let devId: string;
  let outsiderId: string;
  let milestoneWithBinaryId: string;
  let milestoneMetadataOnlyId: string;

  beforeEach(async () => {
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

    milestoneWithBinaryId = m1.id;
    milestoneMetadataOnlyId = m2.id;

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
});

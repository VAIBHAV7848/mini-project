import { NextResponse } from 'next/server';
import prisma from '@/lib/db';
import { submitProposalSchema } from '@/lib/validation';
import { SessionService } from '@/core/engine-04-web/session';
import { RbacEnforcer } from '@/core/engine-04-web/rbac';
import { HeuristicSemanticMatcher } from '@/core/engine-02-dsa-se/matcher';
import { formatSuccessResponse, formatErrorResponse, NotFoundError, InvalidStateTransitionError } from '@/lib/errors';

const matcher = new HeuristicSemanticMatcher();

function parseProjectSkillTags(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map((s) => String(s)) : [String(raw)];
  } catch {
    return String(raw)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
}

export async function GET(request: Request) {
  try {
    const session = await SessionService.getSessionFromHeaders(request.headers);
    if (!session) {
      return NextResponse.json(
        { success: false, error: { code: 'UNAUTHENTICATED', message: 'Authentication required.' } },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const projectId = searchParams.get('projectId');

    if (!projectId) {
      return NextResponse.json(
        { success: false, error: { code: 'PARAM_REQUIRED', message: 'projectId query parameter is required.' } },
        { status: 400 }
      );
    }

    const project = await prisma.project.findUnique({
      where: { id: projectId },
    });

    if (!project) {
      throw new NotFoundError('Project', projectId);
    }

    const whereClause: Record<string, unknown> = { projectId };
    if (session.role === 'FREELANCER') {
      whereClause.freelancerId = session.userId;
    } else if (session.role === 'CLIENT' && project.clientId !== session.userId) {
      return NextResponse.json(
        { success: false, error: { code: 'FORBIDDEN', message: 'You are not authorized to view proposals for this project.' } },
        { status: 403 }
      );
    }

    const proposals = await prisma.proposal.findMany({
      where: whereClause,
      include: {
        freelancer: {
          select: {
            id: true,
            name: true,
            devScore: true,
            githubProfile: true,
            gigs: { select: { title: true, description: true, category: true }, take: 5 },
            contractsAsFreelancer: {
              where: { status: { in: ['RELEASED', 'COMPLETED'] } },
              take: 5,
              include: { project: { select: { title: true, description: true } } },
            },
          },
        },
      },
      orderBy: { aiMatchScore: 'desc' },
    });

    const projectSkills = parseProjectSkillTags(project.skillTags);
    const enrichedProposals = await Promise.all(
      proposals.map(async (prop) => {
        const pastGigsText = (prop.freelancer.gigs || []).map(
          (g) => `${g.title} ${g.category} ${g.description}`
        );
        const pastContractsText = (prop.freelancer.contractsAsFreelancer || []).map(
          (c) => `${c.project.title} ${c.project.description}`
        );

        const ragAnalysis = await matcher.calculateSemanticMatchScore({
          projectTitle: project.title,
          projectDescription: project.description,
          projectSkillTags: projectSkills,
          projectBudget: project.budget,
          bidAmount: prop.bidAmount,
          coverLetter: prop.coverLetter,
          freelancerDevScore: prop.freelancer.devScore,
          pastGigsText,
          pastContractsText,
        });

        return {
          id: prop.id,
          projectId: prop.projectId,
          freelancerId: prop.freelancerId,
          bidAmount: prop.bidAmount,
          bidAmountPaise: prop.bidAmountPaise,
          coverLetter: prop.coverLetter,
          aiMatchScore: prop.aiMatchScore,
          status: prop.status,
          createdAt: prop.createdAt,
          freelancer: {
            id: prop.freelancer.id,
            name: prop.freelancer.name,
            devScore: prop.freelancer.devScore,
            githubProfile: prop.freelancer.githubProfile,
          },
          ragInsights: {
            semanticSimilarity: ragAnalysis.semanticSimilarity,
            matchedSignals: ragAnalysis.matchedSignals,
            evidenceSummary: ragAnalysis.evidenceSummary,
          },
        };
      })
    );

    return NextResponse.json(formatSuccessResponse(enrichedProposals));
  } catch (error) {
    const err = formatErrorResponse(error);
    return NextResponse.json(err.body, { status: err.status });
  }
}

export async function POST(request: Request) {
  try {
    const session = await SessionService.getSessionFromHeaders(request.headers);
    RbacEnforcer.enforceRole(session, ['FREELANCER', 'ADMIN']);

    const body = await request.json();
    const validated = submitProposalSchema.parse(body);

    const project = await prisma.project.findUnique({
      where: { id: validated.projectId },
    });

    if (!project) {
      throw new NotFoundError('Project', validated.projectId);
    }

    if (project.status !== 'OPEN') {
      throw new InvalidStateTransitionError(
        project.status,
        'SUBMIT_PROPOSAL',
        `Proposals can only be submitted to OPEN projects (current status: ${project.status}).`
      );
    }

    const freelancer = await prisma.user.findUnique({
      where: { id: session!.userId },
      include: {
        gigs: { select: { title: true, description: true, category: true }, take: 5 },
        contractsAsFreelancer: {
          where: { status: { in: ['RELEASED', 'COMPLETED'] } },
          take: 5,
          include: { project: { select: { title: true, description: true } } },
        },
      },
    });

    if (!freelancer) {
      throw new NotFoundError('User', session!.userId);
    }

    const projectSkills = parseProjectSkillTags(project.skillTags);
    const pastGigsText = (freelancer.gigs || []).map(
      (g) => `${g.title} ${g.category} ${g.description}`
    );
    const pastContractsText = (freelancer.contractsAsFreelancer || []).map(
      (c) => `${c.project.title} ${c.project.description}`
    );

    // Calculate semantic RAG-grounded match score (Engine 02 · FR-11)
    const matchAnalysis = await matcher.calculateSemanticMatchScore({
      projectTitle: project.title,
      projectDescription: project.description,
      projectSkillTags: projectSkills,
      projectBudget: project.budget,
      bidAmount: validated.bidAmount,
      coverLetter: validated.coverLetter,
      freelancerDevScore: freelancer.devScore,
      pastGigsText,
      pastContractsText,
    });

    const proposal = await prisma.proposal.upsert({
      where: {
        projectId_freelancerId: {
          projectId: validated.projectId,
          freelancerId: session!.userId,
        },
      },
      update: {
        bidAmount: validated.bidAmount,
        coverLetter: validated.coverLetter,
        aiMatchScore: matchAnalysis.compositeScore,
      },
      create: {
        projectId: validated.projectId,
        freelancerId: session!.userId,
        bidAmount: validated.bidAmount,
        coverLetter: validated.coverLetter,
        aiMatchScore: matchAnalysis.compositeScore,
        status: 'PENDING',
      },
      include: {
        freelancer: { select: { id: true, name: true, devScore: true } },
      },
    });

    return NextResponse.json(
      formatSuccessResponse({
        proposal,
        matchAnalysis,
      }),
      { status: 201 }
    );
  } catch (error) {
    const err = formatErrorResponse(error);
    return NextResponse.json(err.body, { status: err.status });
  }
}

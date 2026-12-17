import { cosineSimilarity, embedTexts, normalizeSemanticTokens } from '@/lib/embeddings';

export interface ProjectMatchInput {
  budget: number;
  skillTags: string[];
}

export interface ProposalMatchInput {
  bidAmount: number;
  freelancerSkills: string[];
  devScore: number;
}

export interface MatchScoreResult {
  compositeScore: number;
  subScores: {
    skillScore: number;
    budgetScore: number;
    reputationScore: number;
  };
  weights: {
    skillWeight: number;
    budgetWeight: number;
    reputationWeight: number;
  };
}

export interface ProposalRankingItem {
  id: string;
  compositeScore: number;
  devScore: number;
  submittedAt: Date;
  [key: string]: unknown;
}

export interface SemanticProposalContextInput {
  projectTitle: string;
  projectDescription: string;
  projectSkillTags: string[];
  projectBudget: number;
  bidAmount: number;
  coverLetter: string;
  freelancerDevScore: number;
  pastGigsText?: string[];
  pastContractsText?: string[];
}

export interface SemanticMatchResult extends MatchScoreResult {
  semanticSimilarity: number;
  matchedSignals: string[];
  evidenceSummary: string;
}

export class HeuristicSemanticMatcher {
  private static readonly WEIGHT_SKILL = 0.5;
  private static readonly WEIGHT_BUDGET = 0.3;
  private static readonly WEIGHT_REPUTATION = 0.2;

  calculateMatchScore(
    project: ProjectMatchInput,
    proposal: ProposalMatchInput
  ): MatchScoreResult {
    // 1. Skill Score: Jaccard Set Similarity over normalized tokens
    const projectTags = new Set(project.skillTags.map((t) => t.trim().toLowerCase()));
    const devSkills = new Set(proposal.freelancerSkills.map((s) => s.trim().toLowerCase()));

    let intersectionSize = 0;
    for (const tag of projectTags) {
      if (devSkills.has(tag)) {
        intersectionSize++;
      }
    }

    const unionSize = new Set([...projectTags, ...devSkills]).size;
    const jaccard = unionSize > 0 ? intersectionSize / unionSize : 0.0;
    const skillScore = Number((jaccard * 100).toFixed(2));

    // 2. Budget Score: Bid-to-budget ratio fit
    const budgetRatio = project.budget > 0 ? proposal.bidAmount / project.budget : 0.0;
    let budgetScore = 0.0;

    if (budgetRatio >= 0.5 && budgetRatio <= 1.5) {
      const deviation = Math.abs(budgetRatio - 1.0);
      budgetScore = Math.max(0.0, 100.0 - deviation * 100.0);
    }
    budgetScore = Number(budgetScore.toFixed(2));

    // 3. Reputation Score: Clamped developer score (0 to 100)
    const reputationScore = Math.max(0, Math.min(100, proposal.devScore));

    // 4. Composite Weighted Score
    const compositeRaw =
      HeuristicSemanticMatcher.WEIGHT_SKILL * skillScore +
      HeuristicSemanticMatcher.WEIGHT_BUDGET * budgetScore +
      HeuristicSemanticMatcher.WEIGHT_REPUTATION * reputationScore;

    const compositeScore = Number(compositeRaw.toFixed(2));

    return {
      compositeScore,
      subScores: {
        skillScore,
        budgetScore,
        reputationScore,
      },
      weights: {
        skillWeight: HeuristicSemanticMatcher.WEIGHT_SKILL,
        budgetWeight: HeuristicSemanticMatcher.WEIGHT_BUDGET,
        reputationWeight: HeuristicSemanticMatcher.WEIGHT_REPUTATION,
      },
    };
  }

  /**
   * Computes RAG-grounded semantic alignment between a project spec and a freelancer's
   * cover letter + historical gig/contract track record.
   */
  async calculateSemanticMatchScore(
    input: SemanticProposalContextInput
  ): Promise<SemanticMatchResult> {
    const projectText = `${input.projectTitle} ${input.projectDescription} ${input.projectSkillTags.join(' ')}`;
    const freelancerCorpus = [
      input.coverLetter,
      ...(input.pastGigsText || []),
      ...(input.pastContractsText || []),
    ]
      .filter(Boolean)
      .join('\n');

    const { embeddings } = await embedTexts([projectText, freelancerCorpus]);
    const semanticSimilarity = cosineSimilarity(embeddings[0] || [], embeddings[1] || []);

    const projectTokens = new Set(normalizeSemanticTokens(projectText));
    const freelancerTokens = new Set(normalizeSemanticTokens(freelancerCorpus));
    const matchedSignals: string[] = [];
    for (const tag of input.projectSkillTags) {
      const norm = tag.trim().toLowerCase();
      if (freelancerTokens.has(norm)) {
        matchedSignals.push(tag.trim());
      }
    }
    for (const tok of projectTokens) {
      if (
        tok.length > 2 &&
        freelancerTokens.has(tok) &&
        !matchedSignals.some((m) => m.toLowerCase() === tok)
      ) {
        matchedSignals.push(tok);
      }
      if (matchedSignals.length >= 6) break;
    }

    const baseMatch = this.calculateMatchScore(
      {
        budget: input.projectBudget,
        skillTags: input.projectSkillTags,
      },
      {
        bidAmount: input.bidAmount,
        freelancerSkills: Array.from(freelancerTokens),
        devScore: input.freelancerDevScore,
      }
    );

    const semanticPercent = Number((semanticSimilarity * 100).toFixed(2));
    const blendedSkillScore = Number(
      Math.min(100, 0.35 * baseMatch.subScores.skillScore + 0.65 * semanticPercent).toFixed(2)
    );
    const compositeScore = Number(
      (
        HeuristicSemanticMatcher.WEIGHT_SKILL * blendedSkillScore +
        HeuristicSemanticMatcher.WEIGHT_BUDGET * baseMatch.subScores.budgetScore +
        HeuristicSemanticMatcher.WEIGHT_REPUTATION * baseMatch.subScores.reputationScore
      ).toFixed(2)
    );

    const priorCount = (input.pastGigsText?.length || 0) + (input.pastContractsText?.length || 0);
    const evidenceSummary =
      matchedSignals.length > 0
        ? `Semantic fit ${(semanticSimilarity * 100).toFixed(0)}% across cover letter${priorCount > 0 ? ` & ${priorCount} prior catalog/contract record(s)` : ''} · Matched: ${matchedSignals.slice(0, 4).join(', ')}`
        : `Semantic fit ${(semanticSimilarity * 100).toFixed(0)}% based on domain alignment & budget ratio`;

    return {
      compositeScore,
      subScores: {
        skillScore: blendedSkillScore,
        budgetScore: baseMatch.subScores.budgetScore,
        reputationScore: baseMatch.subScores.reputationScore,
      },
      weights: baseMatch.weights,
      semanticSimilarity,
      matchedSignals: matchedSignals.slice(0, 6),
      evidenceSummary,
    };
  }

  rankProposals<T extends ProposalRankingItem>(proposals: T[]): T[] {
    return [...proposals].sort((a, b) => {
      // 1. Primary: Composite Match Score descending
      if (b.compositeScore !== a.compositeScore) {
        return b.compositeScore - a.compositeScore;
      }
      // 2. Secondary (Tie-breaker): DevScore descending
      if (b.devScore !== a.devScore) {
        return b.devScore - a.devScore;
      }
      // 3. Tertiary: Earlier submission timestamp
      return a.submittedAt.getTime() - b.submittedAt.getTime();
    });
  }
}

export const globalMatcher = new HeuristicSemanticMatcher();

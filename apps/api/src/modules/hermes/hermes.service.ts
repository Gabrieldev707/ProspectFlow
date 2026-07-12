import { HermesContextBuilder, HermesDecisionEngine, QwenAdapter } from "@prospectflow/ai";
import { loadEnv } from "@prospectflow/config";
import {
  ApprovalActionType,
  ApprovalRiskLevel,
  HermesRepository,
  getPrisma,
  type Prisma
} from "@prospectflow/database";
import type { HermesApprovalDTO } from "@prospectflow/shared";
import { NotFoundError } from "../../lib/errors.js";
import { serializeHermesApproval } from "./hermes.serializer.js";

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

const CONTACT_TYPES = new Set(["WHATSAPP", "EMAIL", "INSTAGRAM", "CALL"]);

export class HermesService {
  private get prisma() { return getPrisma(); }

  async analyze(organizationId: string, opportunityId: string): Promise<HermesApprovalDTO> {
    const opportunity = await this.prisma.opportunity.findFirst({
      where: { id: opportunityId, organizationId },
      include: {
        company: { include: { websiteAnalyses: { orderBy: { createdAt: "desc" }, take: 1 } } },
        activities: { orderBy: { createdAt: "desc" }, take: 20 }
      }
    });
    if (!opportunity) throw new NotFoundError("Oportunidade");

    const website = opportunity.company.websiteAnalyses[0];
    const context = new HermesContextBuilder().build({
      organizationId,
      opportunity: {
        id: opportunity.id,
        companyId: opportunity.companyId,
        score: opportunity.score,
        confidence: opportunity.scoreConfidence,
        status: opportunity.status,
        positiveReasons: strings(opportunity.reasonsJson),
        negativeReasons: strings(opportunity.risksJson),
        missingData: strings(opportunity.scoreMissingDataJson),
        recommendedService: opportunity.recommendedService,
        alternativeServices: strings(opportunity.recommendationAlternativesJson),
        recommendationReasons: strings(opportunity.recommendationReasonsJson)
      },
      company: opportunity.company,
      websiteIssues: strings(website?.issuesJson),
      crm: {
        lastActivityAt: opportunity.lastActivityAt,
        previousMessages: opportunity.activities
          .filter((activity) => CONTACT_TYPES.has(activity.type) && activity.description)
          .map((activity) => activity.description ?? ""),
        notes: opportunity.activities
          .filter((activity) => activity.type === "NOTE" && activity.description)
          .map((activity) => activity.description ?? "")
      }
    });
    const deterministic = new HermesDecisionEngine().decide(context);
    const env = loadEnv();
    const drafts = await new QwenAdapter({
      apiKey: env.QWEN_API_KEY,
      model: env.QWEN_MODEL,
      baseUrl: env.QWEN_BASE_URL,
      timeoutMs: env.QWEN_TIMEOUT_MS
    }).generateDrafts(context, deterministic);
    const decision = {
      ...deterministic,
      messageDraft: drafts.messageDraft,
      followUpDraft: drafts.followUpDraft
    };
    const actionType = decision.recommendedAction === "FOLLOW_UP"
      ? ApprovalActionType.SEND_FOLLOW_UP
      : ApprovalActionType.SEND_MESSAGE;
    const riskLevel = decision.priority === "URGENT"
      ? ApprovalRiskLevel.MEDIUM
      : ApprovalRiskLevel.LOW;
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    const created = await new HermesRepository(this.prisma).createDecisionWithApproval({
      organizationId,
      opportunityId: opportunity.id,
      companyId: opportunity.companyId,
      priority: decision.priority,
      recommendedAction: decision.recommendedAction,
      recommendedChannel: decision.recommendedChannel,
      recommendedService: decision.recommendedService,
      alternativeServices: decision.alternativeServices,
      suggestedPriceMin: decision.suggestedPriceRange?.min,
      suggestedPriceMax: decision.suggestedPriceRange?.max,
      priceConfidence: decision.suggestedPriceRange?.confidence,
      priceAssumptions: decision.suggestedPriceRange?.assumptions,
      approachTone: decision.approach.tone,
      mainArgument: decision.approach.mainArgument,
      messageDraft: decision.messageDraft,
      followUpDraft: decision.followUpDraft,
      risks: decision.risks,
      contextSnapshot: JSON.parse(JSON.stringify(context)) as Prisma.InputJsonValue,
      provider: drafts.provider,
      model: drafts.model,
      approval: {
        actionType,
        summary: `${decision.recommendedAction === "FOLLOW_UP" ? "Retomar" : "Contatar"} ${opportunity.company.name} via ${decision.recommendedChannel}`,
        payload: { decision } as unknown as Prisma.InputJsonValue,
        riskLevel,
        expiresAt
      }
    });
    const hydrated = await this.prisma.approvalRequest.findUniqueOrThrow({
      where: { id: created.approvalRequest?.id },
      include: { decision: true, company: true, opportunity: true }
    });
    return serializeHermesApproval(hydrated);
  }

  async pendingApprovals(organizationId: string): Promise<HermesApprovalDTO[]> {
    const approvals = await new HermesRepository(this.prisma).findPendingApprovals(organizationId);
    return approvals.map(serializeHermesApproval);
  }
}

export const hermesService = new HermesService();

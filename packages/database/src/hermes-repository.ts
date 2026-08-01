import {
  type ApprovalActionType,
  type ApprovalRiskLevel,
  ApprovalStatus,
  type HermesActionType,
  type HermesChannel,
  type HermesPriority,
  type Prisma,
  type PrismaClient
} from "@prisma/client";
import { getPrisma } from "./index.js";

export interface CreateHermesDecisionWithApprovalInput {
  organizationId: string;
  opportunityId: string;
  companyId: string;
  priority: HermesPriority;
  recommendedAction: HermesActionType;
  recommendedChannel: HermesChannel;
  recommendedService: string;
  alternativeServices?: string[];
  suggestedPriceMin?: number | string | null;
  suggestedPriceMax?: number | string | null;
  priceConfidence?: string | null;
  priceAssumptions?: string[];
  approachTone: string;
  mainArgument: string;
  messageDraft: string;
  followUpDraft?: string | null;
  risks?: string[];
  contextSnapshot: Prisma.InputJsonValue;
  provider?: string;
  model?: string | null;
  draftFallbackUsed?: boolean;
  draftLatencyMs?: number | null;
  draftPromptVersion?: string;
  draftErrorCode?: string | null;
  approval: {
    actionType: ApprovalActionType;
    summary: string;
    payload: Prisma.InputJsonValue;
    riskLevel?: ApprovalRiskLevel;
    expiresAt?: Date | null;
  };
}

export class HermesOwnershipError extends Error {
  constructor() {
    super("Oportunidade e empresa devem pertencer à mesma organização");
    this.name = "HermesOwnershipError";
  }
}

export class HermesRepository {
  constructor(private readonly prisma: PrismaClient = getPrisma()) {}

  async createDecisionWithApproval(input: CreateHermesDecisionWithApprovalInput) {
    return this.prisma.$transaction(async (tx) => {
      const opportunity = await tx.opportunity.findFirst({
        where: {
          id: input.opportunityId,
          organizationId: input.organizationId,
          companyId: input.companyId,
          company: { organizationId: input.organizationId }
        },
        select: { id: true }
      });
      if (!opportunity) throw new HermesOwnershipError();

      /**
       * Uma empresa tem UMA recomendação vigente por vez.
       *
       * Sem isto, reanalisar a mesma empresa empilhava aprovações: a fila
       * chegou a 27 pendências para 14 empresas, com a BEBUS BAR aparecendo
       * três vezes — uma por e-mail, duas por WhatsApp. O operador aprovaria
       * as duas e abordaria o mesmo dono duas vezes, por canais diferentes e
       * com argumentos diferentes. Isso não confunde o painel, queima o lead.
       *
       * A anterior vira SUPERSEDED, não REJECTED: ninguém a recusou. Ela fica
       * no banco para o histórico do que o Hermes já recomendou.
       */
      await tx.approvalRequest.updateMany({
        where: {
          organizationId: input.organizationId,
          companyId: input.companyId,
          status: ApprovalStatus.PENDING
        },
        data: { status: ApprovalStatus.SUPERSEDED }
      });

      return tx.hermesDecision.create({
        data: {
          organizationId: input.organizationId,
          opportunityId: input.opportunityId,
          companyId: input.companyId,
          priority: input.priority,
          recommendedAction: input.recommendedAction,
          recommendedChannel: input.recommendedChannel,
          recommendedService: input.recommendedService,
          alternativeServices: input.alternativeServices ?? [],
          suggestedPriceMin: input.suggestedPriceMin,
          suggestedPriceMax: input.suggestedPriceMax,
          priceConfidence: input.priceConfidence,
          priceAssumptions: input.priceAssumptions ?? [],
          approachTone: input.approachTone,
          mainArgument: input.mainArgument,
          messageDraft: input.messageDraft,
          followUpDraft: input.followUpDraft,
          risks: input.risks ?? [],
          contextSnapshot: input.contextSnapshot,
          provider: input.provider ?? "QWEN",
          model: input.model,
          draftFallbackUsed: input.draftFallbackUsed ?? false,
          draftLatencyMs: input.draftLatencyMs,
          draftPromptVersion: input.draftPromptVersion ?? "hermes-draft-v1",
          draftErrorCode: input.draftErrorCode,
          approvalRequest: {
            create: {
              organizationId: input.organizationId,
              opportunityId: input.opportunityId,
              companyId: input.companyId,
              actionType: input.approval.actionType,
              summary: input.approval.summary,
              payload: input.approval.payload,
              riskLevel: input.approval.riskLevel,
              expiresAt: input.approval.expiresAt
            }
          }
        },
        include: { approvalRequest: true }
      });
    });
  }

  async findPendingApprovals(organizationId: string) {
    const now = new Date();
    return this.prisma.approvalRequest.findMany({
      where: {
        organizationId,
        status: ApprovalStatus.PENDING,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }]
      },
      include: {
        decision: true,
        company: true,
        opportunity: true
      },
      orderBy: [{ riskLevel: "desc" }, { createdAt: "asc" }]
    });
  }

  async approveRequest(
    organizationId: string,
    approvalId: string,
    approvedPayload?: Prisma.InputJsonValue
  ) {
    return this.prisma.$transaction(async (tx) => {
      const approval = await tx.approvalRequest.findFirst({
        where: { id: approvalId, organizationId, status: ApprovalStatus.PENDING }
      });
      if (!approval) return null;
      if (approval.expiresAt && approval.expiresAt <= new Date()) {
        await tx.approvalRequest.update({
          where: { id: approval.id },
          data: { status: ApprovalStatus.EXPIRED }
        });
        return null;
      }

      const changed = await tx.approvalRequest.updateMany({
        where: { id: approval.id, organizationId, status: ApprovalStatus.PENDING },
        data: {
          status: ApprovalStatus.APPROVED,
          approvedAt: new Date(),
          ...(approvedPayload === undefined ? {} : { approvedPayload })
        }
      });
      if (changed.count !== 1) return null;
      return tx.approvalRequest.findUnique({
        where: { id: approval.id },
        include: { decision: true, company: true, opportunity: true }
      });
    });
  }

  async rejectRequest(organizationId: string, approvalId: string, reason: string) {
    return this.prisma.$transaction(async (tx) => {
      const changed = await tx.approvalRequest.updateMany({
        where: { id: approvalId, organizationId, status: ApprovalStatus.PENDING },
        data: {
          status: ApprovalStatus.REJECTED,
          rejectionReason: reason,
          rejectedAt: new Date()
        }
      });
      if (changed.count !== 1) return null;
      return tx.approvalRequest.findUnique({
        where: { id: approvalId },
        include: { decision: true, company: true, opportunity: true }
      });
    });
  }
}

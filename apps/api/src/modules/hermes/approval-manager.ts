import {
  AgentExecutionStatus,
  ApprovalStatus,
  getPrisma,
  OpportunityStatus,
  type Prisma
} from "@prospectflow/database";
import { ConflictError, NotFoundError } from "../../lib/errors.js";
import { serializeHermesApproval } from "./hermes.serializer.js";

function addBusinessDays(date: Date, amount: number): Date {
  const result = new Date(date);
  let added = 0;
  while (added < amount) {
    result.setDate(result.getDate() + 1);
    const day = result.getDay();
    if (day !== 0 && day !== 6) added += 1;
  }
  return result;
}

function activityType(channel: string): "WHATSAPP" | "EMAIL" | "INSTAGRAM" | "CALL" {
  return channel === "PHONE" ? "CALL" : channel as "WHATSAPP" | "EMAIL" | "INSTAGRAM";
}

export class ApprovalManager {
  private get prisma() { return getPrisma(); }

  async approve(organizationId: string, userId: string, approvalId: string, editedMessage?: string) {
    const approved = await this.prisma.$transaction(async (tx) => {
      const approval = await tx.approvalRequest.findFirst({
        where: { id: approvalId, organizationId },
        include: { decision: true, company: true, opportunity: true }
      });
      if (!approval) throw new NotFoundError("Aprovação");
      if (approval.status !== ApprovalStatus.PENDING) throw new ConflictError("Esta aprovação já foi processada");
      if (approval.expiresAt && approval.expiresAt <= new Date()) {
        await tx.approvalRequest.update({ where: { id: approval.id }, data: { status: ApprovalStatus.EXPIRED } });
        throw new ConflictError("Esta aprovação expirou");
      }
      if (
        approval.opportunity.status === OpportunityStatus.WON ||
        approval.opportunity.status === OpportunityStatus.LOST ||
        approval.opportunity.status === OpportunityStatus.ARCHIVED
      ) {
        throw new ConflictError("Oportunidades encerradas não podem receber contato automático");
      }

      const now = new Date();
      const message = editedMessage?.trim()
        || (approval.actionType === "SEND_FOLLOW_UP" ? approval.decision.followUpDraft : approval.decision.messageDraft)
        || approval.decision.messageDraft;
      const followUpAt = addBusinessDays(now, 4);
      const updated = await tx.approvalRequest.update({
        where: { id: approval.id },
        data: {
          status: ApprovalStatus.APPROVED,
          approvedAt: now,
          approvedPayload: { message, channel: approval.decision.recommendedChannel }
        },
        include: { decision: true, company: true, opportunity: true }
      });
      await tx.opportunity.update({
        where: { id: approval.opportunityId },
        data: {
          status: OpportunityStatus.CONTACTED,
          contactedAt: approval.opportunity.contactedAt ?? now,
          lastContactAt: now,
          lastActivityAt: now
        }
      });
      await tx.cRMActivity.createMany({
        data: [
          {
            organizationId,
            opportunityId: approval.opportunityId,
            userId,
            type: activityType(approval.decision.recommendedChannel),
            title: `Contato Hermes aprovado via ${approval.decision.recommendedChannel}`,
            description: message,
            completedAt: now,
            metadataJson: { hermesDecisionId: approval.decisionId, approvalId: approval.id, userApproved: true }
          },
          {
            organizationId,
            opportunityId: approval.opportunityId,
            userId,
            type: "FOLLOW_UP",
            title: "Follow-up Hermes",
            description: approval.decision.followUpDraft,
            scheduledAt: followUpAt,
            metadataJson: { hermesDecisionId: approval.decisionId, approvalId: approval.id }
          }
        ]
      });
      await tx.agentExecution.create({
        data: {
          organizationId,
          decisionId: approval.decisionId,
          approvalId: approval.id,
          opportunityId: approval.opportunityId,
          companyId: approval.companyId,
          actionType: approval.actionType,
          status: AgentExecutionStatus.COMPLETED,
          executedChannel: approval.decision.recommendedChannel,
          finishedAt: now
        }
      });
      return updated;
    }, { isolationLevel: "Serializable" as Prisma.TransactionIsolationLevel });
    return serializeHermesApproval(approved);
  }

  async reject(organizationId: string, approvalId: string, reason: string) {
    const repositoryResult = await this.prisma.$transaction(async (tx) => {
      const approval = await tx.approvalRequest.findFirst({
        where: { id: approvalId, organizationId, status: ApprovalStatus.PENDING },
        include: { decision: true, company: true, opportunity: true }
      });
      if (!approval) throw new NotFoundError("Aprovação pendente");
      return tx.approvalRequest.update({
        where: { id: approval.id },
        data: { status: ApprovalStatus.REJECTED, rejectionReason: reason, rejectedAt: new Date() },
        include: { decision: true, company: true, opportunity: true }
      });
    });
    return serializeHermesApproval(repositoryResult);
  }
}

export const approvalManager = new ApprovalManager();

import { getPrisma, type Prisma } from "@prospectflow/database";
import {
  OPPORTUNITY_STATUS_LABELS,
  OpportunityStatus,
  type OpportunityDTO,
  type OpportunityStatus as OpportunityStatusValue,
  type OpportunityTransitionOptionDTO,
  type TransitionOpportunityInput
} from "@prospectflow/shared";
import { ConflictError, NotFoundError, ValidationError } from "../../lib/errors.js";
import { serializeOpportunity } from "../../lib/serializers.js";

const TRANSITIONS: Record<OpportunityStatusValue, OpportunityStatusValue[]> = {
  NEW: [OpportunityStatus.REVIEWED, OpportunityStatus.CONTACT_READY],
  REVIEWED: [OpportunityStatus.CONTACT_READY, OpportunityStatus.ARCHIVED],
  CONTACT_READY: [OpportunityStatus.CONTACTED, OpportunityStatus.ARCHIVED],
  CONTACTED: [
    OpportunityStatus.REPLIED,
    OpportunityStatus.CONTACT_READY,
    OpportunityStatus.LOST
  ],
  REPLIED: [
    OpportunityStatus.MEETING,
    OpportunityStatus.CONTACTED,
    OpportunityStatus.LOST
  ],
  MEETING: [
    OpportunityStatus.PROPOSAL,
    OpportunityStatus.REPLIED,
    OpportunityStatus.LOST
  ],
  PROPOSAL: [
    OpportunityStatus.WON,
    OpportunityStatus.MEETING,
    OpportunityStatus.LOST
  ],
  WON: [OpportunityStatus.ARCHIVED],
  LOST: [OpportunityStatus.CONTACT_READY],
  ARCHIVED: []
};

const CRITICAL_TARGETS = new Set<OpportunityStatusValue>([
  OpportunityStatus.WON,
  OpportunityStatus.LOST,
  OpportunityStatus.ARCHIVED
]);

export function allowedTransitionsFor(
  status: OpportunityStatusValue
): OpportunityStatusValue[] {
  return [...TRANSITIONS[status]];
}

export function isOpportunityTransitionAllowed(
  from: OpportunityStatusValue,
  to: OpportunityStatusValue
): boolean {
  return from === to || TRANSITIONS[from].includes(to);
}

export function transitionRequiresConfirmation(
  status: OpportunityStatusValue
): boolean {
  return CRITICAL_TARGETS.has(status);
}

export class OpportunityStatusTransitionService {
  private get prisma() {
    return getPrisma();
  }

  async options(
    organizationId: string,
    opportunityId: string
  ): Promise<OpportunityTransitionOptionDTO[]> {
    const opportunity = await this.prisma.opportunity.findFirst({
      where: { id: opportunityId, organizationId },
      select: { status: true }
    });
    if (!opportunity) throw new NotFoundError("Oportunidade");

    return allowedTransitionsFor(opportunity.status as OpportunityStatusValue).map(
      (status) => ({
        status,
        label: OPPORTUNITY_STATUS_LABELS[status],
        requiresConfirmation: transitionRequiresConfirmation(status)
      })
    );
  }

  async transition(
    organizationId: string,
    opportunityId: string,
    userId: string | null,
    input: TransitionOpportunityInput
  ): Promise<OpportunityDTO> {
    return this.prisma.$transaction(async (transaction) => {
      const opportunity = await transaction.opportunity.findFirst({
        where: { id: opportunityId, organizationId },
        include: { company: true }
      });
      if (!opportunity) throw new NotFoundError("Oportunidade");

      const from = opportunity.status as OpportunityStatusValue;
      const to = input.to;
      if (from === to) return serializeOpportunity(opportunity);
      if (!isOpportunityTransitionAllowed(from, to)) {
        throw new ConflictError(
          `Transição inválida: ${OPPORTUNITY_STATUS_LABELS[from]} → ${OPPORTUNITY_STATUS_LABELS[to]}`
        );
      }
      if (transitionRequiresConfirmation(to) && !input.confirmed) {
        throw new ValidationError(
          `Confirme a mudança para ${OPPORTUNITY_STATUS_LABELS[to]}`
        );
      }
      if (to === OpportunityStatus.LOST && !input.lossReason?.trim()) {
        throw new ValidationError("Informe o motivo da perda");
      }

      const occurredAt = new Date();
      const updated = await transaction.opportunity.update({
        where: { id: opportunity.id },
        data: {
          status: to,
          lastActivityAt: occurredAt,
          ...(to === OpportunityStatus.CONTACTED
            ? { lastContactAt: occurredAt, contactedAt: opportunity.contactedAt ?? occurredAt }
            : {}),
          ...(to === OpportunityStatus.REPLIED
            ? { repliedAt: opportunity.repliedAt ?? occurredAt }
            : {}),
          ...(to === OpportunityStatus.MEETING
            ? { meetingAt: opportunity.meetingAt ?? occurredAt }
            : {}),
          ...(to === OpportunityStatus.PROPOSAL
            ? { proposalAt: opportunity.proposalAt ?? occurredAt }
            : {}),
          ...(to === OpportunityStatus.WON
            ? { wonAt: opportunity.wonAt ?? occurredAt }
            : {}),
          ...(to === OpportunityStatus.LOST
            ? {
                lostAt: opportunity.lostAt ?? occurredAt,
                lostReason: input.lossReason?.trim() ?? null
              }
            : from === OpportunityStatus.LOST
              ? { lostReason: null }
              : {}),
          activities: {
            create: {
              organizationId,
              userId,
              type: "STATUS_CHANGE",
              title: `Status alterado: ${OPPORTUNITY_STATUS_LABELS[from]} → ${OPPORTUNITY_STATUS_LABELS[to]}`,
              description: input.note?.trim() || null,
              metadataJson: {
                from,
                to,
                occurredAt: occurredAt.toISOString(),
                note: input.note?.trim() || null,
                lossReason: to === OpportunityStatus.LOST
                  ? input.lossReason?.trim() ?? null
                  : null
              }
            }
          }
        },
        include: { company: true }
      });

      return serializeOpportunity(updated);
    }, { isolationLevel: "Serializable" as Prisma.TransactionIsolationLevel });
  }
}

export const opportunityStatusTransitionService =
  new OpportunityStatusTransitionService();

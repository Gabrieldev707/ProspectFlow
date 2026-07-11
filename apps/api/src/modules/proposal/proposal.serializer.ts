import {
  type Company,
  type Prisma,
  type Proposal,
  type ProposalEvent,
  type ProposalItem,
  type ProposalTimelineItem
} from "@prospectflow/database";
import {
  type ProposalDTO,
  type ProposalEventDTO,
  type ProposalItemDTO,
  type ProposalItemType,
  type ProposalListItemDTO,
  type ProposalStatus,
  type ProposalTimelineItemDTO,
  type RecommendedService
} from "@prospectflow/shared";

function decimalToNumber(value: Prisma.Decimal | null): number | null {
  return value === null ? null : Number(value.toString());
}

function toStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

export function serializeProposalItem(item: ProposalItem): ProposalItemDTO {
  return {
    id: item.id,
    type: item.type as ProposalItemType,
    name: item.name,
    description: item.description,
    quantity: Number(item.quantity.toString()),
    unitPrice: Number(item.unitPrice.toString()),
    total: Number(item.total.toString()),
    included: item.included,
    position: item.position
  };
}

export function serializeTimelineItem(
  item: ProposalTimelineItem
): ProposalTimelineItemDTO {
  return {
    id: item.id,
    phase: item.phase,
    description: item.description,
    estimatedDays: item.estimatedDays,
    position: item.position
  };
}

export function serializeProposalEvent(
  event: ProposalEvent & { user?: { name: string } | null }
): ProposalEventDTO {
  return {
    id: event.id,
    type: event.type,
    fromStatus: event.fromStatus as ProposalStatus | null,
    toStatus: event.toStatus as ProposalStatus | null,
    description: event.description,
    userName: event.user?.name ?? null,
    createdAt: event.createdAt.toISOString()
  };
}

export function serializeProposal(
  proposal: Proposal & {
    company: Company;
    items: ProposalItem[];
    timeline: ProposalTimelineItem[];
    events: (ProposalEvent & { user?: { name: string } | null })[];
  }
): ProposalDTO {
  return {
    id: proposal.id,
    number: proposal.number,
    title: proposal.title,
    status: proposal.status as ProposalStatus,
    companyId: proposal.companyId,
    companyName: proposal.company.name,
    opportunityId: proposal.opportunityId,
    recommendedService: proposal.recommendedService as RecommendedService,
    selectedService: proposal.selectedService as RecommendedService,
    currency: proposal.currency,
    subtotal: Number(proposal.subtotal.toString()),
    discountValue: Number(proposal.discountValue.toString()),
    total: Number(proposal.total.toString()),
    upfrontPercentage: proposal.upfrontPercentage,
    installmentCount: proposal.installmentCount,
    installmentValue: decimalToNumber(proposal.installmentValue),
    maintenanceValue: decimalToNumber(proposal.maintenanceValue),
    deliveryDays: proposal.deliveryDays,
    validUntil: proposal.validUntil ? proposal.validUntil.toISOString() : null,
    executiveSummary: proposal.executiveSummary,
    diagnosis: proposal.diagnosis,
    recommendedSolution: proposal.recommendedSolution,
    assumptions: toStringArray(proposal.assumptionsJson),
    exclusions: toStringArray(proposal.exclusionsJson),
    nextSteps: toStringArray(proposal.nextStepsJson),
    terms: proposal.terms,
    internalNotes: proposal.internalNotes,
    contentGeneratedAt: proposal.aiGeneratedAt
      ? proposal.aiGeneratedAt.toISOString()
      : null,
    sentAt: proposal.sentAt ? proposal.sentAt.toISOString() : null,
    acceptedAt: proposal.acceptedAt ? proposal.acceptedAt.toISOString() : null,
    rejectedAt: proposal.rejectedAt ? proposal.rejectedAt.toISOString() : null,
    createdAt: proposal.createdAt.toISOString(),
    updatedAt: proposal.updatedAt.toISOString(),
    items: [...proposal.items]
      .sort((a, b) => a.position - b.position)
      .map(serializeProposalItem),
    timeline: [...proposal.timeline]
      .sort((a, b) => a.position - b.position)
      .map(serializeTimelineItem),
    events: proposal.events.map(serializeProposalEvent)
  };
}

export function serializeProposalListItem(
  proposal: Proposal & { company: { name: string } }
): ProposalListItemDTO {
  return {
    id: proposal.id,
    number: proposal.number,
    title: proposal.title,
    companyId: proposal.companyId,
    companyName: proposal.company.name,
    selectedService: proposal.selectedService as RecommendedService,
    total: Number(proposal.total.toString()),
    status: proposal.status as ProposalStatus,
    validUntil: proposal.validUntil ? proposal.validUntil.toISOString() : null,
    createdAt: proposal.createdAt.toISOString()
  };
}

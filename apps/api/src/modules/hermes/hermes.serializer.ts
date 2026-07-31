import {
  hermesContactDecisionSchema,
  resolveWhatsappTarget,
  type HermesApprovalDTO,
  type HermesContactDecisionDTO
} from "@prospectflow/shared";

type ApprovalRecord = {
  id: string;
  decisionId: string;
  opportunityId: string;
  companyId: string;
  actionType: string;
  summary: string;
  riskLevel: string;
  status: string;
  payload: unknown;
  createdAt: Date;
  expiresAt: Date | null;
  company: { name: string; phone: string | null; whatsapp: string | null; email: string | null; instagramUrl: string | null };
  decision: {
    id: string;
    priority: string;
    recommendedAction: string;
    recommendedChannel: string;
    recommendedService: string;
    alternativeServices: string[];
    suggestedPriceMin: { toNumber(): number } | null;
    suggestedPriceMax: { toNumber(): number } | null;
    priceConfidence: string | null;
    priceAssumptions: string[];
    approachTone: string;
    mainArgument: string;
    messageDraft: string;
    followUpDraft: string | null;
    risks: string[];
    provider: string;
    model: string | null;
    draftFallbackUsed: boolean;
    draftLatencyMs: number | null;
    draftPromptVersion: string;
    draftErrorCode: string | null;
  };
};

function decisionFromPayload(payload: unknown): HermesContactDecisionDTO | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const parsed = hermesContactDecisionSchema.safeParse((payload as Record<string, unknown>).decision);
  return parsed.success ? parsed.data : null;
}

/**
 * A confiança do canal é DERIVADA da empresa — nunca lida do payload gravado.
 *
 * Dois motivos. Primeiro, as decisões já persistidas não têm o campo, e o default
 * do schema ("CONFIRMED") mentiria justamente sobre os leads inferidos. Segundo,
 * derivar mantém a flag viva: se amanhã um scan de site confirmar o WhatsApp
 * daquela empresa, a aprovação deixa de ser "inferida" sozinha, em vez de ficar
 * presa a um retrato do passado.
 */
function channelConfidenceFor(
  channel: string,
  company: ApprovalRecord["company"]
): HermesContactDecisionDTO["channelConfidence"] {
  if (channel !== "WHATSAPP") return "CONFIRMED";
  return resolveWhatsappTarget(company)?.confirmed === false ? "INFERRED" : "CONFIRMED";
}

export function serializeHermesApproval(record: ApprovalRecord): HermesApprovalDTO {
  const payloadDecision = decisionFromPayload(record.payload);
  const baseDecision: HermesContactDecisionDTO = payloadDecision ?? hermesContactDecisionSchema.parse({
    opportunityId: record.opportunityId,
    priority: record.decision.priority,
    recommendedAction: record.decision.recommendedAction,
    recommendedChannel: record.decision.recommendedChannel,
    recommendedService: record.decision.recommendedService,
    alternativeServices: record.decision.alternativeServices,
    suggestedPriceRange: record.decision.suggestedPriceMin && record.decision.suggestedPriceMax ? {
      min: record.decision.suggestedPriceMin.toNumber(),
      max: record.decision.suggestedPriceMax.toNumber(),
      currency: "BRL",
      confidence: record.decision.priceConfidence ?? "LOW",
      assumptions: record.decision.priceAssumptions
    } : undefined,
    approach: {
      tone: record.decision.approachTone,
      mainArgument: record.decision.mainArgument,
      secondaryArguments: [],
      cta: "Posso te mostrar uma ideia rápida?"
    },
    messageDraft: record.decision.messageDraft,
    followUpDraft: record.decision.followUpDraft ?? undefined,
    risks: record.decision.risks,
    requiresApproval: true
  });

  const decision: HermesContactDecisionDTO = {
    ...baseDecision,
    channelConfidence: channelConfidenceFor(baseDecision.recommendedChannel, record.company)
  };

  return {
    id: record.id,
    decisionId: record.decisionId,
    opportunityId: record.opportunityId,
    companyId: record.companyId,
    actionType: record.actionType as HermesApprovalDTO["actionType"],
    summary: record.summary,
    riskLevel: record.riskLevel as HermesApprovalDTO["riskLevel"],
    status: record.status as HermesApprovalDTO["status"],
    createdAt: record.createdAt.toISOString(),
    expiresAt: record.expiresAt?.toISOString() ?? null,
    company: record.company,
    decision: {
      ...decision,
      id: record.decision.id,
      provider: record.decision.provider,
      model: record.decision.model,
      draftFallbackUsed: record.decision.draftFallbackUsed,
      draftLatencyMs: record.decision.draftLatencyMs,
      draftPromptVersion: record.decision.draftPromptVersion,
      draftErrorCode: record.decision.draftErrorCode
    }
  };
}

import {
  hermesContactDecisionSchema,
  type HermesContactDecisionDTO,
  type HermesOpportunityContextDTO
} from "@prospectflow/shared";

type PriceRule = { min: number; max: number; assumptions: string[] };

const PRICE_RULES: Record<string, PriceRule> = {
  LANDING_PAGE: { min: 1800, max: 3500, assumptions: ["Até 7 seções", "Formulário de contato", "Mapa e botão de WhatsApp"] },
  INSTITUTIONAL_WEBSITE: { min: 3500, max: 7500, assumptions: ["Até 7 páginas", "Formulário de contato", "Mapa, SEO técnico e responsividade"] },
  WEBSITE_REDESIGN: { min: 2800, max: 6000, assumptions: ["Revisão de até 7 páginas", "Melhorias de conversão", "Preservação do conteúdo válido"] },
  BOOKING_SYSTEM: { min: 4500, max: 9000, assumptions: ["Agenda online", "Confirmação de solicitação", "Painel administrativo básico"] },
  CLINIC_SYSTEM: { min: 7500, max: 18000, assumptions: ["Agenda e cadastro de pacientes", "Perfis de acesso", "Escopo sujeito a requisitos regulatórios"] },
  CRM: { min: 6000, max: 15000, assumptions: ["Funil comercial", "Cadastro de contatos", "Relatórios essenciais"] }
};

function priorityFor(score: number, confidence: string): HermesContactDecisionDTO["priority"] {
  if (score >= 85 && confidence === "HIGH") return "URGENT";
  if (score >= 70) return "HIGH";
  if (score >= 45) return "MEDIUM";
  return "LOW";
}

function channelFor(company: HermesOpportunityContextDTO["company"]): HermesContactDecisionDTO["recommendedChannel"] {
  if (company.whatsapp) return "WHATSAPP";
  if (company.instagramUrl) return "INSTAGRAM";
  if (company.email) return "EMAIL";
  return "PHONE";
}

function serviceLabel(service: string): string {
  return service.toLocaleLowerCase("pt-BR").replaceAll("_", " ");
}

export class HermesDecisionEngine {
  decide(context: HermesOpportunityContextDTO): HermesContactDecisionDTO {
    const hasContact = Boolean(
      context.company.whatsapp || context.company.instagramUrl || context.company.email || context.company.phone
    );
    const terminal = context.opportunity.status === "WON" || context.opportunity.status === "LOST" || context.opportunity.status === "ARCHIVED";
    const hasPreviousContact = context.crm.previousMessages.length > 0 || ["CONTACTED", "REPLIED"].includes(context.opportunity.status);
    const recommendedAction: HermesContactDecisionDTO["recommendedAction"] = terminal
      ? "ARCHIVE"
      : !hasContact
        ? "RESEARCH"
        : hasPreviousContact
          ? "FOLLOW_UP"
          : "CONTACT";
    const channel = channelFor(context.company);
    const priority = priorityFor(context.opportunity.score, context.opportunity.confidence);
    const tone: HermesContactDecisionDTO["approach"]["tone"] = priority === "URGENT"
      ? "DIRECT"
      : context.company.rating && context.company.rating >= 4.5
        ? "FRIENDLY"
        : "CONSULTATIVE";
    const service = context.recommendation.primaryService;
    const priceRule = PRICE_RULES[service] ?? {
      min: 3000,
      max: 8000,
      assumptions: ["Escopo inicial sujeito a diagnóstico", "Implantação em etapas", "Integrações orçadas separadamente"]
    };
    const mainArgument = context.opportunity.positiveReasons[0]
      ?? context.recommendation.reasons[0]
      ?? `Melhorar a presença digital da ${context.company.name}`;
    const cta = "Posso te mostrar uma ideia rápida, sem compromisso?";
    const firstDraft = `Olá! Encontrei a ${context.company.name} e identifiquei uma oportunidade de melhorar a presença digital de vocês com ${serviceLabel(service)}. ${cta}`;
    const followUpDraft = `Olá! Retomando meu contato sobre a ${context.company.name}. Se fizer sentido, posso compartilhar a ideia em poucos minutos.`;

    return hermesContactDecisionSchema.parse({
      opportunityId: context.opportunityId,
      priority,
      recommendedAction,
      recommendedChannel: channel,
      recommendedService: service,
      alternativeServices: context.recommendation.alternatives,
      suggestedPriceRange: {
        ...priceRule,
        currency: "BRL",
        confidence: context.opportunity.confidence
      },
      approach: {
        tone,
        mainArgument,
        secondaryArguments: context.opportunity.positiveReasons.slice(1, 3),
        cta
      },
      messageDraft: firstDraft,
      followUpDraft,
      risks: [
        ...context.opportunity.negativeReasons,
        ...(hasContact ? [] : ["Nenhum canal confirmado; pesquisar antes de abordar"]),
        ...(context.opportunity.confidence === "LOW" ? ["Baixa confiança nos dados disponíveis"] : [])
      ],
      requiresApproval: true
    });
  }
}

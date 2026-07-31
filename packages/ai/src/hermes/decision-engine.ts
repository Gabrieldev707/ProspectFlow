import {
  isServiceSold,
  quoteForOutreach,
  resolveWhatsappTarget,
  type HermesContactDecisionDTO,
  type HermesOpportunityContextDTO,
  type PricingPolicy,
  hermesContactDecisionSchema
} from "@prospectflow/shared";

function priorityFor(score: number, confidence: string): HermesContactDecisionDTO["priority"] {
  if (score >= 85 && confidence === "HIGH") return "URGENT";
  if (score >= 70) return "HIGH";
  if (score >= 45) return "MEDIUM";
  return "LOW";
}

/**
 * O canal segue o alcance real, não a presença literal do campo `whatsapp`.
 *
 * A Receita — hoje a fonte principal de leads — entrega telefone e grava
 * whatsapp: null sempre. Exigir o campo preenchido fazia TODO lead da Receita
 * cair em "PHONE": o Hermes mandava ligar para a barbearia em vez de mandar
 * mensagem. resolveWhatsappTarget() promove celular a alvo de WhatsApp (e só
 * celular — fixo continua sendo ligação).
 */
function channelFor(company: HermesOpportunityContextDTO["company"]): HermesContactDecisionDTO["recommendedChannel"] {
  if (resolveWhatsappTarget(company)) return "WHATSAPP";
  if (company.instagramUrl) return "INSTAGRAM";
  if (company.email) return "EMAIL";
  return "PHONE";
}

function serviceLabel(service: string): string {
  return service.toLocaleLowerCase("pt-BR").replaceAll("_", " ");
}

export class HermesDecisionEngine {
  /**
   * Política de preço do operador (custo/hora, ticket mínimo, margem).
   * Ver pricing-catalog.ts — o default já vem da tabela dele.
   */
  constructor(private readonly pricing: Partial<PricingPolicy> = {}) {}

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
    const whatsappTarget = resolveWhatsappTarget(context.company);
    const priority = priorityFor(context.opportunity.score, context.opportunity.confidence);
    const tone: HermesContactDecisionDTO["approach"]["tone"] = priority === "URGENT"
      ? "DIRECT"
      : context.company.rating && context.company.rating >= 4.5
        ? "FRIENDLY"
        : "CONSULTATIVE";
    // O motor de recomendação pode sugerir algo que o operador não entrega.
    // Nesse caso caímos no serviço-âncora que ele vende, em vez de prometer o
    // que não existe.
    const recommended = context.recommendation.primaryService;
    const service = isServiceSold(recommended) ? recommended : "LANDING_PAGE";

    // MOMENTO DA ABORDAGEM: o escopo é DESCONHECIDO — não houve conversa com a
    // empresa. Não dá para saber se tem conteúdo pronto, se quer animações, se
    // precisa de integração. Portanto: âncora preliminar, confiança LOW, e a
    // faixa vem sem os modificadores de escopo. O preço fecha na PROPOSTA,
    // depois do diagnóstico.
    const quote = quoteForOutreach(service, this.pricing);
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
      // INFERRED apenas quando escolhemos WhatsApp por dedução (celular sem
      // confirmação). Nos demais canais existe um endereço real e confirmado.
      channelConfidence:
        channel === "WHATSAPP" && whatsappTarget?.confirmed === false
          ? "INFERRED"
          : "CONFIRMED",
      recommendedService: service,
      alternativeServices: context.recommendation.alternatives,
      suggestedPriceRange: {
        min: quote.rangeMin,
        // Projeto sem teto (e-commerce, sistema sob medida) não recebe um
        // máximo inventado: usamos o piso de entrada como referência e o
        // gatilho de revisão manual carrega o resto.
        max: quote.rangeMax ?? quote.rangeMin,
        assumptions: [
          `Piso: ${quote.floorExplanation}`,
          "Faixa preliminar — escopo a confirmar em diagnóstico",
          ...(quote.requiresManualReview ? quote.manualReviewReasons : []),
          ...(quote.exclusions.length > 0
            ? [`Não incluso: ${quote.exclusions.join(", ")}`]
            : [])
        ],
        currency: quote.currency,
        confidence: quote.confidence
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
        // Honestidade sobre a inferência: o número é celular, mas ninguém
        // confirmou que tem WhatsApp. O operador precisa saber disso ANTES de
        // mandar mensagem — não depois de o número não existir.
        ...(channel === "WHATSAPP" && whatsappTarget?.confirmed === false
          ? ["WhatsApp inferido do celular — não confirmado por nenhuma fonte"]
          : []),
        ...(context.opportunity.confidence === "LOW" ? ["Baixa confiança nos dados disponíveis"] : [])
      ],
      requiresApproval: true
    });
  }
}

import {
  DEFAULT_PRICING_POLICY,
  findService,
  MANUAL_REVIEW_TRIGGERS,
  SCOPE_MODIFIERS,
  type PricingPolicy,
  type ScopeModifier,
  type ServiceDefinition
} from "./pricing-catalog.js";

/**
 * Motor de precificação — implementa o "Modelo de Precificação do Hermes/Ever".
 *
 * Fórmula do operador:
 *   Preço = MAIOR valor entre (piso real) e (preço-base ajustado por escopo)
 *   Piso  = horas × custo/hora + margem de segurança, nunca abaixo do ticket mínimo
 *
 * Três regras que este motor NÃO negocia:
 *
 *   1. SEM TETO ARTIFICIAL. Projeto complexo não tem "máximo" — tem gatilho de
 *      REVISÃO MANUAL. Acima dele, o Hermes não fecha sozinho.
 *   2. O PISO SEMPRE VENCE. Desconto nenhum passa por baixo dele.
 *   3. SÓ PRECIFICA O QUE SE VENDE. Serviço marcado como não-vendido é
 *      recusado, não estimado.
 *
 * ────────────────────────────────────────────────────────────────────────────
 * DOIS MOMENTOS DE PREÇO — não confundir:
 *
 *   ABORDAGEM (Hermes, mensagem fria): o escopo é DESCONHECIDO. Não houve
 *   conversa. Aqui só cabe uma âncora preliminar, com confiança baixa e aviso
 *   explícito de "a confirmar em diagnóstico". Passar `scope: {}`.
 *
 *   PROPOSTA (pós-diagnóstico): as 11 perguntas de escopo foram respondidas.
 *   Aí sim os modificadores entram e o preço fecha. Passar o `ScopeInput` real.
 * ────────────────────────────────────────────────────────────────────────────
 */

export type ScopeInput = Partial<Record<keyof typeof SCOPE_MODIFIERS, boolean>> & {
  /** Rodadas de alteração além das 2 inclusas — cobrança adicional. */
  extraRevisionRounds?: number;
};

export interface AppliedAdjustment {
  id: string;
  label: string;
  pctMin: number;
  pctMax: number;
  note?: string;
}

export interface PriceQuote {
  service: string;
  serviceLabel: string;
  /** Falso ⇒ o operador não entrega isto. Não há preço. */
  sold: boolean;

  /** Âncora antes dos ajustes. */
  basePrice: number;
  /** Piso real: nada desce abaixo disto. */
  floor: number;
  floorExplanation: string;

  adjustments: AppliedAdjustment[];

  rangeMin: number;
  /** `null` = SEM TETO (projeto complexo). Não é omissão: é a política. */
  rangeMax: number | null;
  suggested: number;

  confidence: "LOW" | "MEDIUM" | "HIGH";
  /** true ⇒ o Hermes NÃO pode fechar sozinho. */
  requiresManualReview: boolean;
  manualReviewReasons: string[];

  /** O que NÃO está incluso — a saída obrigatória exige listar. */
  exclusions: string[];
  currency: "BRL";
}

function roundTo50(value: number): number {
  return Math.round(value / 50) * 50;
}

function hoursFor(service: ServiceDefinition, policy: PricingPolicy): number | null {
  if (service.hoursMin === undefined || service.hoursMax === undefined) return null;
  if (policy.hoursBasis === "optimistic") return service.hoursMin;
  if (policy.hoursBasis === "pessimistic") return service.hoursMax;
  return (service.hoursMin + service.hoursMax) / 2;
}

/**
 * Piso real = horas × custo/hora × (1 + margem), nunca abaixo do ticket mínimo
 * geral nem do mínimo de entrada do serviço.
 *
 * NOTA: o "Mínimo" declarado na tabela do operador NÃO entra aqui de propósito.
 * Em 6 dos 7 serviços simples ele fica ABAIXO do custo calculado (ex.: landing
 * page simples com mínimo de R$ 700, quando 18h — o melhor caso — já custam
 * R$ 828). Usá-lo como piso desprotegeria exatamente o que o piso existe para
 * proteger. Ele fica registrado no catálogo apenas como referência histórica.
 */
function computeFloor(
  service: ServiceDefinition,
  policy: PricingPolicy
): { floor: number; explanation: string } {
  const candidates: { value: number; reason: string }[] = [
    { value: policy.minimumTicket, reason: `ticket mínimo geral (R$ ${policy.minimumTicket})` }
  ];

  const hours = hoursFor(service, policy);
  if (hours !== null) {
    const cost = hours * policy.hourlyRate * (1 + policy.safetyMargin);
    candidates.push({
      value: cost,
      reason:
        `${hours}h (${policy.hoursBasis}) × R$ ${policy.hourlyRate}/h ` +
        `+ ${Math.round(policy.safetyMargin * 100)}% de segurança`
    });
  }

  if (service.entryMinimum !== undefined) {
    candidates.push({
      value: service.entryMinimum,
      reason: `mínimo de entrada do serviço (R$ ${service.entryMinimum})`
    });
  }

  const winner = candidates.reduce((best, current) =>
    current.value > best.value ? current : best
  );
  return { floor: roundTo50(winner.value), explanation: winner.reason };
}

function baseFor(service: ServiceDefinition, floor: number): number {
  if (service.targetPrice !== undefined) return service.targetPrice;
  if (service.initialRangeMin !== undefined) return service.initialRangeMin;
  return floor;
}

function collectAdjustments(scope: ScopeInput): AppliedAdjustment[] {
  const applied: AppliedAdjustment[] = [];
  const modifiers = Object.entries(SCOPE_MODIFIERS) as [
    keyof typeof SCOPE_MODIFIERS,
    ScopeModifier
  ][];

  for (const [key, modifier] of modifiers) {
    if (scope[key] !== true) continue;
    applied.push({
      id: modifier.id,
      label: modifier.label,
      pctMin: modifier.pctMin,
      pctMax: modifier.pctMax,
      note: modifier.note
    });
  }
  return applied;
}

export interface QuoteOptions {
  scope?: ScopeInput;
  policy?: Partial<PricingPolicy>;
  /** Confiança do diagnóstico. Sem escopo conhecido, será rebaixada para LOW. */
  confidence?: "LOW" | "MEDIUM" | "HIGH";
}

export function quotePrice(serviceKey: string, options: QuoteOptions = {}): PriceQuote {
  const policy: PricingPolicy = { ...DEFAULT_PRICING_POLICY, ...options.policy };
  const scope = options.scope ?? {};
  const service = findService(serviceKey);

  // Serviço desconhecido ou não vendido: recusa explícita, sem preço inventado.
  if (!service || !service.sold) {
    return {
      service: serviceKey,
      serviceLabel: service?.label ?? serviceKey,
      sold: false,
      basePrice: 0,
      floor: 0,
      floorExplanation: "Serviço não comercializado",
      adjustments: [],
      rangeMin: 0,
      rangeMax: 0,
      suggested: 0,
      confidence: "LOW",
      requiresManualReview: true,
      manualReviewReasons: [
        service
          ? `"${service.label}" não é vendido — não recomendar.`
          : `Serviço desconhecido (${serviceKey}) — não recomendar.`
      ],
      exclusions: [],
      currency: "BRL"
    };
  }

  const { floor, explanation } = computeFloor(service, policy);
  const base = baseFor(service, floor);
  const adjustments = collectAdjustments(scope);

  const pctMin = adjustments.reduce((sum, item) => sum + item.pctMin, 0);
  const pctMax = adjustments.reduce((sum, item) => sum + item.pctMax, 0);

  // Desconto automático é limitado: acima do limite, exige aprovação humana.
  const discountCapped = pctMin < -policy.maxAutoDiscount;
  const effectiveMinPct = discountCapped ? -policy.maxAutoDiscount : pctMin;

  // O piso SEMPRE vence. É o ponto inteiro de existir um piso.
  const adjustedMin = Math.max(base * (1 + effectiveMinPct), floor);
  const adjustedMax = Math.max(base * (1 + pctMax), adjustedMin);

  const scopeKnown = adjustments.length > 0;
  const confidence = scopeKnown ? (options.confidence ?? "MEDIUM") : "LOW";

  // Revisão manual: por gatilho de escopo, por política do serviço ou por valor.
  const manualReviewReasons: string[] = [];
  if (service.alwaysManualReview) {
    manualReviewReasons.push(service.note ?? "Escopo exige orçamento manual.");
  }
  for (const trigger of MANUAL_REVIEW_TRIGGERS) {
    if (scope[trigger] === true) {
      manualReviewReasons.push(`${SCOPE_MODIFIERS[trigger]!.label} — exige revisão de escopo.`);
    }
  }
  if (service.manualReviewAbove !== undefined && adjustedMax > service.manualReviewAbove) {
    manualReviewReasons.push(
      `Valor acima de R$ ${service.manualReviewAbove.toLocaleString("pt-BR")} — o Hermes não fecha sozinho.`
    );
  }
  if (discountCapped) {
    manualReviewReasons.push(
      `Desconto acima de ${Math.round(policy.maxAutoDiscount * 100)}% exige aprovação humana.`
    );
  }
  if (scope.extraRevisionRounds && scope.extraRevisionRounds > 0) {
    manualReviewReasons.push(
      `${scope.extraRevisionRounds} rodada(s) extra de alteração — cobrar à parte, não absorver.`
    );
  }

  // Projeto complexo NÃO tem teto. `null` aqui é política, não omissão.
  const noCeiling = service.alwaysManualReview === true && service.initialRangeMax === undefined;

  return {
    service: service.key,
    serviceLabel: service.label,
    sold: true,
    basePrice: base,
    floor,
    floorExplanation: explanation,
    adjustments,
    rangeMin: roundTo50(adjustedMin),
    rangeMax: noCeiling ? null : roundTo50(adjustedMax),
    suggested: roundTo50(Math.max(adjustedMin, base * (1 + (pctMin + pctMax) / 2), floor)),
    confidence,
    requiresManualReview: manualReviewReasons.length > 0,
    manualReviewReasons,
    exclusions: service.exclusions ?? [],
    currency: "BRL"
  };
}

/**
 * Âncora de ABORDAGEM: o escopo ainda é desconhecido (não houve conversa).
 * Devolve faixa preliminar com confiança baixa — nunca um número fechado.
 */
export function quoteForOutreach(
  serviceKey: string,
  policy?: Partial<PricingPolicy>
): PriceQuote {
  return quotePrice(serviceKey, { scope: {}, policy, confidence: "LOW" });
}

export * from "./pricing-catalog.js";

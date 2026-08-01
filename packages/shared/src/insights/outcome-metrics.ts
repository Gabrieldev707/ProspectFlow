/**
 * Loop de aprendizado — mede o que realmente converte.
 *
 * O CRM já registra WON/LOST, o motivo da perda e o valor da proposta. Até
 * agora nada disso realimentava o sistema: o score do Radar era o mesmo no
 * primeiro dia e no centésimo. Este módulo transforma resultado em sinal.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ GUARDA-CORPO: NÃO APRENDER RUÍDO                                         │
 * │                                                                          │
 * │ Com 5 contatos não se aprende nada. Duas vitórias em três tentativas não │
 * │ são "67% de conversão" — são acaso. Enquanto a amostra de uma dimensão   │
 * │ for menor que MIN_SAMPLE, as taxas voltam NULAS e `sufficientSample` é   │
 * │ falso. Nada é ajustado.                                                  │
 * │                                                                          │
 * │ Aprender cedo demais é PIOR que não aprender: vira superstição com cara  │
 * │ de dado.                                                                 │
 * └──────────────────────────────────────────────────────────────────────────┘
 */

/** Abaixo disto, nenhuma taxa é calculada e nenhum peso é ajustado. */
export const MIN_SAMPLE = 20;

/** Um registro de oportunidade, achatado para medição. */
export interface OutcomeRecord {
  score: number;
  service: string;
  /** Segmento/CNAE da empresa. */
  segment: string | null;
  channel: string | null;
  hasWebsite: boolean;
  contactedAt: Date | null;
  repliedAt: Date | null;
  meetingAt: Date | null;
  proposalAt: Date | null;
  wonAt: Date | null;
  lostAt: Date | null;
  lostReason: string | null;
  /** Valor da proposta ganha, quando houver. */
  wonValue: number | null;
}

export interface OutcomeMetrics {
  total: number;
  contacted: number;
  replied: number;
  meetings: number;
  proposals: number;
  won: number;
  lost: number;
  /** `null` = amostra insuficiente. NÃO é zero — é "não sabemos". */
  responseRate: number | null;
  meetingRate: number | null;
  proposalRate: number | null;
  closeRate: number | null;
  avgWonTicket: number | null;
  sufficientSample: boolean;
  /** Quantos contatos faltam para as taxas passarem a valer. */
  samplesUntilSignal: number;
}

/**
 * Taxa só existe quando há denominador E amostra suficiente. Devolver 0% para
 * "ninguém respondeu ainda entre 2 contatos" seria mentir com número.
 */
function rate(numerator: number, denominator: number, sufficient: boolean): number | null {
  if (!sufficient || denominator === 0) return null;
  return Math.round((numerator / denominator) * 100) / 100;
}

export function computeMetrics(records: OutcomeRecord[]): OutcomeMetrics {
  const total = records.length;
  const contacted = records.filter((item) => item.contactedAt !== null).length;
  const replied = records.filter((item) => item.repliedAt !== null).length;
  const meetings = records.filter((item) => item.meetingAt !== null).length;
  const proposals = records.filter((item) => item.proposalAt !== null).length;
  const won = records.filter((item) => item.wonAt !== null).length;
  const lost = records.filter((item) => item.lostAt !== null).length;

  /**
   * A amostra que importa é a de ABORDAGENS FEITAS, não a de leads descobertos.
   *
   * Contar `total` fazia a tela declarar "taxas confiáveis" para um segmento com
   * 523 leads e ZERO contatos — 523 empresas que ninguém abordou não dizem nada
   * sobre conversão. O painel exibia o selo verde ao lado de traços em todas as
   * taxas, afirmando confiança e mostrando nada.
   *
   * É exatamente o ruído que este guarda-corpo existe para impedir: descobrir
   * lead é grátis e rápido, conversar custa tempo. Só a segunda coisa ensina.
   */
  const sufficientSample = contacted >= MIN_SAMPLE;

  const wonValues = records
    .filter((item) => item.wonAt !== null && item.wonValue !== null)
    .map((item) => item.wonValue!);
  const avgWonTicket =
    sufficientSample && wonValues.length > 0
      ? Math.round(wonValues.reduce((sum, value) => sum + value, 0) / wonValues.length)
      : null;

  return {
    total,
    contacted,
    replied,
    meetings,
    proposals,
    won,
    lost,
    responseRate: rate(replied, contacted, sufficientSample),
    meetingRate: rate(meetings, replied, sufficientSample),
    proposalRate: rate(proposals, meetings, sufficientSample),
    closeRate: rate(won, proposals, sufficientSample),
    avgWonTicket,
    sufficientSample,
    // Quantas abordagens ainda faltam — não quantos leads faltam descobrir.
    samplesUntilSignal: Math.max(0, MIN_SAMPLE - contacted)
  };
}

export type InsightDimension =
  | "segment"
  | "channel"
  | "service"
  | "scoreBand"
  | "hasWebsite";

export interface InsightBucket {
  key: string;
  label: string;
  metrics: OutcomeMetrics;
}

export interface InsightBreakdown {
  dimension: InsightDimension;
  label: string;
  buckets: InsightBucket[];
  /** Alguma fatia já tem amostra suficiente? Se não, o painel avisa. */
  anySignal: boolean;
}

/** Bandas de score. Serve para responder: "o score está calibrado?" */
export function scoreBand(score: number): { key: string; label: string } {
  if (score >= 85) return { key: "85-100", label: "Score 85–100" };
  if (score >= 70) return { key: "70-84", label: "Score 70–84" };
  if (score >= 45) return { key: "45-69", label: "Score 45–69" };
  return { key: "0-44", label: "Score 0–44" };
}

function bucketKeyFor(
  dimension: InsightDimension,
  record: OutcomeRecord
): { key: string; label: string } {
  switch (dimension) {
    case "segment": {
      const value = record.segment?.trim();
      return value
        ? { key: value, label: value }
        : { key: "__unknown__", label: "Segmento não informado" };
    }
    case "channel": {
      const value = record.channel?.trim();
      return value
        ? { key: value, label: value }
        : { key: "__unknown__", label: "Canal não registrado" };
    }
    case "service":
      return { key: record.service, label: record.service.replaceAll("_", " ") };
    case "scoreBand":
      return scoreBand(record.score);
    case "hasWebsite":
      return record.hasWebsite
        ? { key: "com-site", label: "Já tem site" }
        : { key: "sem-site", label: "Sem site" };
  }
}

const DIMENSION_LABELS: Record<InsightDimension, string> = {
  segment: "Por segmento",
  channel: "Por canal",
  service: "Por serviço",
  scoreBand: "Por banda de score",
  hasWebsite: "Tem site vs não tem"
};

export function breakdownBy(
  dimension: InsightDimension,
  records: OutcomeRecord[]
): InsightBreakdown {
  const groups = new Map<string, { label: string; records: OutcomeRecord[] }>();

  for (const record of records) {
    const { key, label } = bucketKeyFor(dimension, record);
    const group = groups.get(key) ?? { label, records: [] };
    group.records.push(record);
    groups.set(key, group);
  }

  const buckets: InsightBucket[] = [...groups.entries()]
    .map(([key, group]) => ({
      key,
      label: group.label,
      metrics: computeMetrics(group.records)
    }))
    // Maior amostra primeiro: é onde a informação é mais confiável.
    .sort((left, right) => right.metrics.total - left.metrics.total);

  return {
    dimension,
    label: DIMENSION_LABELS[dimension],
    buckets,
    anySignal: buckets.some((bucket) => bucket.metrics.sufficientSample)
  };
}

export interface LearningInsights {
  overall: OutcomeMetrics;
  breakdowns: InsightBreakdown[];
  /** Motivos de perda mais frequentes — o dado mais barato de coletar. */
  topLostReasons: { reason: string; count: number }[];
  minSample: number;
}

export function buildInsights(records: OutcomeRecord[]): LearningInsights {
  const lostReasons = new Map<string, number>();
  for (const record of records) {
    const reason = record.lostReason?.trim();
    if (!reason) continue;
    lostReasons.set(reason, (lostReasons.get(reason) ?? 0) + 1);
  }

  return {
    overall: computeMetrics(records),
    breakdowns: (
      ["segment", "channel", "service", "scoreBand", "hasWebsite"] as InsightDimension[]
    ).map((dimension) => breakdownBy(dimension, records)),
    topLostReasons: [...lostReasons.entries()]
      .map(([reason, count]) => ({ reason, count }))
      .sort((left, right) => right.count - left.count)
      .slice(0, 5),
    minSample: MIN_SAMPLE
  };
}

/**
 * Peso que uma fatia deveria ter no score do Radar, à luz do que já converteu.
 *
 * Devolve `null` — e NÃO 1.0 — quando a amostra é insuficiente. A diferença
 * importa: `null` diz "não sabemos, não mexa"; 1.0 diria "já medimos e é
 * neutro". O chamador precisa distinguir os dois.
 */
export function learnedWeight(
  metrics: OutcomeMetrics,
  baselineCloseRate: number
): number | null {
  if (!metrics.sufficientSample || metrics.closeRate === null) return null;
  if (baselineCloseRate <= 0) return null;

  const ratio = metrics.closeRate / baselineCloseRate;
  // Limitado a ±50%: nem com amostra boa deixamos uma dimensão dominar o score.
  return Math.max(0.5, Math.min(1.5, ratio));
}

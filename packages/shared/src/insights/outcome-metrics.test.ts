import { describe, expect, it } from "vitest";
import {
  breakdownBy,
  buildInsights,
  computeMetrics,
  learnedWeight,
  MIN_SAMPLE,
  scoreBand,
  type OutcomeRecord
} from "./outcome-metrics.js";

function record(overrides: Partial<OutcomeRecord> = {}): OutcomeRecord {
  const now = new Date();
  return {
    score: 60,
    service: "LANDING_PAGE",
    segment: "Barbearia",
    channel: "WHATSAPP",
    hasWebsite: false,
    contactedAt: now,
    repliedAt: null,
    meetingAt: null,
    proposalAt: null,
    wonAt: null,
    lostAt: null,
    lostReason: null,
    wonValue: null,
    ...overrides
  };
}

function many(count: number, overrides: Partial<OutcomeRecord> = {}): OutcomeRecord[] {
  return Array.from({ length: count }, () => record(overrides));
}

describe("guarda-corpo — não aprender ruído", () => {
  it("com amostra pequena, as taxas voltam NULAS (não zero)", () => {
    // 2 vitórias em 3 tentativas não é "67% de conversão" — é acaso.
    const metrics = computeMetrics([
      record({ repliedAt: new Date(), proposalAt: new Date(), wonAt: new Date(), wonValue: 2000 }),
      record({ repliedAt: new Date(), proposalAt: new Date(), wonAt: new Date(), wonValue: 3000 }),
      record()
    ]);

    expect(metrics.sufficientSample).toBe(false);
    expect(metrics.responseRate).toBeNull();
    expect(metrics.closeRate).toBeNull();
    expect(metrics.avgWonTicket).toBeNull();
    // Os números crus continuam visíveis — o que não existe é a TAXA.
    expect(metrics.won).toBe(2);
  });

  it("diz quantos contatos faltam para o sinal valer", () => {
    expect(computeMetrics(many(5)).samplesUntilSignal).toBe(MIN_SAMPLE - 5);
    expect(computeMetrics(many(MIN_SAMPLE)).samplesUntilSignal).toBe(0);
  });

  it("a partir da amostra mínima, as taxas passam a existir", () => {
    const records = [
      ...many(10, { repliedAt: new Date() }),
      ...many(10)
    ];
    const metrics = computeMetrics(records);

    expect(metrics.sufficientSample).toBe(true);
    expect(metrics.responseRate).toBe(0.5); // 10 respostas / 20 contatos
  });

  it("taxa sem denominador continua nula, mesmo com amostra suficiente", () => {
    // Ninguém respondeu ⇒ não existe "taxa de reunião sobre resposta".
    const metrics = computeMetrics(many(MIN_SAMPLE));
    expect(metrics.sufficientSample).toBe(true);
    expect(metrics.meetingRate).toBeNull();
  });
});

describe("funil", () => {
  it("mede cada etapa pelos timestamps, não pelo status atual", () => {
    // Um lead PERDIDO depois da reunião ainda conta como reunião realizada —
    // o status atual sozinho perderia essa informação.
    const records = many(MIN_SAMPLE, {
      repliedAt: new Date(),
      meetingAt: new Date(),
      lostAt: new Date(),
      lostReason: "Preço acima do orçamento"
    });

    const metrics = computeMetrics(records);
    expect(metrics.meetings).toBe(MIN_SAMPLE);
    expect(metrics.lost).toBe(MIN_SAMPLE);
    expect(metrics.meetingRate).toBe(1);
  });

  it("calcula ticket médio só das ganhas", () => {
    const records = [
      ...many(10, { wonAt: new Date(), wonValue: 2000 }),
      ...many(10, { wonAt: new Date(), wonValue: 4000 })
    ];
    expect(computeMetrics(records).avgWonTicket).toBe(3000);
  });
});

describe("breakdown por dimensão", () => {
  it("separa segmentos e ordena pela maior amostra", () => {
    const records = [
      ...many(25, { segment: "Odontologia" }),
      ...many(5, { segment: "Barbearia" })
    ];

    const breakdown = breakdownBy("segment", records);

    expect(breakdown.buckets[0]?.label).toBe("Odontologia");
    expect(breakdown.buckets[0]?.metrics.sufficientSample).toBe(true);
    // Barbearia tem só 5 — sem sinal, e o painel precisa dizer isso.
    expect(breakdown.buckets[1]?.metrics.sufficientSample).toBe(false);
    expect(breakdown.anySignal).toBe(true);
  });

  it("anySignal é falso quando nenhuma fatia tem amostra", () => {
    const breakdown = breakdownBy("channel", many(5));
    expect(breakdown.anySignal).toBe(false);
  });

  it("agrupa por banda de score — responde se o score está calibrado", () => {
    expect(scoreBand(90).key).toBe("85-100");
    expect(scoreBand(70).key).toBe("70-84");
    expect(scoreBand(50).key).toBe("45-69");
    expect(scoreBand(10).key).toBe("0-44");
  });

  it("separa 'tem site' de 'não tem site' — qual tese vende mais", () => {
    const records = [
      ...many(20, { hasWebsite: false, wonAt: new Date(), proposalAt: new Date() }),
      ...many(20, { hasWebsite: true })
    ];
    const breakdown = breakdownBy("hasWebsite", records);
    const semSite = breakdown.buckets.find((bucket) => bucket.key === "sem-site");
    expect(semSite?.metrics.closeRate).toBe(1);
  });
});

describe("buildInsights", () => {
  it("ranqueia os motivos de perda mais frequentes", () => {
    const records = [
      ...many(3, { lostAt: new Date(), lostReason: "Preço" }),
      ...many(1, { lostAt: new Date(), lostReason: "Sem interesse" })
    ];

    const insights = buildInsights(records);
    expect(insights.topLostReasons[0]).toEqual({ reason: "Preço", count: 3 });
    expect(insights.minSample).toBe(MIN_SAMPLE);
  });

  it("base vazia não quebra — devolve zeros e nenhum sinal", () => {
    const insights = buildInsights([]);
    expect(insights.overall.total).toBe(0);
    expect(insights.overall.sufficientSample).toBe(false);
    expect(insights.breakdowns.every((item) => item.anySignal === false)).toBe(true);
  });
});

describe("learnedWeight — o que realimenta o score", () => {
  it("devolve NULL (e não 1.0) quando não há amostra", () => {
    // A diferença importa: null = "não sabemos, não mexa".
    // 1.0 diria "já medimos e deu neutro" — que é outra afirmação.
    const weight = learnedWeight(computeMetrics(many(3)), 0.2);
    expect(weight).toBeNull();
  });

  it("segmento que converte acima da média ganha peso", () => {
    const bons = computeMetrics(
      many(MIN_SAMPLE, { proposalAt: new Date(), wonAt: new Date() })
    );
    expect(learnedWeight(bons, 0.5)).toBeGreaterThan(1);
  });

  it("nunca deixa uma dimensão dominar o score (limite de ±50%)", () => {
    const perfeito = computeMetrics(
      many(MIN_SAMPLE, { proposalAt: new Date(), wonAt: new Date() })
    );
    expect(learnedWeight(perfeito, 0.01)).toBeLessThanOrEqual(1.5);

    const pessimo = computeMetrics(many(MIN_SAMPLE, { proposalAt: new Date() }));
    expect(learnedWeight(pessimo, 0.9)).toBeGreaterThanOrEqual(0.5);
  });
});

/**
 * Regressao de um caso REAL visto na tela de Aprendizado.
 *
 * Com 2.052 leads descobertos e ZERO abordagens, o painel exibia:
 *
 *   "100% DA AMOSTRA · A base ja produz sinais comparaveis"
 *   "Odontologia — 523 de 20 registros necessarios — ✓ Taxas confiaveis"
 *
 * ...e todas as taxas em branco. Afirmava confianca e mostrava nada.
 *
 * A causa era o denominador: `sufficientSample` olhava o total de leads, e
 * descobrir lead e gratis. So conversa ensina alguma coisa.
 */
describe("amostra suficiente conta abordagens, nao leads descobertos", () => {
  // Reusa o `record()` do proprio arquivo: montar o objeto a mao exigiria um
  // cast, e cast em teste esconde exatamente o tipo de erro que o teste procura.
  const semContato = (n: number): OutcomeRecord[] =>
    Array.from({ length: n }, () => record({ segment: "Odontologia", contactedAt: null }));

  it("500 leads sem nenhum contato NAO liberam as taxas", () => {
    const m = computeMetrics(semContato(500));
    expect(m.total).toBe(500);
    expect(m.contacted).toBe(0);
    expect(m.sufficientSample).toBe(false);
    // Taxa nula significa "nao sabemos" — nunca zero, que significaria
    // "medimos e deu zero".
    expect(m.responseRate).toBeNull();
    expect(m.closeRate).toBeNull();
  });

  it("o que falta e abordagem, nao descoberta", () => {
    const m = computeMetrics(semContato(500));
    expect(m.samplesUntilSignal).toBe(20);
  });

  it("com 20 abordagens reais as taxas sao liberadas", () => {
    const contatados = Array.from({ length: 20 }, (_, i) =>
      record({ contactedAt: new Date(), repliedAt: i < 5 ? new Date() : null })
    );
    const m = computeMetrics(contatados);
    expect(m.sufficientSample).toBe(true);
    expect(m.samplesUntilSignal).toBe(0);
    // A taxa e fracao (0-1), nao percentual — a formatacao fica na interface.
    expect(m.responseRate).toBeCloseTo(0.25);
  });
});

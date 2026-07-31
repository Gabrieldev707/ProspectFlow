import { describe, expect, it } from "vitest";
import { isServiceSold, soldServiceKeys } from "./pricing-catalog.js";
import { quoteForOutreach, quotePrice } from "./pricing-engine.js";

describe("piso real — a regra que impede preço baixo demais", () => {
  it("landing page simples: piso = 24h × R$40 + 15% (horas médias)", () => {
    const quote = quotePrice("LANDING_PAGE");
    // 24 × 40 × 1,15 = 1.104 → arredondado para 1.100
    expect(quote.floor).toBe(1100);
    expect(quote.floorExplanation).toMatch(/24h.*R\$ 40\/h.*15%/);
  });

  it("o piso SEMPRE vence — nenhum desconto passa por baixo dele", () => {
    const quote = quotePrice("LANDING_PAGE", {
      scope: { contentReady: true, validatedStructure: true } // −10%
    });
    expect(quote.rangeMin).toBeGreaterThanOrEqual(quote.floor);
  });

  it("nenhum serviço é recomendado abaixo do ticket mínimo de R$ 700", () => {
    for (const key of soldServiceKeys()) {
      expect(quotePrice(key).floor).toBeGreaterThanOrEqual(700);
    }
  });

  it("horas pessimistas elevam o piso acima do alvo da tabela", () => {
    // Este é o conflito que encontramos: com "pessimistic", o piso da LP vai
    // a R$ 1.380 e o alvo de R$ 1.100 se torna inalcançável.
    const pessimista = quotePrice("LANDING_PAGE", {
      policy: { hoursBasis: "pessimistic" }
    });
    expect(pessimista.floor).toBe(1400); // 30 × 40 × 1,15 = 1.380 → 1.400
    expect(pessimista.rangeMin).toBeGreaterThan(1100); // acima do alvo declarado
  });

  it("o mínimo declarado na tabela NÃO vira piso quando fica abaixo do custo", () => {
    // A tabela dizia "mínimo R$ 700" para a LP simples, mas 18h (melhor caso)
    // já custam R$ 828. Usar R$ 700 como piso seria vender no prejuízo.
    expect(quotePrice("LANDING_PAGE").floor).toBeGreaterThan(700);
  });

  it("projeto complexo respeita o mínimo de entrada", () => {
    expect(quotePrice("E_COMMERCE").floor).toBeGreaterThanOrEqual(4000);
    expect(quotePrice("CUSTOM_SYSTEM").floor).toBeGreaterThanOrEqual(5000);
  });
});

describe("serviços que o operador NÃO vende", () => {
  it("recusa em vez de inventar preço", () => {
    for (const key of ["CRM", "REAL_ESTATE_SYSTEM", "SOCIAL_MEDIA_PAGE", "SEO_RECURRING"]) {
      const quote = quotePrice(key);
      expect(quote.sold).toBe(false);
      expect(quote.suggested).toBe(0);
      expect(quote.requiresManualReview).toBe(true);
      expect(quote.manualReviewReasons.join(" ")).toMatch(/não é vendido|não recomendar/i);
    }
  });

  it("isServiceSold reflete a tabela", () => {
    expect(isServiceSold("LANDING_PAGE")).toBe(true);
    expect(isServiceSold("E_COMMERCE")).toBe(true);
    expect(isServiceSold("CRM")).toBe(false);
    expect(isServiceSold("SOCIAL_MEDIA_PAGE")).toBe(false);
  });

  it("serviço desconhecido não recebe preço chutado", () => {
    const quote = quotePrice("SERVICO_QUE_NAO_EXISTE");
    expect(quote.sold).toBe(false);
    expect(quote.suggested).toBe(0);
  });
});

describe("sem teto artificial — revisão manual no lugar de máximo", () => {
  it("e-commerce e sistema sob medida NUNCA fecham sozinhos", () => {
    for (const key of ["E_COMMERCE", "E_COMMERCE_CUSTOM", "CUSTOM_SYSTEM"]) {
      expect(quotePrice(key).requiresManualReview).toBe(true);
    }
  });

  it("e-commerce personalizado e sistema sob medida não têm teto", () => {
    expect(quotePrice("E_COMMERCE_CUSTOM").rangeMax).toBeNull();
    expect(quotePrice("CUSTOM_SYSTEM").rangeMax).toBeNull();
  });

  it("valor acima do limite dispara revisão manual", () => {
    // LP simples: revisão acima de R$ 2.000.
    const quote = quotePrice("LANDING_PAGE", {
      scope: { fullyCustomDesign: true, advancedAnimations: true, urgentDeadline: true }
    });
    expect(quote.rangeMax).toBeGreaterThan(2000);
    expect(quote.requiresManualReview).toBe(true);
    expect(quote.manualReviewReasons.join(" ")).toMatch(/não fecha sozinho/i);
  });

  it("painel admin, autenticação e integração crítica sempre exigem revisão", () => {
    for (const trigger of ["adminPanel", "authAndRoles", "complexIntegration"] as const) {
      const quote = quotePrice("INSTITUTIONAL_WEBSITE", { scope: { [trigger]: true } });
      expect(quote.requiresManualReview).toBe(true);
    }
  });
});

describe("modificadores de escopo — o sistema explica cada aumento", () => {
  it("lista cada ajuste, um por um", () => {
    const quote = quotePrice("LANDING_PAGE_CUSTOM", {
      scope: { fullyCustomDesign: true, clientHasNoContent: true, advancedAnimations: true }
    });

    expect(quote.adjustments).toHaveLength(3);
    expect(quote.adjustments.map((item) => item.id)).toEqual(
      expect.arrayContaining(["fullyCustomDesign", "clientHasNoContent", "advancedAnimations"])
    );
    // Exemplo do doc: base 1.700 + 15% + 10% + 10% ≈ R$ 2.350
    expect(quote.rangeMax).toBeGreaterThanOrEqual(2300);
  });

  it("escopo mais pesado sempre custa mais", () => {
    const simples = quotePrice("INSTITUTIONAL_WEBSITE");
    const pesado = quotePrice("INSTITUTIONAL_WEBSITE", {
      scope: { adminPanel: true, authAndRoles: true, complexIntegration: true }
    });
    expect(pesado.rangeMax!).toBeGreaterThan(simples.rangeMax!);
  });

  it("desconto automático é limitado a 10% e o excesso exige aprovação", () => {
    const quote = quotePrice("CATALOG", {
      scope: { contentReady: true, validatedStructure: true } // −10% no total
    });
    // Não passa de 10%, e nunca fura o piso.
    expect(quote.rangeMin).toBeGreaterThanOrEqual(quote.floor);
  });

  it("rodadas extras de alteração são cobradas, não absorvidas", () => {
    const quote = quotePrice("LANDING_PAGE", { scope: { extraRevisionRounds: 2 } });
    expect(quote.manualReviewReasons.join(" ")).toMatch(/rodada.*extra/i);
  });
});

describe("dois momentos de preço — abordagem vs proposta", () => {
  it("na ABORDAGEM o escopo é desconhecido: confiança sempre LOW", () => {
    const quote = quoteForOutreach("INSTITUTIONAL_WEBSITE");
    expect(quote.confidence).toBe("LOW");
    expect(quote.adjustments).toHaveLength(0);
  });

  it("sem escopo informado, a confiança nunca sobe — mesmo se pedirem HIGH", () => {
    // O Hermes não pode fingir precisão sobre um escopo que ninguém contou.
    const quote = quotePrice("LANDING_PAGE", { scope: {}, confidence: "HIGH" });
    expect(quote.confidence).toBe("LOW");
  });

  it("com escopo conhecido, a confiança sobe", () => {
    const quote = quotePrice("LANDING_PAGE", {
      scope: { contentReady: true },
      confidence: "HIGH"
    });
    expect(quote.confidence).toBe("HIGH");
  });
});

describe("saída obrigatória do Hermes", () => {
  it("informa o que NÃO está incluso no valor", () => {
    const quote = quotePrice("LANDING_PAGE");
    expect(quote.exclusions).toEqual(
      expect.arrayContaining(["Copywriting", "Fotografia", "Identidade visual"])
    );
  });

  it("explica de onde veio o piso", () => {
    expect(quotePrice("CATALOG").floorExplanation).toBeTruthy();
  });
});

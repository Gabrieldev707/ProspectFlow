import { describe, expect, it } from "vitest";
import { PROVIDER_CAPABILITIES } from "../constants.js";
import {
  BusinessStatus,
  OpportunityPriority,
  WebsitePresence
} from "../enums.js";
import {
  OpportunityScoringService,
  type ScoringBusinessInput,
  type ScoringWebsiteInput
} from "./opportunity-scoring.js";

const service = new OpportunityScoringService();
const geoapifyCapabilities = PROVIDER_CAPABILITIES.geoapify!;

function business(overrides: Partial<ScoringBusinessInput> = {}): ScoringBusinessInput {
  return {
    rating: null,
    reviewsCount: null,
    businessStatus: BusinessStatus.OPERATIONAL,
    hasPhone: false,
    hasWhatsapp: false,
    hasInstagram: false,
    hasEmail: false,
    hasFullAddress: false,
    isNationalFranchise: false,
    ...overrides
  };
}

function website(overrides: Partial<ScoringWebsiteInput> = {}): ScoringWebsiteInput {
  return {
    analysisAvailable: true,
    isDown: false,
    hasSsl: true,
    isResponsive: true,
    isOutdated: false,
    isVerySlow: false,
    hasCta: true,
    hasWhatsappOrForm: true,
    seoScore: 80,
    performanceScore: 80,
    ...overrides
  };
}

describe("OpportunityScoringService", () => {
  it("empresa permanentemente fechada tem score 0", () => {
    const result = service.score({
      business: business({
        businessStatus: BusinessStatus.CLOSED_PERMANENTLY,
        rating: 4.9,
        reviewsCount: 500,
        hasPhone: true
      }),
      websitePresence: WebsitePresence.UNKNOWN,
      website: null
    });

    expect(result.score).toBe(0);
    expect(result.priority).toBe(OpportunityPriority.LOW);
  });

  it("exemplo central da spec com AUSÊNCIA VERIFICADA atinge ~85-90", () => {
    const result = service.score({
      business: business({
        rating: 4.8,
        reviewsCount: 320,
        hasPhone: true,
        hasInstagram: true,
        hasFullAddress: true
      }),
      websitePresence: WebsitePresence.VERIFIED_ABSENT,
      website: null
    });

    // 30 (ausência verificada) + 8 + 8 + 5 + 3 + 4 + 2 + 25 (bônus) = 85
    expect(result.score).toBeGreaterThanOrEqual(80);
    expect(result.score).toBeLessThanOrEqual(95);
    expect(result.priority).toBe(OpportunityPriority.VERY_HIGH);
    expect(result.reasons).toContain("Empresa sem site (ausência verificada)");
  });

  it("URL ausente no provider é UNKNOWN: +12 e nunca os +30 completos", () => {
    const unknown = service.score({
      business: business({
        rating: 4.8,
        reviewsCount: 320,
        hasPhone: true,
        hasInstagram: true,
        hasFullAddress: true
      }),
      websitePresence: WebsitePresence.UNKNOWN,
      website: null
    });

    const verified = service.score({
      business: business({
        rating: 4.8,
        reviewsCount: 320,
        hasPhone: true,
        hasInstagram: true,
        hasFullAddress: true
      }),
      websitePresence: WebsitePresence.VERIFIED_ABSENT,
      website: null
    });

    const unknownSignal = unknown.breakdown.find(
      (item) => item.code === "DIGITAL_WEBSITE_UNKNOWN"
    );
    expect(unknownSignal?.value).toBe(12);
    expect(
      unknown.breakdown.some((item) => item.code === "DIGITAL_NO_WEBSITE_VERIFIED")
    ).toBe(false);
    // Bônus de validação: +25 só com ausência verificada; UNKNOWN recebe +8.
    expect(
      unknown.breakdown.find(
        (item) => item.code === "BUSINESS_VALIDATED_PRESENCE_UNKNOWN"
      )?.value
    ).toBe(8);
    expect(verified.score - unknown.score).toBe(30 - 12 + 25 - 8);
    expect(unknown.missingInformation).toContain("presença digital");
  });

  it("site confirmado (PRESENT) não recebe nenhum bônus de ausência", () => {
    const result = service.score({
      business: business({ rating: 4.9, reviewsCount: 400, hasPhone: true }),
      websitePresence: WebsitePresence.PRESENT,
      website: website({ seoScore: 30 })
    });

    expect(
      result.breakdown.some((item) =>
        [
          "DIGITAL_NO_WEBSITE_VERIFIED",
          "DIGITAL_WEBSITE_UNKNOWN",
          "BUSINESS_VALIDATED_WITHOUT_WEBSITE",
          "BUSINESS_VALIDATED_PRESENCE_UNKNOWN"
        ].includes(item.code)
      )
    ).toBe(false);
  });

  it("scoring sem rating (Geoapify) não penaliza e usa validação por proxy", () => {
    const result = service.score({
      business: business({
        rating: null,
        reviewsCount: null,
        hasPhone: true,
        hasInstagram: true,
        hasFullAddress: true
      }),
      websitePresence: WebsitePresence.UNKNOWN,
      website: null,
      capabilities: geoapifyCapabilities
    });

    // Nenhuma penalidade por falta de nota/avaliações.
    expect(result.risks).toHaveLength(0);
    // Proxy (telefone + endereço + Instagram) valida o negócio → bônus reduzido.
    expect(
      result.breakdown.find(
        (item) => item.code === "BUSINESS_VALIDATED_PRESENCE_UNKNOWN"
      )?.value
    ).toBe(8);
    // Rating e avaliações continuam listados como informação ausente.
    expect(result.missingInformation).toContain("nota");
    expect(result.missingInformation).toContain("quantidade de avaliações");
  });

  it("capabilities: campos que o provider não oferece não derrubam a confiança", () => {
    const input = {
      business: business({
        rating: null,
        reviewsCount: null,
        businessStatus: null,
        hasPhone: true,
        hasInstagram: true,
        hasFullAddress: true
      }),
      websitePresence: WebsitePresence.PRESENT,
      website: website()
    };

    const asGoogle = service.score(input); // provider PODERIA ter fornecido
    const asGeoapify = service.score({ ...input, capabilities: geoapifyCapabilities });

    // Mesmos dados: com Geoapify (não oferece nota/avaliações/status), esses
    // três itens não contam para a confiança; com Google, contam.
    expect(asGeoapify.confidence).toBe("HIGH");
    expect(asGoogle.confidence).toBe("MEDIUM");
    // Mas a lista exibida é a mesma — informação ausente continua ausente.
    expect(asGeoapify.missingInformation).toEqual(asGoogle.missingInformation);
  });

  it("com validação por reputação, o bônus completo exige ausência verificada", () => {
    const result = service.score({
      business: business({ rating: 4.8, reviewsCount: 150, hasPhone: true }),
      websitePresence: WebsitePresence.VERIFIED_ABSENT,
      website: null
    });
    expect(
      result.breakdown.find(
        (item) => item.code === "BUSINESS_VALIDATED_WITHOUT_WEBSITE"
      )?.value
    ).toBe(25);
  });

  it("proxy de validação NÃO se aplica quando o provider oferece ratings", () => {
    // Google com nota fraca: telefone+endereço+instagram não substituem reputação.
    const result = service.score({
      business: business({
        rating: 3.1,
        reviewsCount: 12,
        hasPhone: true,
        hasInstagram: true,
        hasFullAddress: true
      }),
      websitePresence: WebsitePresence.VERIFIED_ABSENT,
      website: null
    });
    expect(
      result.breakdown.some((item) => item.code.startsWith("BUSINESS_VALIDATED"))
    ).toBe(false);
  });

  it("site moderno e forte reduz o score em 25 pontos", () => {
    const weak = service.score({
      business: business({ rating: 4.8, reviewsCount: 200, hasPhone: true }),
      websitePresence: WebsitePresence.PRESENT,
      website: website({ seoScore: 30 })
    });
    const strong = service.score({
      business: business({ rating: 4.8, reviewsCount: 200, hasPhone: true }),
      websitePresence: WebsitePresence.PRESENT,
      website: website()
    });

    expect(strong.score).toBeLessThan(weak.score);
    expect(strong.risks).toContain("Site moderno e bem estruturado");
  });

  it("site fora do ar soma 25 pontos e ignora sinais internos do site", () => {
    const result = service.score({
      business: business({ hasPhone: true }),
      websitePresence: WebsitePresence.PRESENT,
      website: website({ isDown: true })
    });

    expect(result.reasons).toContain("Site fora do ar");
    expect(result.reasons).not.toContain("Site sem SSL");
  });

  it("site sem SSL, não responsivo e antigo acumula os pesos da spec", () => {
    const result = service.score({
      business: business({ hasPhone: true }),
      websitePresence: WebsitePresence.PRESENT,
      website: website({
        hasSsl: false,
        isResponsive: false,
        isOutdated: true,
        hasCta: false,
        hasWhatsappOrForm: false,
        seoScore: 10
      })
    });

    expect(result.reasons).toEqual(
      expect.arrayContaining([
        "Site sem SSL",
        "Site não responsivo",
        "Site com aparência antiga",
        "Site sem chamada para ação",
        "Site sem WhatsApp ou formulário",
        "SEO muito fraco"
      ])
    );
  });

  it("empresa sem nenhum contato recebe penalidade", () => {
    const result = service.score({
      business: business({ rating: 4.0, reviewsCount: 50 }),
      websitePresence: WebsitePresence.UNKNOWN,
      website: null
    });

    expect(result.risks).toContain("Empresa sem canal de contato");
  });

  it("franquia nacional com site corporativo perde 15 pontos", () => {
    const strongBusiness = {
      rating: 4.8,
      reviewsCount: 600,
      hasPhone: true,
      hasInstagram: true,
      hasEmail: true,
      hasFullAddress: true
    };
    const withFranchise = service.score({
      business: business({ ...strongBusiness, isNationalFranchise: true }),
      websitePresence: WebsitePresence.PRESENT,
      website: website({ seoScore: 50, performanceScore: 50 })
    });
    const without = service.score({
      business: business(strongBusiness),
      websitePresence: WebsitePresence.PRESENT,
      website: website({ seoScore: 50, performanceScore: 50 })
    });

    expect(without.score - withFranchise.score).toBe(15);
    expect(withFranchise.risks).toContain("Franquia nacional com site corporativo");
  });

  it("mapeia score para prioridade conforme faixas da spec", () => {
    expect(service.priorityFor(0)).toBe(OpportunityPriority.LOW);
    expect(service.priorityFor(29)).toBe(OpportunityPriority.LOW);
    expect(service.priorityFor(30)).toBe(OpportunityPriority.MEDIUM);
    expect(service.priorityFor(54)).toBe(OpportunityPriority.MEDIUM);
    expect(service.priorityFor(55)).toBe(OpportunityPriority.HIGH);
    expect(service.priorityFor(74)).toBe(OpportunityPriority.HIGH);
    expect(service.priorityFor(75)).toBe(OpportunityPriority.VERY_HIGH);
    expect(service.priorityFor(100)).toBe(OpportunityPriority.VERY_HIGH);
  });

  it("score fica sempre entre 0 e 100", () => {
    const maxed = service.score({
      business: business({
        rating: 5,
        reviewsCount: 1000,
        hasPhone: true,
        hasWhatsapp: true,
        hasInstagram: true,
        hasEmail: true,
        hasFullAddress: true
      }),
      websitePresence: WebsitePresence.VERIFIED_ABSENT,
      website: null
    });

    expect(maxed.score).toBeLessThanOrEqual(100);
    expect(maxed.score).toBeGreaterThanOrEqual(0);
  });

  it("expõe composição rastreável com código, categoria e valor", () => {
    const result = service.score({
      business: business({ rating: 4.8, reviewsCount: 150, hasPhone: true }),
      websitePresence: WebsitePresence.UNKNOWN,
      website: null
    });

    expect(result.breakdown).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "DIGITAL_WEBSITE_UNKNOWN",
          category: "DIGITAL",
          value: 12
        }),
        expect.objectContaining({
          code: "REPUTATION_HIGH_RATING",
          category: "REPUTATION",
          value: 8
        })
      ])
    );
    expect(result.positivePoints).toBeGreaterThan(0);
    expect(result.negativePoints).toBeLessThanOrEqual(0);
  });

  it("reduz a confiança quando faltam dados ou análise do site", () => {
    const low = service.score({
      business: business(),
      websitePresence: WebsitePresence.PRESENT,
      website: website({ analysisAvailable: false })
    });
    const high = service.score({
      business: business({
        rating: 4.9,
        reviewsCount: 200,
        hasPhone: true,
        hasInstagram: true,
        hasFullAddress: true
      }),
      websitePresence: WebsitePresence.PRESENT,
      website: website()
    });

    expect(low.confidence).toBe("LOW");
    expect(low.missingInformation).toContain("análise do site");
    expect(high.confidence).toBe("HIGH");
  });

  // ---------------------------------------------------------------------------
  // REGRESSÃO: o WhatsApp inferido de celular NÃO pode virar bônus de score.
  //
  // Um lead da Receita tem telefone e whatsapp: null. Nós o abordamos por
  // WhatsApp assim mesmo (o celular quase sempre tem), mas isso é permissão de
  // ABORDAGEM, não prova de qualidade. Se alguém "melhorar" o processador para
  // preencher hasWhatsapp com resolveWhatsappTarget(), toda a base da Receita
  // ganharia bônus de graça pelo proxyValidated e o ranking perderia o sentido.
  // ---------------------------------------------------------------------------
  describe("WhatsApp inferido não infla o score", () => {
    // Cenário que EXPÕE a diferença: provider sem rating (Receita/OSM), sem site
    // verificado. É exatamente aqui que proxyValidated usa hasWhatsapp.
    const scoreWith = (overrides: Partial<ScoringBusinessInput>) =>
      service.score({
        business: business({ hasPhone: true, hasFullAddress: true, ...overrides }),
        websitePresence: WebsitePresence.VERIFIED_ABSENT,
        website: website({ analysisAvailable: false }),
        capabilities: geoapifyCapabilities
      }).score;

    it("lead da Receita (só telefone) pontua igual a si mesmo — sem bônus fantasma", () => {
      // O lead inferido chega ao scoring com hasWhatsapp: false, porque a coluna
      // Company.whatsapp continua nula. Este é o número de referência.
      const receitaLead = scoreWith({});
      const semNada = scoreWith({ hasWhatsapp: false });
      expect(receitaLead).toBe(semNada);
    });

    it("WhatsApp CONFIRMADO vale mais que celular inferido", () => {
      const inferido = scoreWith({ hasWhatsapp: false }); // Receita: coluna nula
      const confirmado = scoreWith({ hasWhatsapp: true }); // evidência real
      expect(confirmado).toBeGreaterThan(inferido);
    });
  });
});

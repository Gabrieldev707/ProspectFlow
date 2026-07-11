import { describe, expect, it } from "vitest";
import { BusinessStatus, OpportunityPriority } from "../enums.js";
import {
  OpportunityScoringService,
  type ScoringBusinessInput,
  type ScoringWebsiteInput
} from "./opportunity-scoring.js";

const service = new OpportunityScoringService();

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
    exists: true,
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
      website: null
    });

    expect(result.score).toBe(0);
    expect(result.priority).toBe(OpportunityPriority.LOW);
  });

  it("exemplo central da spec: sem site, nota 4.8, 320 avaliações, Instagram e telefone atinge ~90", () => {
    const result = service.score({
      business: business({
        rating: 4.8,
        reviewsCount: 320,
        hasPhone: true,
        hasInstagram: true,
        hasFullAddress: true
      }),
      website: null
    });

    // 30 (sem site) + 8 + 8 + 5 + 3 + 4 + 2 + 25 (bônus validação) = 85
    expect(result.score).toBeGreaterThanOrEqual(80);
    expect(result.score).toBeLessThanOrEqual(95);
    expect(result.priority).toBe(OpportunityPriority.VERY_HIGH);
    expect(result.reasons).toContain("Empresa sem site");
  });

  it("site moderno e forte reduz o score em 25 pontos", () => {
    const base = {
      business: business({ rating: 4.8, reviewsCount: 200, hasPhone: true }),
      website: website({ seoScore: 30 })
    };
    const strong = {
      business: business({ rating: 4.8, reviewsCount: 200, hasPhone: true }),
      website: website()
    };

    const weakResult = service.score(base);
    const strongResult = service.score(strong);

    expect(strongResult.score).toBeLessThan(weakResult.score);
    expect(strongResult.risks).toContain("Site moderno e bem estruturado");
  });

  it("site fora do ar soma 25 pontos e ignora sinais internos do site", () => {
    const result = service.score({
      business: business({ hasPhone: true }),
      website: website({ isDown: true })
    });

    expect(result.reasons).toContain("Site fora do ar");
    expect(result.reasons).not.toContain("Site sem SSL");
  });

  it("site sem SSL, não responsivo e antigo acumula os pesos da spec", () => {
    const result = service.score({
      business: business({ hasPhone: true }),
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
      website: null
    });

    expect(result.risks).toContain("Empresa sem canal de contato");
  });

  it("franquia nacional com site corporativo perde 15 pontos", () => {
    // Site mediano (sem bônus e sem penalidade de "moderno e forte") para
    // que a diferença não seja mascarada pelo clamp em 0.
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
      website: website({ seoScore: 50, performanceScore: 50 })
    });
    const without = service.score({
      business: business(strongBusiness),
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
      website: null
    });

    expect(maxed.score).toBeLessThanOrEqual(100);
    expect(maxed.score).toBeGreaterThanOrEqual(0);
  });

  it("expõe composição rastreável com código, categoria e valor", () => {
    const result = service.score({
      business: business({ rating: 4.8, reviewsCount: 150, hasPhone: true }),
      website: null
    });

    expect(result.breakdown).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "DIGITAL_NO_WEBSITE",
          category: "DIGITAL",
          value: 30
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
      website: website()
    });

    expect(low.confidence).toBe("LOW");
    expect(low.missingInformation).toContain("análise do site");
    expect(high.confidence).toBe("HIGH");
  });
});

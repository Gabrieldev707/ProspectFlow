import { describe, expect, it } from "vitest";
import { RecommendedService } from "../enums.js";
import {
  ServiceRecommendationEngine,
  type RecommendationInput
} from "./service-recommendation.js";

const engine = new ServiceRecommendationEngine();

function input(overrides: Partial<RecommendationInput> = {}): RecommendationInput {
  return {
    category: null,
    niche: null,
    name: "Empresa Teste",
    reviewsCount: 10,
    hasWebsite: false,
    websiteIsDown: false,
    websiteIsOutdated: false,
    websiteSeoScore: null,
    hasInstagram: false,
    ...overrides
  };
}

describe("ServiceRecommendationEngine", () => {
  it("recomenda agendamento para clínicas (com acento)", () => {
    const result = engine.recommend(input({ category: "Clínica odontológica" }));
    expect(result.primaryService).toBe(RecommendedService.BOOKING_SYSTEM);
  });

  it("recomenda agendamento para barbearias", () => {
    const result = engine.recommend(input({ name: "Barbearia do Zé", category: null }));
    expect(result.primaryService).toBe(RecommendedService.BOOKING_SYSTEM);
  });

  it("recomenda sistema imobiliário para imobiliárias", () => {
    const result = engine.recommend(input({ category: "Imobiliária" }));
    expect(result.primaryService).toBe(RecommendedService.REAL_ESTATE_SYSTEM);
  });

  it("recomenda catálogo para loja de móveis", () => {
    const result = engine.recommend(input({ category: "Loja de móveis" }));
    expect(result.primaryService).toBe(RecommendedService.CATALOG);
  });

  it("recomenda CRM para energia solar", () => {
    const result = engine.recommend(input({ category: "Empresa de energia solar" }));
    expect(result.primaryService).toBe(RecommendedService.CRM);
  });

  it("empresa pequena sem site recebe landing page", () => {
    const result = engine.recommend(
      input({ category: "Serviços gerais", reviewsCount: 8, hasInstagram: true })
    );
    expect(result.primaryService).toBe(RecommendedService.LANDING_PAGE);
  });

  it("empresa consolidada sem site recebe site institucional", () => {
    const result = engine.recommend(
      input({ category: "Serviços gerais", reviewsCount: 250 })
    );
    expect(result.primaryService).toBe(RecommendedService.INSTITUTIONAL_WEBSITE);
  });

  it("site fora do ar ou antigo recebe redesign", () => {
    const down = engine.recommend(
      input({ category: "Consultório estético?", hasWebsite: true, websiteIsDown: true })
    );
    // categoria neutra para não bater regra vertical
    const outdated = engine.recommend(
      input({ category: "Gráfica", hasWebsite: true, websiteIsOutdated: true })
    );
    expect(outdated.primaryService).toBe(RecommendedService.WEBSITE_REDESIGN);
    expect([
      RecommendedService.WEBSITE_REDESIGN,
      RecommendedService.BOOKING_SYSTEM
    ]).toContain(down.primaryService);
  });

  it("site ok com SEO fraco recebe SEO", () => {
    const result = engine.recommend(
      input({ category: "Gráfica", hasWebsite: true, websiteSeoScore: 20 })
    );
    expect(result.primaryService).toBe(RecommendedService.SEO);
  });

  it("site saudável sem match vertical fica como UNKNOWN", () => {
    const result = engine.recommend(
      input({ category: "Gráfica", hasWebsite: true, websiteSeoScore: 85 })
    );
    expect(result.primaryService).toBe(RecommendedService.UNKNOWN);
  });

  it("toda recomendação vem com razões, confiança e ticket", () => {
    const result = engine.recommend(input({ category: "Clínica" }));
    expect(result.reasons.length).toBeGreaterThan(0);
    expect(result.confidence).toBeDefined();
    expect(result.estimatedTicketMax).toBeGreaterThanOrEqual(result.estimatedTicketMin);
  });

  it("retorna alternativas e informações ausentes", () => {
    const result = engine.recommend(input({ category: "Clínica", reviewsCount: null }));

    expect(result.alternatives.length).toBeGreaterThan(0);
    expect(result.missingInformation).toContain("quantidade de avaliações");
  });

  it("não recomenda sistema personalizado com um único sinal fraco", () => {
    const result = engine.recommend(input({ category: "Transportadora" }));

    expect(result.primaryService).toBe(RecommendedService.UNKNOWN);
    expect(result.alternatives).toContain(RecommendedService.CUSTOM_SYSTEM);
    expect(result.confidence).toBe("LOW");
  });
});

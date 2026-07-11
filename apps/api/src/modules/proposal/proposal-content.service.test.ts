import { describe, expect, it } from "vitest";
import { type Company, type Opportunity } from "@prospectflow/database";
import { RecommendedService } from "@prospectflow/shared";
import { ProposalContentService } from "./proposal-content.service.js";
import { PRELIMINARY_SCOPE_WARNING } from "./scope-templates.js";

const contentService = new ProposalContentService();

const company = {
  id: "c1",
  name: "Clínica Exemplo",
  category: "Clínica odontológica",
  city: "São Paulo",
  state: "SP",
  rating: 4.8,
  reviewsCount: 312,
  websiteUrl: null,
  phone: "11 99999-0000",
  email: null
} as unknown as Company;

const opportunity = {
  id: "o1",
  score: 92,
  reasonsJson: ["Empresa sem site", "Alta quantidade de avaliações"]
} as unknown as Opportunity;

describe("ProposalContentService (Sistema — templates, sem IA)", () => {
  const content = contentService.generate({
    company,
    opportunity,
    websiteAnalysis: null,
    selectedService: RecommendedService.INSTITUTIONAL_WEBSITE
  });

  it("usa somente dados fornecidos (nome, nota, avaliações)", () => {
    expect(content.executiveSummary).toContain("Clínica Exemplo");
    expect(content.executiveSummary).toContain("4.8");
    expect(content.executiveSummary).toContain("312");
  });

  it("não inventa métricas proibidas nas seções narrativas", () => {
    // As exclusões podem citar "tráfego pago" como serviço NÃO incluído;
    // o que não pode existir é métrica inventada na narrativa comercial.
    const narrative = [
      content.executiveSummary,
      content.diagnosis,
      content.recommendedSolution
    ]
      .join(" ")
      .toLowerCase();

    for (const forbidden of ["seguidores", "faturamento", "tráfego", "% do mercado"]) {
      expect(narrative).not.toContain(forbidden);
    }
  });

  it("aponta a ausência de site no diagnóstico", () => {
    expect(content.diagnosis).toContain("não possui site");
    expect(content.diagnosis).toContain("Empresa sem site");
  });

  it("nunca menciona valores monetários (preço é do sistema de pricing)", () => {
    expect(content.recommendedSolution).not.toMatch(/R\$\s?\d/);
    expect(content.executiveSummary).not.toMatch(/R\$\s?\d/);
  });

  it("inclui aviso de escopo preliminar para sistema personalizado", () => {
    const preliminary = contentService.generate({
      company,
      opportunity,
      websiteAnalysis: null,
      selectedService: RecommendedService.CUSTOM_SYSTEM
    });
    expect(preliminary.assumptions).toContain(PRELIMINARY_SCOPE_WARNING);
  });
});

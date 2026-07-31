import { describe, expect, it } from "vitest";
import { proposalContentService } from "./proposal-content.service.js";

/**
 * O diagnóstico é lido pelo CLIENTE. Sinais que existem para o operador
 * pontuar o lead ("Telefone disponível") não podem vazar para lá: além de não
 * dizerem nada a quem recebe, denunciam que o texto foi montado por robô.
 */
function contexto(reasons: string[]) {
  return {
    company: {
      name: "APICE SERVICOS ODONTOLOGICOS",
      city: "CAMPINA GRANDE",
      state: "PB",
      category: "odontologia",
      websiteUrl: null,
      rating: 4.5,
      reviewsCount: 51
    },
    opportunity: { reasonsJson: reasons },
    websiteAnalysis: null,
    selectedService: "INSTITUTIONAL_WEBSITE",
    organizationName: "Gabriel Dev"
  } as never;
}

describe("diagnóstico da proposta", () => {
  it("não expõe sinais internos do motor de score", () => {
    const { diagnosis } = proposalContentService.generate(
      contexto([
        "Nenhum site encontrado nas fontes consultadas",
        "Empresa ativa",
        "Telefone disponível",
        "Email disponível"
      ])
    );

    expect(diagnosis).not.toMatch(/Telefone dispon/i);
    expect(diagnosis).not.toMatch(/Email dispon/i);
    expect(diagnosis).not.toMatch(/Empresa ativa/i);
  });

  it("mantém o sinal que o cliente reconhece como problema dele", () => {
    const { diagnosis } = proposalContentService.generate(
      contexto(["Nenhum site encontrado nas fontes consultadas", "Telefone disponível"])
    );

    expect(diagnosis).toMatch(/site/i);
  });

  it("omite a seção inteira quando sobra só ruído interno", () => {
    const { diagnosis } = proposalContentService.generate(
      contexto(["Empresa ativa", "Telefone disponível", "Endereço completo"])
    );

    expect(diagnosis).not.toMatch(/Pontos observados/i);
  });
});

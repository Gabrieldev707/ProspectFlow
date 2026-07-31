import { describe, expect, it } from "vitest";
import { normalizeMunicipio } from "./receita-provider.js";

/**
 * Regressão de uma falha SILENCIOSA: buscar "Solânea" devolvia zero empresas
 * sem erro algum, porque a Receita grava "SOLANEA" e o `mode: "insensitive"`
 * do Prisma só ignora caixa, não acento. Parecia cidade sem mercado.
 */
describe("normalizeMunicipio", () => {
  it("remove acento e padroniza a caixa", () => {
    expect(normalizeMunicipio("Solânea")).toBe("SOLANEA");
    expect(normalizeMunicipio("Mossoró")).toBe("MOSSORO");
    expect(normalizeMunicipio("São Bento")).toBe("SAO BENTO");
    expect(normalizeMunicipio("Juazeiro do Norte")).toBe("JUAZEIRO DO NORTE");
    expect(normalizeMunicipio("Paço do Lumiar")).toBe("PACO DO LUMIAR");
  });

  it("não altera cidade que já está no formato da Receita", () => {
    expect(normalizeMunicipio("BANANEIRAS")).toBe("BANANEIRAS");
    expect(normalizeMunicipio("CAMPINA GRANDE")).toBe("CAMPINA GRANDE");
  });

  it("tolera espaço sobrando na digitação", () => {
    expect(normalizeMunicipio("  Areia  ")).toBe("AREIA");
  });

  it("preserva o espaço interno do nome composto", () => {
    expect(normalizeMunicipio("Alagoa Grande")).toBe("ALAGOA GRANDE");
  });
});

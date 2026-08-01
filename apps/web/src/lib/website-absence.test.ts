import { describe, expect, it } from "vitest";
import { websiteAbsence } from "./website-absence.js";

/**
 * A medição que originou este módulo: 400 empresas marcadas
 * NOT_FOUND_AFTER_SEARCH, todas de score alto, 180 delas COM site. A tela
 * chamava as duas situações de "Sem site (confirmado)" — a que foi conferida
 * no Maps e a que só passou pela busca.
 */
describe("websiteAbsence", () => {
  it("separa ausencia conferida duas vezes da conferida so pela busca", () => {
    const duasVezes = websiteAbsence({
      websiteUrl: null,
      websiteStatus: "NOT_FOUND_AFTER_SEARCH",
      rating: 4.8
    });
    const soBusca = websiteAbsence({
      websiteUrl: null,
      websiteStatus: "NOT_FOUND_AFTER_SEARCH",
      rating: null
    });

    expect(duasVezes.safeToPitch).toBe(true);
    expect(soBusca.safeToPitch).toBe(false);
    expect(duasVezes.label).not.toBe(soBusca.label);
  });

  it("a URL encontrada vence qualquer status", () => {
    // Estado real na base: empresas gravadas como NOT_FOUND_AFTER_SEARCH que
    // depois tiveram o site descoberto pelo Maps.
    const resultado = websiteAbsence({
      websiteUrl: "https://pousadadatorre.com.br",
      websiteStatus: "NOT_FOUND_AFTER_SEARCH",
      rating: 4.5
    });
    expect(resultado.tone).toBe("found");
    expect(resultado.safeToPitch).toBe(false);
  });

  it("nunca autoriza o pitch com ausencia nao verificada", () => {
    for (const status of ["UNKNOWN", "INACCESSIBLE", "JS_RENDER_REQUIRED"]) {
      expect(
        websiteAbsence({ websiteUrl: null, websiteStatus: status, rating: 4.9 }).safeToPitch
      ).toBe(false);
    }
  });
});

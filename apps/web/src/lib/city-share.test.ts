import { describe, expect, it } from "vitest";
import { cityShares } from "./city-share.js";

/** Os números reais do painel em 01/08/2026, quando o erro apareceu. */
const CIDADES = [
  { label: "MANAUS", count: 427 },
  { label: "BELEM", count: 397 },
  { label: "FORTALEZA", count: 380 },
  { label: "CAMPO GRANDE", count: 368 },
  { label: "FLORIANOPOLIS", count: 357 },
  { label: "JOAO PESSOA", count: 353 },
  { label: "CUIABA", count: 350 }
];
const BASE = 9_335;

describe("cityShares", () => {
  it("mede sobre a base INTEIRA, não sobre as fatias desenhadas", () => {
    const { slices } = cityShares(CIDADES, BASE);
    const manaus = slices.find((s) => s.label === "MANAUS")!;

    // 427/9335 = 4,57%. A conta antiga somava só as sete (2.632) e dava 16%.
    expect(manaus.percentOfBase).toBe(5);
    expect(manaus.percentOfBase).not.toBe(16);
  });

  it("as fatias exibidas NÃO somam 100% quando há mais cidades", () => {
    const { slices } = cityShares(CIDADES, BASE);
    const soma = slices.reduce((total, fatia) => total + fatia.percentOfBase, 0);

    // Este é o ponto. A versão antiga somava 100% por construção, o que fazia
    // sete cidades parecerem a operação inteira.
    expect(soma).toBeLessThan(35);
  });

  it("informa quanto as exibidas cobrem — o número que faltava na tela", () => {
    const { coveragePercent } = cityShares(CIDADES, BASE);
    // 2.632 de 9.335 = 28%.
    expect(coveragePercent).toBe(28);
  });

  it("sem base conhecida, cai na soma das fatias e diz cobertura total", () => {
    const { slices, coveragePercent } = cityShares(CIDADES, 0);
    expect(coveragePercent).toBe(100);
    // Dividir por zero seria pior; e 16% aqui é honesto, porque é tudo que se
    // sabe quando a base não veio.
    expect(slices.find((s) => s.label === "MANAUS")!.percentOfBase).toBe(16);
  });

  it("uma cidade só, que é a base toda, dá 100%", () => {
    const { slices, coveragePercent } = cityShares([{ label: "JOAO PESSOA", count: 40 }], 40);
    expect(slices[0]!.percentOfBase).toBe(100);
    expect(coveragePercent).toBe(100);
  });

  it("lista vazia não quebra nem inventa porcentagem", () => {
    const { slices, coveragePercent } = cityShares([], 9_335);
    expect(slices).toEqual([]);
    expect(coveragePercent).toBe(0);
  });
});

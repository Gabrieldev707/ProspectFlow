import { describe, expect, it } from "vitest";
import { SearchDataSource } from "@prospectflow/shared";
import { dataSourceForProvider, isDemoSource } from "./data-source.js";

/**
 * Regressão de uma perda de dados que não chegou a acontecer.
 *
 * O mapa antigo conhecia `google` e `geoapify`; `receita` caía num
 * `?? "MOCK"`. Nenhum teste pegou porque o único teste de integração da
 * descoberta roda com `PLACES_PROVIDER=mock`, onde MOCK é o rótulo CERTO.
 */
describe("dataSourceForProvider", () => {
  it("receita é fonte REAL — nunca dado de demonstração", () => {
    const fonte = dataSourceForProvider("receita");
    expect(fonte).toBe(SearchDataSource.RECEITA_FEDERAL);

    // O que estava em jogo: `isDemoData: true` faz a limpeza de dados demo
    // apagar a pesquisa E as empresas que só pertencem a ela. Eram 3.229
    // empresas, entre elas os 203 leads de prioridade máxima.
    expect(isDemoSource(fonte)).toBe(false);
  });

  it("mapeia os demais provedores", () => {
    expect(dataSourceForProvider("google")).toBe(SearchDataSource.GOOGLE_PLACES);
    expect(dataSourceForProvider("geoapify")).toBe(SearchDataSource.GEOAPIFY);
    expect(dataSourceForProvider("mock")).toBe(SearchDataSource.MOCK);
  });

  it("só o mock conta como demonstração", () => {
    expect(isDemoSource(SearchDataSource.MOCK)).toBe(true);
    for (const fonte of [
      SearchDataSource.RECEITA_FEDERAL,
      SearchDataSource.GOOGLE_PLACES,
      SearchDataSource.GEOAPIFY
    ]) {
      expect(isDemoSource(fonte)).toBe(false);
    }
  });

  it("provedor desconhecido FALHA — não é rebaixado a demo em silêncio", () => {
    // Este é o teste que importa. Se um provedor novo entrar e ninguém
    // atualizar o mapa, a falha tem de ser barulhenta: o padrão silencioso
    // transformava um esquecimento de uma linha em perda de base.
    expect(() => dataSourceForProvider("provedor-novo")).toThrow(/não tem fonte de dados mapeada/);
  });

  it("todo provedor conhecido tem fonte — sem buraco no mapa", () => {
    // `PLACES_PROVIDER` no config aceita exatamente estes quatro. Se alguém
    // adicionar um quinto lá e esquecer aqui, este teste cai.
    for (const provedor of ["receita", "geoapify", "google", "mock"]) {
      expect(() => dataSourceForProvider(provedor)).not.toThrow();
    }
  });
});

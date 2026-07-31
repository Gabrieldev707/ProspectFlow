import { describe, expect, it } from "vitest";
import { allProspectableCnaes, labelForCnae, mapNicheToCnaes } from "./cnae-map.js";

describe("mapNicheToCnaes", () => {
  it("mapeia barbearia para o CNAE oficial — e NADA de bar", () => {
    const cnaes = mapNicheToCnaes("Barbearia");
    expect(cnaes).toContain("9602501"); // cabeleireiro/barbearia
    // O bug original: "barbearia".includes("bar") trazia catering.bar.
    // Com CNAE isso é estruturalmente impossível — não há como um código
    // numérico oficial "casar por engano".
    expect(cnaes).toHaveLength(1);
  });

  it("mapeia os nichos principais", () => {
    expect(mapNicheToCnaes("Odontologia")).toContain("8630504");
    expect(mapNicheToCnaes("Fisioterapia")).toContain("8650004");
    expect(mapNicheToCnaes("Clínicas")).toContain("8630503");
    expect(mapNicheToCnaes("Advocacia")).toContain("6911701");
  });

  it("ignora acentuação e caixa", () => {
    expect(mapNicheToCnaes("NUTRIÇÃO")).toContain("8650002");
    expect(mapNicheToCnaes("estética")).toContain("9602502");
  });

  it("considera as keywords além do nicho", () => {
    expect(mapNicheToCnaes("Serviços", ["dentista"])).toContain("8630504");
  });

  it("nicho não mapeado devolve VAZIO — nunca resultado errado", () => {
    // Preferimos zero resultado (honesto e visível) a resultado errado
    // (que envenena a proposta).
    expect(mapNicheToCnaes("Torneiros mecânicos de precisão")).toEqual([]);
    expect(mapNicheToCnaes("")).toEqual([]);
  });

  it("acumula CNAEs quando o nicho cobre mais de um grupo", () => {
    const cnaes = mapNicheToCnaes("pet shop e veterinária");
    expect(cnaes).toEqual(expect.arrayContaining(["4789004", "7500100"]));
  });
});

describe("allProspectableCnaes", () => {
  it("é o recorte da carga do Brasil inteiro (sem duplicatas)", () => {
    const cnaes = allProspectableCnaes();
    expect(cnaes.length).toBeGreaterThan(15);
    expect(new Set(cnaes).size).toBe(cnaes.length);
    expect(cnaes.every((cnae) => /^\d{7}$/.test(cnae))).toBe(true);
  });
});

describe("segmentos validados na tabela oficial da Receita", () => {
  // Todos estes códigos foram conferidos via `pnpm cnae:search`, nunca digitados
  // de memória: CNAE errado não dá erro, dá ZERO resultado — e você concluiria
  // que "não tem tatuador na cidade" quando o código é que estava errado.
  it("tatuagem → 9609-2/06", () => {
    expect(mapNicheToCnaes("Estúdio de tatuagem")).toContain("9609206");
    expect(mapNicheToCnaes("tattoo")).toContain("9609206");
  });

  it("seguros mapeia o CORRETOR, não a seguradora", () => {
    const cnaes = mapNicheToCnaes("Corretor de seguros");
    expect(cnaes).toContain("6622300"); // corretores e agentes
    expect(cnaes).not.toContain("6511101"); // sociedade seguradora — não é PME local
  });

  it("hotel e pousada → alojamento", () => {
    expect(mapNicheToCnaes("Pousada")).toContain("5510801");
    expect(mapNicheToCnaes("Hotel")).toContain("5510801");
  });

  it("buffet funciona mesmo a Receita grafando 'bufê'", () => {
    expect(mapNicheToCnaes("Buffet")).toContain("5620102");
    expect(mapNicheToCnaes("Casa de festas")).toContain("8230002");
  });

  it("loja de roupas e móveis mapeiam o VAREJO, não a fábrica", () => {
    expect(mapNicheToCnaes("Loja de roupas")).toContain("4781400");
    expect(mapNicheToCnaes("Móveis")).toContain("4754701");
    // 1412-6/01 é confecção (fábrica) — não é o nosso alvo.
    expect(mapNicheToCnaes("Loja de roupas")).not.toContain("1412601");
  });

  it("escola e curso de idiomas", () => {
    expect(mapNicheToCnaes("Curso de idiomas")).toContain("8593700");
  });
});

describe("labelForCnae", () => {
  it("traduz o código de volta para um rótulo legível", () => {
    expect(labelForCnae("9602501")).toBe("Barbearia e cabeleireiro");
    expect(labelForCnae("8630504")).toBe("Odontologia");
    expect(labelForCnae("0000000")).toBeNull();
  });
});

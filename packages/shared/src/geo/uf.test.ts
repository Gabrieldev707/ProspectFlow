import { describe, expect, it } from "vitest";
import { resolveUF } from "./uf.js";

/**
 * Regressao de um caso real: o campo "Estado" do Radar tinha placeholder
 * "Sao Paulo" e o provider fazia `state.slice(0, 2)`. Quem seguia a instrucao
 * da propria tela produzia "SA" — sigla inexistente — e a busca voltava vazia
 * sem erro. A interface instruia o usuario a errar.
 */
describe("resolveUF", () => {
  it("aceita a sigla", () => {
    expect(resolveUF("PB")).toBe("PB");
    expect(resolveUF("pb")).toBe("PB");
    expect(resolveUF("  sc  ")).toBe("SC");
  });

  it("aceita o nome por extenso, com ou sem acento", () => {
    expect(resolveUF("São Paulo")).toBe("SP");
    expect(resolveUF("sao paulo")).toBe("SP");
    expect(resolveUF("Paraíba")).toBe("PB");
    expect(resolveUF("PARAIBA")).toBe("PB");
    expect(resolveUF("Goiás")).toBe("GO");
    expect(resolveUF("Rio Grande do Norte")).toBe("RN");
    expect(resolveUF("Distrito Federal")).toBe("DF");
  });

  it("NAO corta o nome para inventar uma sigla", () => {
    // Era exatamente isto que quebrava: "São Paulo" -> "SÃ".
    expect(resolveUF("SÃ")).toBeNull();
    expect(resolveUF("XX")).toBeNull();
    expect(resolveUF("Sao Pau")).toBeNull();
  });

  it("recusa vazio em vez de chutar", () => {
    expect(resolveUF("")).toBeNull();
    expect(resolveUF("   ")).toBeNull();
    expect(resolveUF(null)).toBeNull();
    expect(resolveUF(undefined)).toBeNull();
  });
});

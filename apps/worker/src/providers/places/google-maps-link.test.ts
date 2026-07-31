import { describe, expect, it } from "vitest";
import { buildGoogleMapsSearchUrl, resolveGoogleMapsUrl } from "./google-maps-link.js";

function queryOf(url: string): string {
  return decodeURIComponent(new URL(url).searchParams.get("query") ?? "");
}

describe("buildGoogleMapsSearchUrl", () => {
  it("monta a busca com nome e endereço completo", () => {
    const url = buildGoogleMapsSearchUrl({
      name: "Barbearia do Zé",
      addressLine: "Rua Augusta, 1200",
      district: "Consolação",
      city: "São Paulo",
      state: "SP"
    });

    expect(url).toBeTruthy();
    expect(queryOf(url!)).toBe(
      "Barbearia do Zé, Rua Augusta, 1200, Consolação, São Paulo, SP"
    );
  });

  it("codifica acentos e espaços na URL", () => {
    const url = buildGoogleMapsSearchUrl({ name: "Clínica São João", city: "São Paulo" });
    expect(url).toContain("https://www.google.com/maps/search/?api=1&query=");
    expect(url).not.toContain(" ");
    expect(queryOf(url!)).toBe("Clínica São João, São Paulo");
  });

  it("funciona só com o nome quando não há endereço", () => {
    const url = buildGoogleMapsSearchUrl({ name: "Odonto Prime" });
    expect(queryOf(url!)).toBe("Odonto Prime");
  });

  it("não repete termos duplicados (bairro igual à cidade)", () => {
    const url = buildGoogleMapsSearchUrl({
      name: "Pet Shop Amigo",
      district: "Santos",
      city: "Santos"
    });
    expect(queryOf(url!)).toBe("Pet Shop Amigo, Santos");
  });

  it("retorna null sem nome", () => {
    expect(buildGoogleMapsSearchUrl({ name: "   " })).toBeNull();
  });
});

describe("resolveGoogleMapsUrl", () => {
  it("preserva a URL oficial do provider quando existir", () => {
    const official = "https://maps.google.com/?cid=12345";
    expect(resolveGoogleMapsUrl(official, { name: "Qualquer" })).toBe(official);
  });

  it("deriva a URL quando o provider não fornece (caso Geoapify)", () => {
    const url = resolveGoogleMapsUrl(null, { name: "Estética Bella", city: "Campinas" });
    expect(queryOf(url!)).toBe("Estética Bella, Campinas");
  });

  it("trata string vazia do provider como ausente", () => {
    const url = resolveGoogleMapsUrl("  ", { name: "Fisio Vida", city: "Curitiba" });
    expect(queryOf(url!)).toBe("Fisio Vida, Curitiba");
  });
});

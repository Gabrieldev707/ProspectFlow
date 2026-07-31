import { describe, expect, it, vi } from "vitest";
import {
  isSocialUrl,
  SerperPlacesEnricher,
  toPlacesEnrichment
} from "./serper-places.js";

describe("isSocialUrl", () => {
  it("reconhece redes sociais e encurtadores de bio", () => {
    for (const url of [
      "https://www.instagram.com/admadvocacia/",
      "https://facebook.com/clinica",
      "https://linktr.ee/clinica",
      "https://wa.me/5583999999999",
      "https://bio.link/clinica"
    ]) {
      expect(isSocialUrl(url), url).toBe(true);
    }
  });

  it("perfil em plataforma de terceiro não é site próprio", () => {
    // Casos reais encontrados no enriquecimento: marcar como 'tem site'
    // descartaria justamente quem depende da plataforma alheia.
    for (const url of [
      "https://dalonio.jusbrasil.com.br/",
      "https://aol.imedicina.com.br/account/45373/multi-clinic/scheduling",
      "https://minhaclinica.negocio.site",
      "https://clinica.wixsite.com/home"
    ]) {
      expect(isSocialUrl(url), url).toBe(true);
    }
  });

  it("não confunde site próprio com rede social", () => {
    for (const url of [
      "http://www.almeidaadvs.com.br/",
      "https://clinica.com.br",
      // Nome de domínio que contém a palavra, mas não é a rede.
      "https://instagram-marketing.com.br"
    ]) {
      expect(isSocialUrl(url), url).toBe(false);
    }
  });

  it("não quebra com URL inválida", () => {
    expect(isSocialUrl("não é uma url")).toBe(false);
  });
});

describe("toPlacesEnrichment", () => {
  it("site real contradiz a ausência verificada", () => {
    // Caso real: 'ALMEIDA ADVOGADOS' estava marcada como sem site, mas o
    // domínio abrevia o nome e por isso não passou na prova de posse.
    const result = toPlacesEnrichment({
      title: "Almeida - Advogados",
      website: "http://www.almeidaadvs.com.br/",
      rating: 5,
      ratingCount: 2
    });
    expect(result?.websiteUrl).toBe("http://www.almeidaadvs.com.br/");
    expect(result?.socialUrl).toBeNull();
    expect(result?.contradictsVerifiedAbsence).toBe(true);
    expect(result?.rating).toBe(5);
    expect(result?.reviewsCount).toBe(2);
  });

  it("Instagram no campo website NÃO conta como site", () => {
    // Empresa que só tem rede social continua sendo o melhor lead da base:
    // marcar como 'tem site' a descartaria sem motivo.
    const result = toPlacesEnrichment({
      title: "AD & MW Advogados",
      website: "https://www.instagram.com/admadvocacia/",
      rating: 4.8,
      ratingCount: 30
    });
    expect(result?.websiteUrl).toBeNull();
    expect(result?.socialUrl).toBe("https://www.instagram.com/admadvocacia/");
    expect(result?.contradictsVerifiedAbsence).toBe(false);
  });

  it("descarta nota e contagem zeradas em vez de punir o lead", () => {
    const result = toPlacesEnrichment({ title: "Clínica", rating: 0, ratingCount: 0 });
    expect(result?.rating).toBeNull();
    expect(result?.reviewsCount).toBeNull();
  });

  it("devolve null quando o Maps não encontra o estabelecimento", () => {
    expect(toPlacesEnrichment(null)).toBeNull();
    expect(toPlacesEnrichment(undefined)).toBeNull();
  });
});

describe("SerperPlacesEnricher", () => {
  it("monta a query com nome, cidade e UF e lê o primeiro resultado", async () => {
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        places: [{ title: "Ápice", rating: 4.5, ratingCount: 51 }]
      })
    });
    const enricher = new SerperPlacesEnricher({ apiKey: "k", fetchFn: fetchFn as never });

    const result = await enricher.enrich("APICE SERVICOS ODONTOLOGICOS", "Campina Grande", "PB");

    expect(result?.rating).toBe(4.5);
    expect(result?.reviewsCount).toBe(51);
    const [, init] = fetchFn.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(String(init.body));
    expect(body.q).toBe("APICE SERVICOS ODONTOLOGICOS Campina Grande PB");
    expect(body.gl).toBe("br");
  });

  it("falha silenciosa: erro de rede ou HTTP não derruba o pipeline", async () => {
    const rejeita = vi.fn().mockRejectedValue(new Error("timeout"));
    const erroHttp = vi.fn().mockResolvedValue({ ok: false, status: 429 });

    expect(
      await new SerperPlacesEnricher({ apiKey: "k", fetchFn: rejeita as never })
        .enrich("X", "Y", "PB")
    ).toBeNull();
    expect(
      await new SerperPlacesEnricher({ apiKey: "k", fetchFn: erroHttp as never })
        .enrich("X", "Y", "PB")
    ).toBeNull();
  });
});

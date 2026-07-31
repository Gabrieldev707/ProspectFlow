import { describe, expect, it } from "vitest";
import { extractBioSnippet, parseInstagramProfile } from "./instagram-candidate.js";

describe("parseInstagramProfile", () => {
  it("extrai o perfil de uma URL canônica", () => {
    expect(parseInstagramProfile("https://www.instagram.com/barbearia.doze")).toEqual({
      handle: "barbearia.doze",
      profileUrl: "https://www.instagram.com/barbearia.doze"
    });
  });

  it("ignora query string que o Google costuma anexar", () => {
    const profile = parseInstagramProfile("https://instagram.com/clinica_sorria?hl=pt-br");
    expect(profile?.handle).toBe("clinica_sorria");
    expect(profile?.profileUrl).toBe("https://www.instagram.com/clinica_sorria");
  });

  it("aceita barra final", () => {
    expect(parseInstagramProfile("https://www.instagram.com/odontoprime/")?.handle).toBe(
      "odontoprime"
    );
  });

  it("REJEITA posts, reels e stories — não são canal de contato", () => {
    expect(parseInstagramProfile("https://www.instagram.com/p/CxYz123/")).toBeNull();
    expect(parseInstagramProfile("https://www.instagram.com/reel/AbC987/")).toBeNull();
    expect(parseInstagramProfile("https://www.instagram.com/explore/tags/barbearia/")).toBeNull();
    expect(parseInstagramProfile("https://www.instagram.com/stories/alguem/")).toBeNull();
  });

  it("rejeita páginas institucionais da Meta", () => {
    expect(parseInstagramProfile("https://www.instagram.com/about")).toBeNull();
    expect(parseInstagramProfile("https://www.instagram.com/accounts")).toBeNull();
  });

  it("rejeita URLs que não são do Instagram", () => {
    expect(parseInstagramProfile("https://facebook.com/barbearia")).toBeNull();
    expect(parseInstagramProfile("nao-e-url")).toBeNull();
  });
});

describe("extractBioSnippet", () => {
  it("preserva a bio inteira (telefone pode estar em qualquer parte)", () => {
    const bio = "1,234 Followers · Barbearia em SP · Agende: (11) 99999-8888";
    expect(extractBioSnippet(bio)).toBe(bio);
  });

  it("retorna null para snippet vazio", () => {
    expect(extractBioSnippet("   ")).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { isKnownDirectoryDomain, looksLikeDirectory } from "./directory-heuristic.js";

describe("isKnownDirectoryDomain", () => {
  it("reconhece diretórios e redes sociais conhecidos", () => {
    expect(isKnownDirectoryDomain("www.ruasdobrasil.com.br")).toBe(true);
    expect(isKnownDirectoryDomain("apontador.com.br")).toBe(true);
    expect(isKnownDirectoryDomain("cnpj.biz")).toBe(true);
    expect(isKnownDirectoryDomain("instagram.com")).toBe(true);
    expect(isKnownDirectoryDomain("sp.telelistas.net")).toBe(true);
  });

  it("não marca o site institucional de uma empresa", () => {
    expect(isKnownDirectoryDomain("barbeariadoze.com.br")).toBe(false);
    expect(isKnownDirectoryDomain("clinicasorriafacil.com.br")).toBe(false);
  });
});

describe("looksLikeDirectory", () => {
  it("pega o caso real: agregador de ruas/empresas", () => {
    const verdict = looksLikeDirectory({
      url: "https://www.ruasdobrasil.com.br/sp/sao-paulo/rua-augusta",
      title: "Rua Augusta - São Paulo",
      snippet: "Empresas na Rua Augusta"
    });
    expect(verdict.isDirectory).toBe(true);
  });

  it("pega diretório desconhecido pelo padrão de URL", () => {
    const verdict = looksLikeDirectory({
      url: "https://guiadobairro.com.br/empresas/barbearia-do-ze",
      title: "Barbearia do Zé",
      snippet: "Confira o telefone"
    });
    expect(verdict.isDirectory).toBe(true);
    expect(verdict.reason).toMatch(/listagem/i);
  });

  it("pega diretório desconhecido pelo título", () => {
    const verdict = looksLikeDirectory({
      url: "https://sitequalquer.com.br/pagina",
      title: "Barbearia do Zé - Telefone e Endereço",
      snippet: "Veja mais"
    });
    expect(verdict.isDirectory).toBe(true);
    expect(verdict.reason).toMatch(/título/i);
  });

  it("pega listagem pela densidade de telefones distintos", () => {
    const verdict = looksLikeDirectory({
      url: "https://portalregional.com.br/pagina",
      title: "Barbearias na região",
      snippet: "(11) 3333-1111 (11) 3333-2222 (11) 3333-3333"
    });
    expect(verdict.isDirectory).toBe(true);
    expect(verdict.reason).toMatch(/múltiplos telefones/i);
  });

  it("NÃO marca o site institucional legítimo como diretório", () => {
    const verdict = looksLikeDirectory({
      url: "https://barbeariadoze.com.br/",
      title: "Barbearia do Zé | Cortes masculinos em São Paulo",
      snippet: "Agende seu horário. (11) 3333-1111"
    });
    expect(verdict.isDirectory).toBe(false);
  });
});

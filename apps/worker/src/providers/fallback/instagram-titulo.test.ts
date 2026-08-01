import { describe, expect, it } from "vitest";
import { extrairNomeExibido, pareceperfilReal } from "./instagram-titulo.js";

/** Títulos REAIS, capturados no navegador durante a verificação de 01/08/2026. */
const REAIS = {
  eydental: "DENTISTA | Campina Grande (@eydentalpb) • Fotos e vídeos do Instagram",
  magicWire:
    "Sistema Magic Wire | 100% imperceptível (@magicwire.oficial) • Fotos e vídeos do Instagram",
  franklin:
    "Franklin Medeiros Advocacia (@franklinmedeirosadvocacia) • Fotos e vídeos do Instagram"
};

describe("extrairNomeExibido", () => {
  it("pega o nome comercial antes do handle", () => {
    expect(extrairNomeExibido(REAIS.eydental)).toBe("DENTISTA | Campina Grande");
    expect(extrairNomeExibido(REAIS.magicWire)).toBe("Sistema Magic Wire | 100% imperceptível");
    expect(extrairNomeExibido(REAIS.franklin)).toBe("Franklin Medeiros Advocacia");
  });

  it("devolve null quando nao ha handle no titulo", () => {
    expect(extrairNomeExibido("Instagram")).toBeNull();
  });
});

describe("pareceperfilReal", () => {
  /**
   * O ponto do módulo inteiro. `curl` devolve exatamente "Instagram" — o login
   * wall. Aceitar isso como verificação seria o mesmo erro de concluir que um
   * site está no ar porque respondeu HTTP 200.
   */
  it("REJEITA o titulo do login wall", () => {
    expect(pareceperfilReal("Instagram")).toBe(false);
    expect(pareceperfilReal("")).toBe(false);
  });

  it("aceita titulo com handle, que so o navegador recebe", () => {
    expect(pareceperfilReal(REAIS.eydental)).toBe(true);
    expect(pareceperfilReal(REAIS.magicWire)).toBe(true);
  });

  it("handle com ponto e underscore continua valendo", () => {
    expect(pareceperfilReal("Loja (@loja.top_1) • Fotos")).toBe(true);
  });
});

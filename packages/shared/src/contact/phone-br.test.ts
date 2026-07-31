import { describe, expect, it } from "vitest";
import { formatPhoneBR, isBrazilianMobile, toE164BR } from "./phone-br.js";

describe("toE164BR", () => {
  it("adiciona o código do país no formato que a Receita entrega", () => {
    // Este é o formato exato de assemblePhone() no receita-parser. Sem o 55, o
    // wa.me rejeita o número — era o bug que deixava a base inteira sem contato.
    expect(toE164BR("(11) 98765-4321")).toBe("5511987654321");
    expect(toE164BR("(11) 3333-4444")).toBe("551133334444");
  });

  it("aceita o formato que o Geoapify entrega (OSM, já internacional)", () => {
    expect(toE164BR("+55 11 5555-0000")).toBe("551155550000");
  });

  it("não duplica o código do país de um número já normalizado", () => {
    expect(toE164BR("5511987654321")).toBe("5511987654321");
    expect(toE164BR("+5511987654321")).toBe("5511987654321");
  });

  it("DDD 55 não é confundido com código do país", () => {
    // A armadilha: "55999998888" tem 11 dígitos e começa com 55, mas é um
    // CELULAR de Santa Maria/RS — não um número já internacionalizado. Decidir
    // pelo prefixo em vez do comprimento corromperia a cidade inteira.
    expect(toE164BR("(55) 99999-8888")).toBe("5555999998888");
    expect(toE164BR("55999998888")).toBe("5555999998888");
    expect(toE164BR("(55) 3220-1234")).toBe("555532201234");
  });

  it("remove prefixo de tronco e prefixo internacional discado", () => {
    expect(toE164BR("011 98765-4321")).toBe("5511987654321");
    expect(toE164BR("0055 11 98765-4321")).toBe("5511987654321");
  });

  it("rejeita 0800 e demais não-geográficos", () => {
    // "08001234567" tem 11 dígitos: a regra ingênua de "11 dígitos => prepend 55"
    // produzia "5508001234567", um número inexistente.
    expect(toE164BR("0800 123 4567")).toBeNull();
    expect(toE164BR("0300 123 4567")).toBeNull();
  });

  it("rejeita DDD inexistente em vez de gerar um número plausível", () => {
    expect(toE164BR("(00) 98765-4321")).toBeNull();
    expect(toE164BR("(20) 98765-4321")).toBeNull();
    expect(toE164BR("0000000000")).toBeNull();
  });

  it("migra celular antigo em vez de descartá-lo", () => {
    // DECISÃO INVERTIDA (31/07/2026). Antes: celular de 8 dígitos era rejeitado
    // como "número plausível inventado". O custo apareceu ao medir a base real —
    // o BEBUS BAR & RESTAURANTE (648 avaliações, sem site) caiu para canal EMAIL
    // porque seu "(83) 9356-2061" não era reconhecido nem como celular nem como
    // fixo. A Receita está cheia de cadastro anterior a 2016.
    //
    // O que mudou o julgamento: acrescentar o nono dígito não é chute, é a regra
    // oficial de migração da ANATEL, determinística. E o resultado sai marcado
    // `confirmed: false` em resolveWhatsappTarget — o operador revisa antes de
    // enviar. Ver phone-br-legacy-mobile.test.ts.
    expect(toE164BR("(11) 8765-4321")).toBe("5511987654321");

    // AMBIGUIDADE ASSUMIDA: "(11) 93333-444" é um celular NOVO com um dígito
    // faltando, mas tem o mesmo formato de um celular ANTIGO legítimo — 10
    // dígitos, assinante começando em 9. Não existe forma de distinguir os dois
    // olhando só o número.
    //
    // Escolhemos migrar. Descartar custaria os leads legítimos (a maioria), e o
    // erro que resta é visível: sai como `confirmed: false` e o operador revisa
    // antes de enviar. O caminho oposto perdia lead em silêncio.
    expect(toE164BR("(11) 93333-444")).toBe("5511993333444");
    // Curto de verdade continua recusado.
    expect(toE164BR("(11) 9333-44")).toBeNull();
  });

  it("rejeita entrada vazia, nula ou sem dígitos", () => {
    expect(toE164BR(null)).toBeNull();
    expect(toE164BR(undefined)).toBeNull();
    expect(toE164BR("")).toBeNull();
    expect(toE164BR("sem telefone")).toBeNull();
  });
});

describe("isBrazilianMobile", () => {
  it("separa celular de fixo — é o que autoriza abordar por WhatsApp", () => {
    expect(isBrazilianMobile("(11) 98765-4321")).toBe(true);
    expect(isBrazilianMobile("(11) 3333-4444")).toBe(false); // fixo não tem WhatsApp
    expect(isBrazilianMobile("0800 123 4567")).toBe(false);
    expect(isBrazilianMobile(null)).toBe(false);
  });
});

describe("formatPhoneBR", () => {
  it("formata para leitura humana", () => {
    expect(formatPhoneBR("5511987654321")).toBe("+55 (11) 98765-4321");
    expect(formatPhoneBR("551133334444")).toBe("+55 (11) 3333-4444");
  });

  it("devolve o original quando não consegue normalizar — nunca inventa", () => {
    expect(formatPhoneBR("ramal 204")).toBe("ramal 204");
    expect(formatPhoneBR(null)).toBeNull();
  });
});

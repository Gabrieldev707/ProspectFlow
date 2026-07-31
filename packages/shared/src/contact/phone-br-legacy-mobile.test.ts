import { describe, expect, it } from "vitest";
import { isBrazilianMobile, toE164BR } from "./phone-br.js";
import { resolveWhatsappTarget } from "./contact-links.js";

/**
 * Regressao de um caso REAL: o BEBUS BAR & RESTAURANTE (648 avaliacoes no
 * Google, sem site) entrou na fila com canal EMAIL, apesar de ter celular.
 *
 * O telefone era "(83) 9356-2061" — 8 digitos, formato anterior ao nono digito
 * da ANATEL. A normalizacao so aceitava 10 digitos com assinante comecando em
 * 2-5 (fixo), entao o numero era descartado como INVALIDO: nem celular, nem
 * fixo. O lead caia para e-mail, o pior canal para PME do interior.
 *
 * A base da Receita esta cheia desses: cadastro feito antes de 2016 e nunca
 * atualizado.
 */
describe("celular no formato antigo (pre-nono digito)", () => {
  it("acrescenta o nono digito conforme a regra de migracao", () => {
    // Caso real do BEBUS.
    expect(toE164BR("(83) 9356-2061")).toBe("5583993562061");
    // Faixas antigas 6, 7 e 8 tambem migraram.
    expect(toE164BR("(83) 8726-4743")).toBe("5583987264743");
    expect(toE164BR("(11) 7123-4567")).toBe("5511971234567");
    expect(toE164BR("(21) 6111-2222")).toBe("5521961112222");
  });

  it("passa a ser reconhecido como celular", () => {
    expect(isBrazilianMobile("(83) 9356-2061")).toBe(true);
    expect(isBrazilianMobile("(83) 8726-4743")).toBe(true);
  });

  it("NAO transforma fixo em celular", () => {
    // Assinante 2-5 e fixo e continua fixo — inventar um 9 aqui geraria um
    // numero que nao existe e uma abordagem por WhatsApp que nunca chega.
    expect(toE164BR("(83) 3321-9191")).toBe("558333219191");
    expect(isBrazilianMobile("(83) 3321-9191")).toBe(false);
    expect(isBrazilianMobile("(83) 2222-3333")).toBe(false);
  });

  it("celular ja no formato novo continua intacto", () => {
    expect(toE164BR("(83) 99356-2061")).toBe("5583993562061");
    expect(isBrazilianMobile("(83) 99356-2061")).toBe(true);
  });

  it("o WhatsApp inferido vem marcado como NAO confirmado", () => {
    // A conversao segue a regra oficial, mas a linha pode ter mudado de dono.
    // Quem envia precisa saber que e inferencia.
    const alvo = resolveWhatsappTarget({
      whatsapp: null,
      phone: "(83) 9356-2061"
    } as never);
    expect(alvo).toEqual({ number: "5583993562061", confirmed: false });
  });

  it("WhatsApp declarado vence a inferencia e vem confirmado", () => {
    const alvo = resolveWhatsappTarget({
      whatsapp: "(83) 99999-1111",
      phone: "(83) 9356-2061"
    } as never);
    expect(alvo).toEqual({ number: "5583999991111", confirmed: true });
  });

  it("DDD invalido continua sendo recusado", () => {
    expect(toE164BR("(00) 9356-2061")).toBeNull();
    expect(toE164BR("(10) 9356-2061")).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { toE164BR, isBrazilianMobile } from "./phone-br.js";
import { resolveWhatsappTarget } from "./contact-links.js";

/**
 * Números REAIS de leads de prioridade máxima, como a Receita os entrega.
 *
 * A base guarda tudo no formato de 8 dígitos, anterior ao nono dígito da
 * ANATEL: dos 621 leads quentes, 437 são celular assim e 172 são fixo. Se a
 * conversão falhar, o operador acorda com 437 leads que ele acha que pode
 * chamar no WhatsApp e não pode — ou pior, manda para o número errado.
 */
describe("telefones da Receita viram WhatsApp", () => {
  it("celular antigo ganha o nono dígito", () => {
    // DM ODONTO, Patos/PB — o formato que 437 leads têm.
    expect(toE164BR("(83) 9903-9956")).toBe("5583999039956");
    // Começando em 8 também é celular antigo (96 leads).
    expect(toE164BR("(83) 8795-6252")).toBe("5583987956252");
  });

  it("fixo continua fixo e NÃO vira celular", () => {
    // 172 dos 621. Inventar um "9" aqui criaria um número de outra pessoa.
    expect(toE164BR("(83) 3277-1353")).toBe("558332771353");
    expect(isBrazilianMobile("(83) 3277-1353")).toBe(false);
  });

  it("o alvo de WhatsApp sai como INFERIDO, nunca confirmado", () => {
    // A regra de migração é oficial, mas a linha pode ter mudado de dono.
    // `confirmed: false` é o que faz a tela pedir conferência antes do envio.
    const alvo = resolveWhatsappTarget({
      phone: "(83) 9903-9956",
      whatsapp: null,
      email: null,
      instagramUrl: null
    });
    expect(alvo).toEqual({ number: "5583999039956", confirmed: false });
  });

  it("fixo não vira alvo de WhatsApp", () => {
    const alvo = resolveWhatsappTarget({
      phone: "(83) 3277-1353",
      whatsapp: null,
      email: null,
      instagramUrl: null
    });
    expect(alvo).toBeNull();
  });

  it("whatsapp explícito vence o telefone e vem CONFIRMADO", () => {
    const alvo = resolveWhatsappTarget({
      phone: "(83) 3277-1353",
      whatsapp: "83999039956",
      email: null,
      instagramUrl: null
    });
    expect(alvo).toEqual({ number: "5583999039956", confirmed: true });
  });
});

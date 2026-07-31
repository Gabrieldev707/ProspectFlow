import { describe, expect, it } from "vitest";
import {
  externalHref,
  mailtoHref,
  resolveWhatsappTarget,
  telHref,
  whatsappHref
} from "./contact-links.js";

describe("resolveWhatsappTarget", () => {
  it("destrava a Receita: celular vira alvo de WhatsApp, marcado como inferido", () => {
    // O provider da Receita grava whatsapp: null SEMPRE. Antes, isso significava
    // "sem WhatsApp" e o Hermes mandava LIGAR para a barbearia. Um celular de PME
    // no Brasil é WhatsApp — mas ninguém confirmou, então confirmed: false.
    expect(
      resolveWhatsappTarget({ phone: "(11) 98765-4321", whatsapp: null })
    ).toEqual({ number: "5511987654321", confirmed: false });
  });

  it("prefere o WhatsApp confirmado quando existe evidência direta", () => {
    expect(
      resolveWhatsappTarget({ phone: "(11) 3333-4444", whatsapp: "5511999998888" })
    ).toEqual({ number: "5511999998888", confirmed: true });
  });

  it("fixo NÃO vira alvo de WhatsApp — inventar contato é pior que não ter", () => {
    expect(
      resolveWhatsappTarget({ phone: "(11) 3333-4444", whatsapp: null })
    ).toBeNull();
  });

  it("telefone inválido não vira alvo", () => {
    expect(resolveWhatsappTarget({ phone: "0800 123 4567", whatsapp: null })).toBeNull();
    expect(resolveWhatsappTarget({ phone: null, whatsapp: null })).toBeNull();
  });
});

describe("whatsappHref", () => {
  it("inclui o código do país — o wa.me rejeita o número sem ele", () => {
    expect(whatsappHref("(11) 98765-4321")).toBe("https://wa.me/5511987654321");
  });

  it("codifica a mensagem no text=", () => {
    expect(whatsappHref("5511987654321", "Olá! Tudo bem?")).toBe(
      "https://wa.me/5511987654321?text=Ol%C3%A1!%20Tudo%20bem%3F"
    );
  });

  it("devolve null em vez de um link quebrado", () => {
    expect(whatsappHref("0800 123 4567")).toBeNull();
    expect(whatsappHref(null)).toBeNull();
  });

  it("mensagem vazia não gera ?text= pendurado", () => {
    expect(whatsappHref("5511987654321", "   ")).toBe("https://wa.me/5511987654321");
  });
});

describe("telHref", () => {
  it("produz URI válida — o código antigo gerava tel:(11) 98765-4321", () => {
    // Parênteses e espaço numa URI tel: violam a RFC 3966 e discadores Android
    // recusam.
    expect(telHref("(11) 98765-4321")).toBe("tel:+5511987654321");
  });

  it("devolve null para número inválido", () => {
    expect(telHref("ramal 204")).toBeNull();
  });
});

describe("mailtoHref", () => {
  it("monta o mailto com corpo codificado", () => {
    expect(mailtoHref("contato@loja.com.br", "Olá")).toBe(
      "mailto:contato@loja.com.br?body=Ol%C3%A1"
    );
  });

  it("sem corpo, sem query", () => {
    expect(mailtoHref("contato@loja.com.br")).toBe("mailto:contato@loja.com.br");
    expect(mailtoHref(null)).toBeNull();
  });
});

describe("externalHref", () => {
  it("adiciona o esquema — sem isso o href vira caminho relativo no SPA", () => {
    // normalizeUrl() grava "instagram.com/loja" sem protocolo. Num <a href> isso
    // navega para /app/radar/instagram.com/loja dentro do próprio app.
    expect(externalHref("instagram.com/loja")).toBe("https://instagram.com/loja");
  });

  it("preserva a URL que já tem esquema", () => {
    expect(externalHref("https://instagram.com/loja")).toBe("https://instagram.com/loja");
    expect(externalHref("http://loja.com.br")).toBe("http://loja.com.br");
  });

  it("devolve null para vazio", () => {
    expect(externalHref("  ")).toBeNull();
    expect(externalHref(null)).toBeNull();
  });
});

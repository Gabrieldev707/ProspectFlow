import { describe, expect, it } from "vitest";
import { detectParkedDomain, detectSiteYear, isStaleSite } from "./parked-domain.js";

const realSite = {
  html: "<html><body>...</body></html>",
  visibleText:
    "Barbearia do Zé. Cortes masculinos, barba e sobrancelha em São Paulo. " +
    "Agende seu horário pelo WhatsApp. Trabalhamos de terça a sábado das 9h às 19h. " +
    "Nossa equipe tem 12 anos de experiência no bairro da Consolação.",
  internalLinkCount: 7
};

describe("detectParkedDomain", () => {
  it("detecta 'em construção'", () => {
    const verdict = detectParkedDomain({
      html: "<html><body>Site em construção</body></html>",
      visibleText: "Site em construção. Volte em breve.",
      internalLinkCount: 0
    });
    expect(verdict.isParked).toBe(true);
  });

  it("detecta página de parking de registrador", () => {
    const verdict = detectParkedDomain({
      html: '<html><script src="https://sedoparking.com/park.js"></script></html>',
      visibleText: "Buy this domain",
      internalLinkCount: 0
    });
    expect(verdict.isParked).toBe(true);
    expect(verdict.reason).toMatch(/parking|parkeado/i);
  });

  it("detecta página padrão de servidor", () => {
    const verdict = detectParkedDomain({
      html: "<html><body><h1>Welcome to nginx!</h1></body></html>",
      visibleText: "Welcome to nginx! If you see this page, the web server is working.",
      internalLinkCount: 0
    });
    expect(verdict.isParked).toBe(true);
  });

  it("detecta casca vazia (sem texto e sem navegação)", () => {
    const verdict = detectParkedDomain({
      html: "<html><body><img src='logo.png'></body></html>",
      visibleText: "Bem-vindo",
      internalLinkCount: 0
    });
    expect(verdict.isParked).toBe(true);
    expect(verdict.reason).toMatch(/casca vazia/i);
  });

  it("NÃO marca um site real de empresa como parkeado", () => {
    expect(detectParkedDomain(realSite).isParked).toBe(false);
  });

  it("não confunde site pequeno mas real (tem conteúdo e navegação)", () => {
    const verdict = detectParkedDomain({
      html: "<html><body>...</body></html>",
      visibleText:
        "Clínica Sorriso — odontologia em Moema. Implantes, ortodontia e clareamento. " +
        "Ligue (11) 99999-8888 e agende sua avaliação sem compromisso.",
      internalLinkCount: 3
    });
    expect(verdict.isParked).toBe(false);
  });
});

describe("detectSiteYear", () => {
  it("lê o ano do copyright", () => {
    expect(detectSiteYear("© 2016 Barbearia do Zé. Todos os direitos reservados.")).toBe(2016);
  });

  it("pega o ano mais recente em intervalos", () => {
    expect(detectSiteYear("Copyright 2014-2019 Clínica Sorriso")).toBe(2019);
  });

  it("ignora números que não são ano de copyright", () => {
    expect(detectSiteYear("Ligue (11) 3333-4444 · 2000 clientes atendidos")).toBeNull();
  });

  it("retorna null quando não há copyright", () => {
    expect(detectSiteYear("Bem-vindo ao nosso site")).toBeNull();
  });
});

describe("isStaleSite", () => {
  it("marca site parado há 3+ anos", () => {
    expect(isStaleSite(2016)).toBe(true);
  });

  it("não marca site do ano corrente", () => {
    expect(isStaleSite(new Date().getFullYear())).toBe(false);
  });

  it("não inventa quando não há ano", () => {
    expect(isStaleSite(null)).toBe(false);
  });
});

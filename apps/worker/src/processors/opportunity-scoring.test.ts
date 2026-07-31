import { describe, expect, it } from "vitest";
import { WebsitePresence, WebsiteStatus } from "@prospectflow/shared";
import { resolveWebsitePresence } from "./opportunity-scoring.js";

/**
 * Regressão do bug que fazia o Radar perder a capacidade de priorizar.
 *
 * O mapeamento ignorava `websiteStatus` e devolvia UNKNOWN para toda empresa
 * sem URL. Como UNKNOWN vale 12 e VERIFIED_ABSENT vale 30, os leads com
 * ausência CONFIRMADA — os melhores da base, e a própria tese de venda —
 * apareciam como LOW, no mesmo nível de quem nunca foi verificado.
 */
describe("resolveWebsitePresence", () => {
  it("trata ausência confirmada pela busca como verificada", () => {
    expect(
      resolveWebsitePresence(null, WebsiteStatus.NOT_FOUND_AFTER_SEARCH)
    ).toBe(WebsitePresence.VERIFIED_ABSENT);
  });

  it("mantém UNKNOWN quando ninguém verificou", () => {
    expect(resolveWebsitePresence(null, WebsiteStatus.UNKNOWN)).toBe(
      WebsitePresence.UNKNOWN
    );
    expect(resolveWebsitePresence(null, null)).toBe(WebsitePresence.UNKNOWN);
  });

  it("não confunde falha de acesso com ausência de site", () => {
    // O site pode existir e estar fora do ar ou exigir JS. Chamar isso de
    // "não tem site" produziria um argumento de venda falso.
    expect(resolveWebsitePresence(null, WebsiteStatus.INACCESSIBLE)).toBe(
      WebsitePresence.UNKNOWN
    );
    expect(
      resolveWebsitePresence(null, WebsiteStatus.JS_RENDER_REQUIRED)
    ).toBe(WebsitePresence.UNKNOWN);
  });

  it("a URL encontrada sempre vence o status", () => {
    expect(
      resolveWebsitePresence("https://clinica.com.br", WebsiteStatus.UNKNOWN)
    ).toBe(WebsitePresence.PRESENT);
    // Estado inconsistente: se temos a URL, a empresa TEM site.
    expect(
      resolveWebsitePresence(
        "https://clinica.com.br",
        WebsiteStatus.NOT_FOUND_AFTER_SEARCH
      )
    ).toBe(WebsitePresence.PRESENT);
  });
});

import { describe, expect, it } from "vitest";
import { capabilitiesForProvider, PRIORITY_THRESHOLDS } from "../constants.js";
import { opportunityScoringService } from "./opportunity-scoring.js";
import { WebsitePresence, BusinessStatus } from "../enums.js";

/**
 * Regressao do bug que deixava 1.859 oportunidades empilhadas em MEDIUM.
 *
 * `PROVIDER_CAPABILITIES` nao tinha entrada para "receita". A busca caia no
 * padrao, que declara `ratings: true`, e o motor passava a acreditar que a
 * Receita fornece nota. O bonus "negocio validado sem site" (25 pontos) exige
 * `!capabilities.ratings` como alternativa a reputacao — com `true`, a porta
 * ficava trancada e nenhum lead da Receita alcancava prioridade alta.
 */
describe("capacidades da Receita no scoring", () => {
  it("declara que a Receita NAO fornece nota nem avaliacoes", () => {
    const receita = capabilitiesForProvider("receita");
    expect(receita.ratings).toBe(false);
    expect(receita.reviewsCount).toBe(false);
    // Situacao cadastral e o dado mais confiavel sobre a empresa estar viva.
    expect(receita.reliableBusinessStatus).toBe(true);
  });

  it("provider desconhecido continua no padrao conservador", () => {
    expect(capabilitiesForProvider("inexistente").ratings).toBe(true);
    expect(capabilitiesForProvider(null).ratings).toBe(true);
  });

  it("lead completo da Receita alcanca prioridade ALTA", () => {
    // Perfil do melhor lead possivel desta fonte: sem site verificado,
    // telefone, e-mail, Instagram e endereco. Antes da correcao ele parava em
    // 47 — abaixo dos 55 exigidos para HIGH.
    const resultado = opportunityScoringService.score({
      business: {
        rating: null,
        reviewsCount: null,
        businessStatus: BusinessStatus.OPERATIONAL,
        hasPhone: true,
        hasWhatsapp: false,
        hasInstagram: true,
        hasEmail: true,
        hasFullAddress: true
      },
      websitePresence: WebsitePresence.VERIFIED_ABSENT,
      website: null,
      capabilities: capabilitiesForProvider("receita")
    } as never);

    expect(resultado.score).toBeGreaterThanOrEqual(PRIORITY_THRESHOLDS.HIGH);
  });
});

/**
 * Regressao da segunda trava: o bonus de validacao exigia Instagram ou
 * WhatsApp CONFIRMADO. A Receita nunca preenche `whatsapp` (so telefone) e o
 * Instagram aparece em ~7% dos leads — entao o bonus continuava trancado
 * mesmo depois de a fonte declarar `ratings: false`.
 *
 * Exigir um campo que a fonte estruturalmente nao tem e exatamente o erro que
 * o mecanismo de `capabilities` existe para evitar.
 */
describe("validacao por registro oficial", () => {
  const base = {
    business: {
      rating: null,
      reviewsCount: null,
      businessStatus: BusinessStatus.OPERATIONAL,
      hasPhone: true,
      hasWhatsapp: false,
      hasInstagram: false,
      hasEmail: true,
      hasFullAddress: true
    },
    websitePresence: WebsitePresence.VERIFIED_ABSENT,
    website: null,
    capabilities: capabilitiesForProvider("receita")
  };

  it("empresa ATIVA com telefone e endereco vale sem rede social", () => {
    const r = opportunityScoringService.score(base as never);
    expect(r.score).toBeGreaterThanOrEqual(PRIORITY_THRESHOLDS.HIGH);
  });

  it("sem endereco completo o bonus NAO vale — o proxy precisa dos dois", () => {
    const r = opportunityScoringService.score({
      ...base,
      business: { ...base.business, hasFullAddress: false }
    } as never);
    expect(r.score).toBeLessThan(PRIORITY_THRESHOLDS.HIGH);
  });

  it("fonte sem situacao cadastral confiavel continua exigindo rede social", () => {
    // Geoapify/OSM: `reliableBusinessStatus: false`. Ali "empresa ativa" nao e
    // dado oficial, e o proxy volta a depender do canal social.
    const r = opportunityScoringService.score({
      ...base,
      capabilities: capabilitiesForProvider("geoapify")
    } as never);
    expect(r.score).toBeLessThan(PRIORITY_THRESHOLDS.HIGH);
  });
});

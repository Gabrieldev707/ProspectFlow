import { describe, expect, it } from "vitest";
import type { OpportunityDTO } from "@prospectflow/shared";
import {
  formatMissingData,
  formatNullableRate,
  formatOpportunityLocation,
  getPrimaryRecommendationReason,
  getPrimaryScoreReason
} from "./crm-presentation.js";

const opportunity: OpportunityDTO = {
  id: "opp-1", companyId: "company-1", score: 82, priority: "VERY_HIGH",
  recommendedService: "LANDING_PAGE", estimatedTicketMin: 1500,
  estimatedTicketMax: 5000, summary: null,
  reasons: ["Empresa sem site"], risks: [],
  scoreBreakdown: [{ code: "NO_SITE", label: "Sem site", category: "DIGITAL", value: 30, reason: "Empresa sem site" }],
  scorePositivePoints: 90, scoreNegativePoints: -8, scoreConfidence: "MEDIUM",
  scoreConfidenceReason: "Falta Instagram", scoreMissingInformation: ["Instagram"],
  recommendationAlternatives: ["INSTITUTIONAL_WEBSITE"],
  recommendationConfidence: "MEDIUM",
  recommendationReasons: ["Contato é o objetivo principal"],
  recommendationMissingInformation: ["portfólio"], status: "CONTACT_READY",
  favorite: false, lostReason: null, lastActivityAt: null, lastContactAt: null,
  createdAt: "2026-07-01T10:00:00.000Z", updatedAt: "2026-07-02T10:00:00.000Z",
  company: {
    id: "company-1", name: "Empresa", description: null, category: "Serviços",
    subCategory: null, phone: null, whatsapp: null, email: null, cnpj: null,
    websiteStatus: "UNKNOWN", enrichmentStatus: "PENDING", websiteUrl: null,
    instagramUrl: null, facebookUrl: null, linkedinUrl: null, googleMapsUrl: null,
    addressLine: null, district: null, city: "São Paulo", state: "SP", country: "Brasil",
    postalCode: null, latitude: null, longitude: null, rating: 4.8, reviewsCount: 120,
    priceLevel: null, businessStatus: "OPERATIONAL", enrichedAt: null,
    lastAnalyzedAt: null, createdAt: "2026-07-01T10:00:00.000Z"
  }
};

describe("CRM presentation mappers", () => {
  it("mostra fallback explícito para bairro ausente", () => {
    expect(formatOpportunityLocation(opportunity)).toContain("Bairro não informado");
  });

  it("não transforma taxa nula em zero", () => {
    expect(formatNullableRate(null)).toBe("Ainda não há dados suficientes.");
    expect(formatNullableRate(42.5)).toBe("42.5%");
  });

  it("usa breakdown, recomendação e dados ausentes calculados no backend", () => {
    expect(getPrimaryScoreReason(opportunity)).toBe("Empresa sem site");
    expect(getPrimaryRecommendationReason(opportunity)).toBe("Contato é o objetivo principal");
    expect(formatMissingData(opportunity.scoreMissingInformation)).toBe("Instagram");
  });
});

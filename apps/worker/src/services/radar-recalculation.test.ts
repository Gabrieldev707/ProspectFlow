import { describe, expect, it } from "vitest";
import { radarMetricsFromCompanies } from "./radar-recalculation.js";

describe("radarMetricsFromCompanies", () => {
  it("keeps discarded uncertainty separate after deep enrichment", () => {
    const metrics = radarMetricsFromCompanies([
      {
        phone: "5511999998888",
        whatsapp: null,
        email: null,
        instagramUrl: null,
        websiteStatus: "NOT_FOUND_AFTER_SEARCH",
        websiteAnalyses: []
      },
      {
        phone: null,
        whatsapp: "551188887777",
        email: null,
        instagramUrl: "https://instagram.com/example",
        websiteStatus: "FOUND",
        websiteAnalyses: [{ seoScore: 30, conversionScore: 20 }]
      },
      {
        phone: null,
        whatsapp: null,
        email: null,
        instagramUrl: null,
        websiteStatus: "UNKNOWN",
        websiteAnalyses: []
      }
    ]);

    expect(metrics.websitesNotFoundAfterSearch).toBe(1);
    expect(metrics.websitesUnknown).toBe(1);
    expect(metrics.websitesFound).toBe(1);
    expect(metrics.weakWebsites).toBe(1);
  });
});

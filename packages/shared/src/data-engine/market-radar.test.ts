import { describe, expect, it } from "vitest";
import { ConfidenceLevel } from "../enums.js";
import { calculateMarketRadar, type MarketRadarMetrics } from "./market-radar.js";

function metrics(overrides: Partial<MarketRadarMetrics> = {}): MarketRadarMetrics {
  return {
    companiesFound: 20,
    companiesWithContact: 10,
    companiesWithWhatsapp: 6,
    companiesWithPhone: 8,
    companiesWithInstagram: 4,
    websitesFound: 4,
    websitesNotFoundAfterSearch: 0,
    websitesUnknown: 16,
    websitesInaccessible: 0,
    websitesJsRenderRequired: 0,
    weakWebsites: 0,
    ...overrides
  };
}

describe("market radar scoring", () => {
  it("does not count UNKNOWN websites as confirmed digital gaps", () => {
    const result = calculateMarketRadar(metrics());

    expect(result.confirmedDigitalGap).toBe(0);
    expect(result.confidenceScore).toBeLessThan(50);
    expect(result.confidenceLevel).toBe(ConfidenceLevel.LOW);
  });

  it("rewards confirmed gaps without inflating confidence", () => {
    const result = calculateMarketRadar(
      metrics({
        websitesUnknown: 0,
        websitesNotFoundAfterSearch: 10,
        companiesWithPhone: 14
      })
    );

    expect(result.confirmedDigitalGap).toBe(0.5);
    expect(result.opportunityScore).toBeGreaterThan(60);
    expect(result.confidenceLevel).toBe(ConfidenceLevel.HIGH);
  });

  it("penalizes samples smaller than ten companies", () => {
    const result = calculateMarketRadar(
      metrics({ companiesFound: 5, websitesUnknown: 0, websitesFound: 5 })
    );
    expect(result.confidenceScore).toBe(60);
    expect(result.confidenceLevel).toBe(ConfidenceLevel.MEDIUM);
  });
});

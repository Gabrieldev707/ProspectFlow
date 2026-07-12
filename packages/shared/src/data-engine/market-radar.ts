import { ConfidenceLevel } from "../enums.js";

export interface MarketRadarMetrics {
  companiesFound: number;
  companiesWithContact: number;
  companiesWithWhatsapp: number;
  companiesWithPhone: number;
  companiesWithInstagram: number;
  websitesFound: number;
  websitesNotFoundAfterSearch: number;
  websitesUnknown: number;
  websitesInaccessible: number;
  websitesJsRenderRequired: number;
  weakWebsites: number;
}

export interface MarketRadarScore {
  contactCoverage: number;
  confirmedDigitalGap: number;
  marketDensity: number;
  opportunityScore: number;
  confidenceScore: number;
  confidenceLevel: ConfidenceLevel;
}

function clamp(value: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, value));
}

export function calculateMarketRadar(
  metrics: MarketRadarMetrics
): MarketRadarScore {
  const total = metrics.companiesFound;
  if (total <= 0) {
    return {
      contactCoverage: 0,
      confirmedDigitalGap: 0,
      marketDensity: 0,
      opportunityScore: 0,
      confidenceScore: 0,
      confidenceLevel: ConfidenceLevel.LOW
    };
  }

  const contactCoverage = clamp(
    (metrics.companiesWithWhatsapp + metrics.companiesWithPhone) / total,
    0,
    1
  );
  const confirmedDigitalGap = clamp(
    (metrics.websitesNotFoundAfterSearch + metrics.weakWebsites) / total,
    0,
    1
  );
  const densityBonus =
    total < 15 ? total / 15 : total <= 60 ? 1 : clamp(1 - (total - 60) / 200, 0, 1);
  const opportunityScore = Math.round(
    clamp(contactCoverage * 50 + confirmedDigitalGap * 35 + densityBonus * 15)
  );

  const unknownRatio = metrics.websitesUnknown / total;
  const samplePenalty = total < 10 ? 40 : 0;
  const uncertaintyPenalty = unknownRatio * 50;
  // Dominant uncertainty is treated conservatively so 75%+ UNKNOWN remains LOW.
  const dominantUncertaintyPenalty = unknownRatio >= 0.75 ? 15 : 0;
  const inaccessiblePenalty = (metrics.websitesInaccessible / total) * 30;
  const confidenceScore = Math.round(
    clamp(
      100 -
        samplePenalty -
        uncertaintyPenalty -
        dominantUncertaintyPenalty -
        inaccessiblePenalty
    )
  );
  const confidenceLevel =
    confidenceScore >= 75
      ? ConfidenceLevel.HIGH
      : confidenceScore >= 50
        ? ConfidenceLevel.MEDIUM
        : ConfidenceLevel.LOW;

  return {
    contactCoverage,
    confirmedDigitalGap,
    marketDensity: total,
    opportunityScore,
    confidenceScore,
    confidenceLevel
  };
}

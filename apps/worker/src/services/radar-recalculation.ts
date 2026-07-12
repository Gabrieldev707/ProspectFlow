import { type PrismaClient } from "@prospectflow/database";
import {
  calculateMarketRadar,
  type MarketRadarMetrics,
  type WebsiteStatus
} from "@prospectflow/shared";

interface RadarCompanySnapshot {
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  instagramUrl: string | null;
  websiteStatus: WebsiteStatus;
  websiteAnalyses: Array<{
    seoScore: number | null;
    conversionScore: number | null;
  }>;
}

export function radarMetricsFromCompanies(
  companies: RadarCompanySnapshot[]
): MarketRadarMetrics {
  return {
    companiesFound: companies.length,
    companiesWithContact: companies.filter((company) =>
      Boolean(company.phone || company.whatsapp || company.email)
    ).length,
    companiesWithWhatsapp: companies.filter((company) => Boolean(company.whatsapp)).length,
    companiesWithPhone: companies.filter((company) => Boolean(company.phone)).length,
    companiesWithInstagram: companies.filter((company) =>
      Boolean(company.instagramUrl)
    ).length,
    websitesFound: companies.filter((company) => company.websiteStatus === "FOUND").length,
    websitesNotFoundAfterSearch: companies.filter(
      (company) => company.websiteStatus === "NOT_FOUND_AFTER_SEARCH"
    ).length,
    websitesUnknown: companies.filter((company) => company.websiteStatus === "UNKNOWN").length,
    websitesInaccessible: companies.filter(
      (company) => company.websiteStatus === "INACCESSIBLE"
    ).length,
    websitesJsRenderRequired: companies.filter(
      (company) => company.websiteStatus === "JS_RENDER_REQUIRED"
    ).length,
    weakWebsites: companies.filter((company) => {
      if (company.websiteStatus !== "FOUND") return false;
      const analysis = company.websiteAnalyses[0];
      return (
        Boolean(analysis) &&
        ((analysis?.seoScore ?? 100) < 50 ||
          (analysis?.conversionScore ?? 100) < 40)
      );
    }).length
  };
}

export async function recalculateMarketOpportunity(
  prisma: PrismaClient,
  input: {
    organizationId: string;
    searchId: string;
    marketOpportunityId: string;
  }
): Promise<void> {
  const companies = await prisma.company.findMany({
    where: {
      organizationId: input.organizationId,
      searches: { some: { searchId: input.searchId } }
    },
    select: {
      phone: true,
      whatsapp: true,
      email: true,
      instagramUrl: true,
      websiteStatus: true,
      websiteAnalyses: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { seoScore: true, conversionScore: true }
      }
    }
  });
  const metrics = radarMetricsFromCompanies(companies);
  const score = calculateMarketRadar(metrics);

  await prisma.marketOpportunity.updateMany({
    where: {
      id: input.marketOpportunityId,
      organizationId: input.organizationId
    },
    data: {
      ...metrics,
      ...score,
      sampleSize: companies.length,
      calculatedAt: new Date()
    }
  });
}

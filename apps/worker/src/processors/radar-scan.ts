import { type Job } from "bullmq";
import { getPrisma } from "@prospectflow/database";
import {
  calculateMarketRadar,
  type MarketRadarMetrics,
  type MarketRadarScanJobData
} from "@prospectflow/shared";
import { logger } from "../lib/logger.js";
import { getPlacesProvider } from "../providers/places/factory.js";
import { SearchPlanner } from "../providers/places/search-planner.js";

/** Phase 1: small provider-only samples. No website scraping is triggered here. */
export async function processRadarScan(
  job: Job<MarketRadarScanJobData>
): Promise<void> {
  const prisma = getPrisma();
  const data = job.data;
  const organization = await prisma.organization.findUnique({
    where: { id: data.organizationId },
    select: { id: true }
  });
  if (!organization) {
    logger.warn({ organizationId: data.organizationId }, "radar: organization not found");
    return;
  }

  const provider = getPlacesProvider();
  let processed = 0;
  for (const category of data.categories) {
    const planner = new SearchPlanner(provider);
    const { companies } = await planner.execute({
      country: data.country,
      state: data.state,
      city: data.city,
      district: data.district,
      radiusKm: data.radiusKm,
      niche: category,
      keywords: [],
      maxResults: data.sampleSize
    });

    const metrics: MarketRadarMetrics = {
      companiesFound: companies.length,
      companiesWithContact: companies.filter((company) =>
        Boolean(company.phone || company.whatsapp || company.email)
      ).length,
      companiesWithWhatsapp: companies.filter((company) => Boolean(company.whatsapp)).length,
      companiesWithPhone: companies.filter((company) => Boolean(company.phone)).length,
      companiesWithInstagram: companies.filter((company) =>
        Boolean(company.instagramUrl)
      ).length,
      websitesFound: companies.filter((company) => Boolean(company.websiteUrl)).length,
      websitesNotFoundAfterSearch: 0,
      websitesUnknown: companies.filter((company) => !company.websiteUrl).length,
      websitesInaccessible: 0,
      websitesJsRenderRequired: 0,
      weakWebsites: 0
    };
    const score = calculateMarketRadar(metrics);

    await prisma.marketOpportunity.create({
      data: {
        organizationId: data.organizationId,
        city: data.city,
        category,
        ...metrics,
        ...score,
        sampleSize: companies.length
      }
    });
    processed += 1;
    await job.updateProgress(Math.round((processed / data.categories.length) * 100));
  }

  logger.info(
    { organizationId: data.organizationId, city: data.city, categories: processed },
    "radar: superficial scan completed"
  );
}

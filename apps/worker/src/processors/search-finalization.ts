import { type Job } from "bullmq";
import { getPrisma } from "@prospectflow/database";
import { type SearchFinalizationJobData } from "@prospectflow/shared";
import { logger } from "../lib/logger.js";
import { recalculateMarketOpportunity } from "../services/radar-recalculation.js";

/** Stage 5: mark the search as completed (spec section 17). */
export async function processSearchFinalization(
  job: Job<SearchFinalizationJobData>
): Promise<void> {
  const prisma = getPrisma();
  const { searchId, organizationId } = job.data;

  const search = await prisma.search.findFirst({
    where: { id: searchId, organizationId }
  });

  if (!search) {
    logger.warn({ searchId }, "finalization: search not found");
    return;
  }

  if (search.status === "CANCELLED") {
    logger.info({ searchId }, "finalization: search was cancelled");
    return;
  }

  // Account for Place Details calls made during enrichment (spec section 7).
  const detailsRequestCount = await prisma.company.count({
    where: {
      organizationId,
      enrichedAt: { not: null },
      searches: { some: { searchId } }
    }
  });

  const baseMetadata =
    typeof search.providerMetadata === "object" &&
    search.providerMetadata !== null &&
    !Array.isArray(search.providerMetadata)
      ? search.providerMetadata
      : {};
  const searchCost = search.providerCostEstimate
    ? Number(search.providerCostEstimate)
    : 0;
  const COST_PER_DETAILS_REQUEST_USD = 0.017;
  const detailsCost =
    search.dataSource === "GOOGLE_PLACES"
      ? detailsRequestCount * COST_PER_DETAILS_REQUEST_USD
      : 0;

  await prisma.search.update({
    where: { id: searchId },
    data: {
      status: "COMPLETED",
      finishedAt: new Date(),
      processedCompanies: search.totalCompanies,
      providerMetadata: { ...baseMetadata, detailsRequestCount },
      providerCostEstimate: searchCost + detailsCost
    }
  });

  const marketOpportunityId =
    typeof baseMetadata.marketOpportunityId === "string"
      ? baseMetadata.marketOpportunityId
      : null;
  if (marketOpportunityId) {
    await recalculateMarketOpportunity(prisma, {
      organizationId,
      searchId,
      marketOpportunityId
    });
  }

  logger.info(
    { searchId, totalCompanies: search.totalCompanies, detailsRequestCount },
    "finalization: search completed"
  );
}

import { type Job } from "bullmq";
import {
  CreditService,
  InsufficientCreditsDbError,
  getPrisma
} from "@prospectflow/database";
import {
  CREDIT_COSTS,
  type CompanyEnrichmentJobData
} from "@prospectflow/shared";
import { logger } from "../lib/logger.js";
import { getPlacesProvider } from "../providers/places/factory.js";
import { enqueueWebsiteAnalysis } from "../queues.js";

/**
 * Stage 2: enrich company details via the places provider (1 credit).
 * On insufficient credits the enrichment is skipped but the pipeline
 * continues so the search can still complete.
 */
export async function processCompanyEnrichment(
  job: Job<CompanyEnrichmentJobData>
): Promise<void> {
  const prisma = getPrisma();
  const { companyId, organizationId, searchId, runToken } = job.data;

  if (searchId) {
    const search = await prisma.search.findUnique({
      where: { id: searchId },
      select: { status: true }
    });
    if (search?.status === "CANCELLED") {
      logger.info({ searchId, companyId }, "enrichment: search cancelled, skipping");
      return;
    }
  }

  const company = await prisma.company.findFirst({
    where: { id: companyId, organizationId }
  });
  if (!company) {
    logger.warn({ companyId }, "enrichment: company not found, skipping");
    return;
  }

  try {
    await new CreditService(prisma).consume({
      organizationId,
      amount: CREDIT_COSTS.COMPANY_ENRICHMENT,
      description: `Enriquecimento: ${company.name}`,
      referenceType: "COMPANY",
      referenceId: company.id
    });

    const details = await getPlacesProvider().getCompanyDetails(company.externalId);

    if (details) {
      await prisma.company.update({
        where: { id: company.id },
        data: {
          description: details.description ?? company.description,
          category: details.category ?? company.category,
          phone: details.phone ?? company.phone,
          websiteUrl: details.websiteUrl ?? company.websiteUrl,
          enrichedAt: new Date()
        }
      });
    }
  } catch (error) {
    if (error instanceof InsufficientCreditsDbError) {
      logger.warn(
        { companyId, organizationId },
        "enrichment: insufficient credits, skipping enrichment"
      );
    } else {
      // Enrichment failures must not kill the pipeline; log and continue.
      logger.error({ err: error, companyId }, "enrichment failed, continuing pipeline");
    }
  }

  await enqueueWebsiteAnalysis({ companyId, organizationId, searchId, runToken });
}

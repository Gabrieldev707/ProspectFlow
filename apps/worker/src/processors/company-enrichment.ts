import { type Job } from "bullmq";
import {
  CreditService,
  EvidenceEngineService,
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
import { registerProviderEvidence } from "../services/provider-evidence.js";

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
    where: { id: companyId, organizationId },
    include: {
      externalMappings: { orderBy: { firstSeenAt: "asc" } }
    }
  });
  if (!company) {
    logger.warn({ companyId }, "enrichment: company not found, skipping");
    return;
  }

  let placesProvider: ReturnType<typeof getPlacesProvider>;
  try {
    placesProvider = getPlacesProvider();
  } catch (error) {
    logger.error(
      { err: error, companyId },
      "enrichment: places provider unavailable, continuing pipeline"
    );
    await prisma.company.updateMany({
      where: { id: companyId, organizationId },
      data: { enrichmentStatus: "PARTIAL" }
    });
    await enqueueWebsiteAnalysis({ companyId, organizationId, searchId, runToken });
    return;
  }
  const providerMapping = company.externalMappings.find(
    (mapping) => mapping.provider === placesProvider.name
  );
  const externalId =
    providerMapping?.externalId ??
    (company.externalProvider === placesProvider.name ? company.externalId : null);

  if (!externalId) {
    logger.warn(
      { companyId, provider: placesProvider.name },
      "enrichment: company has no external mapping for active provider"
    );
    await prisma.company.update({
      where: { id: companyId },
      data: { enrichmentStatus: "PARTIAL" }
    });
    await enqueueWebsiteAnalysis({ companyId, organizationId, searchId, runToken });
    return;
  }

  const credits = new CreditService(prisma);
  let charged = false;
  try {
    await credits.consume({
      organizationId,
      amount: CREDIT_COSTS.COMPANY_ENRICHMENT,
      description: `Enriquecimento: ${company.name}`,
      referenceType: "COMPANY",
      referenceId: company.id,
      idempotencyKey: runToken ? `enrich_${company.id}_${runToken}` : undefined
    });
    charged = true;

    const details = await placesProvider.getCompanyDetails(externalId);

    if (details) {
      await prisma.company.update({
        where: { id: company.id },
        data: {
          description: details.description ?? company.description,
          category: details.category ?? company.category,
          subCategory: details.subCategory ?? company.subCategory,
          facebookUrl: details.facebookUrl ?? company.facebookUrl,
          linkedinUrl: details.linkedinUrl ?? company.linkedinUrl,
          googleMapsUrl: details.googleMapsUrl ?? company.googleMapsUrl,
          district: details.district ?? company.district,
          city: details.city ?? company.city,
          state: details.state ?? company.state,
          country: details.country ?? company.country,
          postalCode: details.postalCode ?? company.postalCode,
          latitude: details.latitude ?? company.latitude,
          longitude: details.longitude ?? company.longitude,
          rating: details.rating ?? company.rating,
          reviewsCount: details.reviewsCount ?? company.reviewsCount,
          priceLevel: details.priceLevel ?? company.priceLevel,
          businessStatus: details.businessStatus ?? company.businessStatus,
          enrichedAt: new Date(),
          enrichmentStatus: "PARTIAL"
        }
      });
      await registerProviderEvidence(
        new EvidenceEngineService(prisma),
        { organizationId, companyId, searchId, runId: runToken },
        details
      );
    }
  } catch (error) {
    if (error instanceof InsufficientCreditsDbError) {
      logger.warn(
        { companyId, organizationId },
        "enrichment: insufficient credits, skipping enrichment"
      );
    } else {
      // Enrichment failures must not kill the pipeline; log and continue —
      // but a charge without a delivered result must be refunded.
      logger.error({ err: error, companyId }, "enrichment failed, continuing pipeline");
      if (charged) {
        await credits
          .add({
            organizationId,
            amount: CREDIT_COSTS.COMPANY_ENRICHMENT,
            description: `Estorno — enriquecimento falhou: ${company.name}`,
            type: "REFUND",
            referenceType: "COMPANY",
            referenceId: company.id
          })
          .catch(() => undefined);
      }
    }
  }

  await prisma.company.updateMany({
    where: { id: companyId, organizationId },
    data: { enrichmentStatus: "PARTIAL" }
  });

  await enqueueWebsiteAnalysis({ companyId, organizationId, searchId, runToken });
}

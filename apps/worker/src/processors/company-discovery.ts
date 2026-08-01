import { type Job } from "bullmq";
import { EvidenceEngineService, getPrisma } from "@prospectflow/database";
import {
  PLACES_NOT_CONFIGURED_MESSAGE,
  SEARCH_ERROR_CODES,
  type CompanyDiscoveryJobData,
  type ExternalCompany
} from "@prospectflow/shared";
import { logger } from "../lib/logger.js";
import {
  PlacesConfigurationError,
  getPlacesProvider
} from "../providers/places/factory.js";
import { SearchPlanner } from "../providers/places/search-planner.js";
import { GeoapifyRateLimitError } from "../providers/places/geoapify-places-provider.js";
import { enqueueEnrichmentBulk, enqueueFinalization } from "../queues.js";
import { registerProviderEvidence } from "../services/provider-evidence.js";

export function normalizeCompanyName(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[^a-z0-9]/g, "");
}

/**
 * Stage 1 of the pipeline: fetch companies from the places provider,
 * deduplicate, persist and fan out enrichment jobs (spec section 17).
 */
export async function processCompanyDiscovery(
  job: Job<CompanyDiscoveryJobData>
): Promise<void> {
  const prisma = getPrisma();
  const { searchId, organizationId } = job.data;

  const search = await prisma.search.findFirst({
    where: { id: searchId, organizationId }
  });

  if (!search) {
    logger.warn({ searchId }, "discovery: search not found, skipping");
    return;
  }

  if (search.status === "CANCELLED") {
    logger.info({ searchId }, "discovery: search cancelled, skipping");
    return;
  }

  // The discovery job id is stable across BullMQ retries of the same run
  // and fresh on every user-triggered (re-)run. Downstream job ids derive
  // from it, so a retried discovery re-adds identical ids (deduped by
  // BullMQ) instead of fanning out duplicate enrichment chains.
  const runToken = job.id ?? String(Date.now());

  await prisma.search.update({
    where: { id: searchId },
    data: { status: "RUNNING", startedAt: new Date(), errorCode: null }
  });

  // Missing/forbidden provider configuration is NOT retriable: fail the
  // search loudly with a stable error code (spec: no silent mock fallback).
  let provider;
  try {
    provider = getPlacesProvider();
  } catch (error) {
    if (error instanceof PlacesConfigurationError) {
      logger.error({ searchId, code: error.code }, "discovery: places not configured");
      await prisma.search.update({
        where: { id: searchId },
        data: {
          status: "FAILED",
          errorCode: error.code,
          errorMessage: PLACES_NOT_CONFIGURED_MESSAGE,
          finishedAt: new Date()
        }
      });
      return;
    }
    throw error;
  }

  try {
    const planner = new SearchPlanner(provider);
    const { companies: externals, metrics } = await planner.execute({
      country: search.country,
      state: search.state,
      city: search.city,
      district: search.district,
      latitude: search.latitude,
      longitude: search.longitude,
      radiusKm: search.radiusKm,
      niche: search.niche,
      keywords: search.keywords,
      maxResults: search.maxResults
    });

    // Dedupe within the batch by externalId and normalized name.
    const seenIds = new Set<string>();
    const seenNames = new Set<string>();
    const unique: ExternalCompany[] = [];
    for (const external of externals) {
      const normalized = normalizeCompanyName(external.name);
      if (seenIds.has(external.externalId) || seenNames.has(normalized)) continue;
      seenIds.add(external.externalId);
      seenNames.add(normalized);
      unique.push(external);
    }

    let position = 0;
    const companyIds: string[] = [];
    const evidenceEngine = new EvidenceEngineService(prisma);

    for (const external of unique) {
      position += 1;

      const mapping = await prisma.companyExternalMapping.upsert({
        where: {
          organizationId_provider_externalId: {
            organizationId,
            provider: external.provider,
            externalId: external.externalId
          }
        },
        create: {
          provider: external.provider,
          externalId: external.externalId,
          sourceUrl: external.googleMapsUrl,
          organization: { connect: { id: organizationId } },
          company: {
            create: {
              organization: { connect: { id: organizationId } },
              externalProvider: external.provider,
              externalId: external.externalId,
              name: external.name,
              normalizedName: normalizeCompanyName(external.name),
              category: external.category,
              subCategory: external.subCategory,
              phone: external.phone,
              whatsapp: external.whatsapp,
              email: external.email,
              instagramUrl: external.instagramUrl,
              websiteUrl: external.websiteUrl,
              facebookUrl: external.facebookUrl,
              linkedinUrl: external.linkedinUrl,
              googleMapsUrl: external.googleMapsUrl,
              // O provider monta o endereço e o adapter o carrega, mas a
              // persistência o descartava. Isso derrubava `hasFullAddress` para
              // 99,7% da base, e com ele o bônus de 25 pontos "negócio validado
              // sem site" — o teto do score caía de ~72 para ~47, TUDO virava
              // MEDIUM e o filtro "score alto" (>= 75) nunca encontrava nada.
              // O painel prometia priorizar e devolvia uma lista plana.
              addressLine: external.addressLine,
              district: external.district,
              city: external.city,
              state: external.state,
              country: external.country,
              postalCode: external.postalCode,
              latitude: external.latitude,
              longitude: external.longitude,
              rating: external.rating,
              reviewsCount: external.reviewsCount,
              priceLevel: external.priceLevel,
              businessStatus: external.businessStatus,
              websiteStatus: "UNKNOWN",
              enrichmentStatus: "PENDING"
            }
          }
        },
        update: {
          sourceUrl: external.googleMapsUrl ?? undefined,
          company: {
            update: {
              // Refresh volatile data on rediscovery.
              name: external.name,
              normalizedName: normalizeCompanyName(external.name),
              category: external.category ?? undefined,
              subCategory: external.subCategory ?? undefined,
              phone: external.phone ?? undefined,
              whatsapp: external.whatsapp ?? undefined,
              email: external.email ?? undefined,
              instagramUrl: external.instagramUrl ?? undefined,
              websiteUrl: external.websiteUrl ?? undefined,
              rating: external.rating,
              reviewsCount: external.reviewsCount,
              businessStatus: external.businessStatus,
              facebookUrl: external.facebookUrl ?? undefined,
              linkedinUrl: external.linkedinUrl ?? undefined,
              googleMapsUrl: external.googleMapsUrl ?? undefined,
              addressLine: external.addressLine ?? undefined,
              district: external.district ?? undefined,
              city: external.city ?? undefined,
              state: external.state ?? undefined,
              country: external.country ?? undefined,
              postalCode: external.postalCode ?? undefined,
              latitude: external.latitude ?? undefined,
              longitude: external.longitude ?? undefined,
              enrichmentStatus: "PENDING"
            }
          }
        },
        select: { companyId: true }
      });

      await registerProviderEvidence(
        evidenceEngine,
        {
          organizationId,
          companyId: mapping.companyId,
          searchId,
          runId: runToken
        },
        external
      );

      await prisma.searchCompany.upsert({
        where: { searchId_companyId: { searchId, companyId: mapping.companyId } },
        create: { searchId, companyId: mapping.companyId, position },
        update: { position }
      });

      companyIds.push(mapping.companyId);
      await job.updateProgress(Math.round((position / unique.length) * 100));
    }

    const dataSourceByProvider: Record<string, "GOOGLE_PLACES" | "GEOAPIFY" | "MOCK"> = {
      google: "GOOGLE_PLACES",
      geoapify: "GEOAPIFY"
    };
    const dataSource = dataSourceByProvider[provider.name] ?? "MOCK";
    await prisma.search.update({
      where: { id: searchId },
      data: {
        totalCompanies: companyIds.length,
        processedCompanies: 0,
        dataSource,
        providerName: provider.name,
        isDemoData: dataSource === "MOCK",
        collectedAt: new Date(),
        providerRequestId: runToken,
        providerMetadata: {
          query: metrics.query,
          searchRequestCount: metrics.searchRequestCount,
          detailsRequestCount: 0
        },
        providerCostEstimate: metrics.estimatedCost
      }
    });

    if (companyIds.length === 0) {
      await enqueueFinalization({ searchId, organizationId, runToken });
      return;
    }

    await enqueueEnrichmentBulk(
      companyIds.map((companyId) => ({
        searchId,
        companyId,
        organizationId,
        runToken
      }))
    );

    logger.info(
      { searchId, companies: companyIds.length },
      "discovery: companies persisted and enrichment enqueued"
    );
  } catch (error) {
    await prisma.search.update({
      where: { id: searchId },
      data: {
        status: "FAILED",
        errorCode: SEARCH_ERROR_CODES.PLACES_REQUEST_FAILED,
        errorMessage: error instanceof Error ? error.message.slice(0, 500) : "Erro desconhecido",
        finishedAt: new Date()
      }
    });
    if (error instanceof GeoapifyRateLimitError) {
      logger.warn(
        { searchId, provider: "geoapify" },
        "discovery: provider rate limited; automatic job retries disabled"
      );
      return;
    }
    throw error;
  }
}

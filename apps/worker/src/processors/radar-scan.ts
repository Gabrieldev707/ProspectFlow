import { type Job } from "bullmq";
import { EvidenceEngineService, getPrisma, setJobProgress } from "@prospectflow/database";
import {
  calculateMarketRadar,
  QUEUES,
  type ExternalCompany,
  type MarketRadarMetrics,
  type MarketRadarScanJobData
} from "@prospectflow/shared";
import { logger } from "../lib/logger.js";
import { getPlacesProvider } from "../providers/places/factory.js";
import { SearchPlanner } from "../providers/places/search-planner.js";
import { enqueueEnrichmentBulk } from "../queues.js";
import { registerProviderEvidence } from "../services/provider-evidence.js";

export interface RadarSample {
  category: string;
  marketOpportunityId: string;
  opportunityScore: number;
  companies: ExternalCompany[];
}

export function selectDeepEnrichmentCategories(
  samples: RadarSample[],
  count: number
): RadarSample[] {
  return [...samples]
    .sort((left, right) => right.opportunityScore - left.opportunityScore)
    .slice(0, Math.max(0, Math.min(count, 5)));
}

function normalizeName(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[^a-z0-9]/g, "");
}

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
  const samples: RadarSample[] = [];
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

    const marketOpportunity = await prisma.marketOpportunity.create({
      data: {
        organizationId: data.organizationId,
        runToken: data.runToken,
        city: data.city,
        category,
        ...metrics,
        ...score,
        sampleSize: companies.length
      }
    });
    samples.push({
      category,
      marketOpportunityId: marketOpportunity.id,
      opportunityScore: score.opportunityScore,
      companies
    });
    processed += 1;
    const progress = Math.round((processed / data.categories.length) * 100);
    await job.updateProgress(progress);
    if (job.id) {
      await setJobProgress(prisma, QUEUES.MARKET_RADAR_SCAN, job.id, progress);
    }
  }

  const selected = selectDeepEnrichmentCategories(
    samples,
    data.deepEnrichmentTopCategories ?? 0
  );
  for (const sample of selected) {
    const runToken = `${data.runToken}_${normalizeName(sample.category)}`;
    const dataSourceByProvider = {
      google: "GOOGLE_PLACES",
      geoapify: "GEOAPIFY",
      mock: "MOCK"
    } as const;
    const dataSource =
      dataSourceByProvider[provider.name as keyof typeof dataSourceByProvider] ?? "MOCK";
    const existingSearch = await prisma.search.findFirst({
      where: {
        organizationId: data.organizationId,
        providerName: provider.name,
        providerRequestId: runToken
      },
      orderBy: { createdAt: "asc" }
    });
    const searchData = {
        organizationId: data.organizationId,
        createdById: data.userId,
        name: `Radar: ${sample.category} em ${data.city}`,
        country: data.country,
        state: data.state,
        city: data.city,
        district: data.district,
        radiusKm: data.radiusKm,
        niche: sample.category,
        maxResults: data.sampleSize,
        status: sample.companies.length > 0 ? "RUNNING" as const : "COMPLETED" as const,
        totalCompanies: sample.companies.length,
        processedCompanies: 0,
        dataSource,
        providerName: provider.name,
        isDemoData: dataSource === "MOCK",
        collectedAt: new Date(),
        providerRequestId: runToken,
        providerMetadata: {
          marketOpportunityId: sample.marketOpportunityId,
          radarRunToken: data.runToken,
          deepEnrichment: true
        }
      };
    const search = existingSearch
      ? await prisma.search.update({
          where: { id: existingSearch.id },
          data: {
            status: existingSearch.status === "COMPLETED"
              ? "COMPLETED"
              : searchData.status,
            totalCompanies: searchData.totalCompanies,
            providerMetadata: searchData.providerMetadata,
            collectedAt: searchData.collectedAt,
            finishedAt: searchData.status === "COMPLETED" ? new Date() : null
          }
        })
      : await prisma.search.create({ data: searchData });
    const evidenceEngine = new EvidenceEngineService(prisma);
    const companyIds: string[] = [];

    for (const [index, external] of sample.companies.entries()) {
      const mapping = await prisma.companyExternalMapping.upsert({
        where: {
          organizationId_provider_externalId: {
            organizationId: data.organizationId,
            provider: external.provider,
            externalId: external.externalId
          }
        },
        create: {
          provider: external.provider,
          externalId: external.externalId,
          sourceUrl: external.googleMapsUrl,
          organization: { connect: { id: data.organizationId } },
          company: {
            create: {
              organization: { connect: { id: data.organizationId } },
              externalProvider: external.provider,
              externalId: external.externalId,
              name: external.name,
              normalizedName: normalizeName(external.name),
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
              name: external.name,
              normalizedName: normalizeName(external.name),
              category: external.category ?? undefined,
              subCategory: external.subCategory ?? undefined,
              phone: external.phone ?? undefined,
              whatsapp: external.whatsapp ?? undefined,
              email: external.email ?? undefined,
              instagramUrl: external.instagramUrl ?? undefined,
              websiteUrl: external.websiteUrl ?? undefined,
              enrichmentStatus: "PENDING"
            }
          }
        },
        select: { companyId: true }
      });
      await registerProviderEvidence(
        evidenceEngine,
        {
          organizationId: data.organizationId,
          companyId: mapping.companyId,
          searchId: search.id,
          runId: runToken
        },
        external
      );
      await prisma.searchCompany.upsert({
        where: {
          searchId_companyId: { searchId: search.id, companyId: mapping.companyId }
        },
        create: { searchId: search.id, companyId: mapping.companyId, position: index + 1 },
        update: { position: index + 1 }
      });
      companyIds.push(mapping.companyId);
    }

    if (companyIds.length > 0) {
      try {
        await enqueueEnrichmentBulk(
          companyIds.map((companyId) => ({
            searchId: search.id,
            companyId,
            organizationId: data.organizationId,
            runToken
          }))
        );
      } catch (error) {
        await prisma.search.update({
          where: { id: search.id },
          data: { status: "FAILED", finishedAt: new Date() }
        });
        throw error;
      }
    }
  }

  logger.info(
    {
      organizationId: data.organizationId,
      city: data.city,
      categories: processed,
      deepCategories: selected.map((sample) => sample.category)
    },
    "radar: superficial scan completed"
  );
}

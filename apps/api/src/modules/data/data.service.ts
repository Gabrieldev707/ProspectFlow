import { randomUUID } from "node:crypto";
import {
  CreditService,
  EvidenceEngineService,
  InsufficientCreditsDbError,
  getPrisma,
  upsertJobRecord
} from "@prospectflow/database";
import {
  CREDIT_COSTS,
  QUEUES,
  type DataDiscoverInput,
  type ListEvidenceQuery,
  type MarketOpportunityDTO,
  type RadarCleanupDTO,
  type RadarRunCompaniesDTO,
  type MarketRadarJobStatusDTO,
  type MarketRadarResultsQuery,
  type MarketRadarScanInput,
  type RejectEvidenceInput
} from "@prospectflow/shared";
import { InsufficientCreditsError, NotFoundError } from "../../lib/errors.js";
import { serializeCompany } from "../../lib/serializers.js";
import { paginate, skipTake } from "../../lib/pagination.js";
import { companyService } from "../company/company.service.js";
import { searchService } from "../search/search.service.js";
import { enqueueMarketRadarScan } from "../../queues/index.js";

function serializeEvidence(evidence: {
  id: string;
  companyId: string;
  searchId: string | null;
  field: string;
  value: string;
  normalizedValue: string;
  source: string;
  sourceUrl: string | null;
  extractionMethod: string;
  confidence: string;
  matchScore: number | null;
  status: string;
  occurrences: number;
  firstSeenAt: Date;
  lastSeenAt: Date;
  acceptedAt: Date | null;
  rejectedAt: Date | null;
  rejectionReason: string | null;
}) {
  return {
    ...evidence,
    firstSeenAt: evidence.firstSeenAt.toISOString(),
    lastSeenAt: evidence.lastSeenAt.toISOString(),
    acceptedAt: evidence.acceptedAt?.toISOString() ?? null,
    rejectedAt: evidence.rejectedAt?.toISOString() ?? null
  };
}

export class DataService {
  private get prisma() {
    return getPrisma();
  }

  async discover(
    organizationId: string,
    userId: string,
    input: DataDiscoverInput
  ) {
    const created = await searchService.create(organizationId, userId, {
      ...input,
      name: input.name ?? `${input.niche} em ${input.city}`
    });
    return searchService.run(organizationId, created.id);
  }

  async enrich(organizationId: string, companyId: string) {
    const organization = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { credits: true }
    });
    if (!organization) throw new NotFoundError("Organização");
    if (organization.credits < CREDIT_COSTS.COMPANY_ENRICHMENT) {
      throw new InsufficientCreditsError(
        CREDIT_COSTS.COMPANY_ENRICHMENT,
        organization.credits
      );
    }
    return companyService.requestEnrichment(organizationId, companyId);
  }

  async listEvidence(
    organizationId: string,
    companyId: string,
    query: ListEvidenceQuery
  ) {
    const company = await this.prisma.company.findFirst({
      where: { id: companyId, organizationId },
      select: { id: true }
    });
    if (!company) throw new NotFoundError("Empresa");

    const where = {
      organizationId,
      companyId,
      ...(query.field ? { field: query.field } : {}),
      ...(query.status ? { status: query.status } : {})
    };
    const [rows, total] = await Promise.all([
      this.prisma.companyEvidence.findMany({
        where,
        orderBy: [{ field: "asc" }, { lastSeenAt: "desc" }],
        ...skipTake(query.page, query.perPage)
      }),
      this.prisma.companyEvidence.count({ where })
    ]);

    return paginate(
      rows.map(serializeEvidence),
      total,
      query.page,
      query.perPage
    );
  }

  async rejectEvidence(
    organizationId: string,
    userId: string,
    evidenceId: string,
    input: RejectEvidenceInput
  ) {
    const evidence = await this.prisma.companyEvidence.findFirst({
      where: { id: evidenceId, organizationId },
      select: { id: true }
    });
    if (!evidence) throw new NotFoundError("Evidência");

    const result = await new EvidenceEngineService(this.prisma).rejectEvidence({
      organizationId,
      evidenceId,
      rejectedBy: userId,
      reason: input.reason
    });
    return { rejected: true, promotedFallbackId: result?.id ?? null };
  }

  async scanMarket(
    organizationId: string,
    userId: string,
    input: MarketRadarScanInput
  ) {
    const runToken = randomUUID();
    const credits = new CreditService(this.prisma);
    try {
      await credits.consume({
        organizationId,
        amount: CREDIT_COSTS.MARKET_RADAR_SCAN,
        description: `Radar de mercado: ${input.city}`,
        referenceType: "MARKET_RADAR",
        referenceId: runToken,
        idempotencyKey: `market_radar_${runToken}`
      });
    } catch (error) {
      if (error instanceof InsufficientCreditsDbError) {
        throw new InsufficientCreditsError(error.required, error.available);
      }
      throw error;
    }

    try {
      const jobData = {
        organizationId,
        userId,
        ...input,
        runToken
      };
      const jobId = await enqueueMarketRadarScan(jobData);
      await upsertJobRecord(this.prisma, {
        queue: QUEUES.MARKET_RADAR_SCAN,
        jobId,
        type: "market-radar-scan",
        organizationId,
        payload: jobData
      });
      return { enqueued: true, jobId, runToken };
    } catch (error) {
      await credits
        .add({
          organizationId,
          amount: CREDIT_COSTS.MARKET_RADAR_SCAN,
          description: `Estorno — radar não enfileirado: ${input.city}`,
          type: "REFUND",
          referenceType: "MARKET_RADAR",
          referenceId: runToken
        })
        .catch(() => undefined);
      throw error;
    }
  }

  async getMarketScanStatus(
    organizationId: string,
    jobId: string
  ): Promise<MarketRadarJobStatusDTO> {
    const job = await this.prisma.jobRecord.findFirst({
      where: {
        organizationId,
        queue: QUEUES.MARKET_RADAR_SCAN,
        jobId,
        type: "market-radar-scan"
      },
      select: {
        jobId: true,
        status: true,
        progress: true,
        errorMessage: true,
        startedAt: true,
        finishedAt: true
      }
    });
    if (!job) throw new NotFoundError("Execução do radar");
    return {
      ...job,
      startedAt: job.startedAt?.toISOString() ?? null,
      finishedAt: job.finishedAt?.toISOString() ?? null
    };
  }

  async listMarketRunCompanies(
    organizationId: string,
    runToken: string
  ): Promise<RadarRunCompaniesDTO> {
    const searches = await this.prisma.search.findMany({
      where: {
        organizationId,
        providerMetadata: { path: ["radarRunToken"], equals: runToken }
      },
      orderBy: { createdAt: "asc" },
      include: {
        companies: {
          orderBy: { position: "asc" },
          include: { company: true }
        }
      }
    });
    const byCompanyId = new Map<string, RadarRunCompaniesDTO["items"][number]>();
    for (const search of searches) {
      for (const link of search.companies) {
        if (!byCompanyId.has(link.companyId)) {
          byCompanyId.set(link.companyId, {
            company: serializeCompany(link.company),
            radarCategory: search.niche
          });
        }
      }
    }
    const status = searches.length === 0
      ? "PENDING"
      : searches.some((search) => search.status === "FAILED")
        ? "FAILED"
        : searches.every((search) => search.status === "COMPLETED")
          ? "COMPLETED"
          : "RUNNING";
    return {
      runToken,
      status,
      searches: searches.map((search) => ({
        id: search.id,
        category: search.niche,
        status: search.status,
        totalCompanies: search.totalCompanies,
        processedCompanies: search.processedCompanies
      })),
      items: [...byCompanyId.values()]
    };
  }

  async clearMarketRadarHistory(organizationId: string): Promise<RadarCleanupDTO> {
    return this.prisma.$transaction(async (transaction) => {
      const searches = await transaction.search.findMany({
        where: {
          organizationId,
          OR: [
            { name: { startsWith: "Radar:" } },
            { isDemoData: true },
            { providerMetadata: { path: ["deepEnrichment"], equals: true } }
          ]
        },
        select: { id: true, isDemoData: true, status: true }
      });
      const searchIds = searches.map((search) => search.id);
      const links = searchIds.length > 0
        ? await transaction.searchCompany.findMany({
            where: { searchId: { in: searchIds } },
            select: { companyId: true }
          })
        : [];
      const companyIds = [...new Set(links.map((link) => link.companyId))];

      await transaction.jobRecord.deleteMany({
        where: {
          organizationId,
          OR: [
            { type: "market-radar-scan" },
            ...searchIds.map((searchId) => ({
              payloadJson: { path: ["searchId"], equals: searchId }
            }))
          ]
        }
      });
      const deletedSearches = searchIds.length > 0
        ? await transaction.search.deleteMany({ where: { id: { in: searchIds }, organizationId } })
        : { count: 0 };
      const deletedMarketOpportunities = await transaction.marketOpportunity.deleteMany({
        where: { organizationId }
      });
      const deletedLinkedCompanies = companyIds.length > 0
        ? await transaction.company.deleteMany({
            where: { organizationId, id: { in: companyIds }, searches: { none: {} } }
          })
        : { count: 0 };
      const deletedOrphanMockCompanies = await transaction.company.deleteMany({
        where: { organizationId, externalProvider: "mock", searches: { none: {} } }
      });
      return {
        deletedSearches: deletedSearches.count,
        deletedDemoSearches: searches.filter((search) => search.isDemoData).length,
        deletedMarketOpportunities: deletedMarketOpportunities.count,
        deletedCompanies: deletedLinkedCompanies.count + deletedOrphanMockCompanies.count,
        preservedSharedCompanies: companyIds.length - deletedLinkedCompanies.count
      };
    });
  }

  async listMarketOpportunities(
    organizationId: string,
    query: MarketRadarResultsQuery
  ): Promise<MarketOpportunityDTO[]> {
    const rows = await this.prisma.marketOpportunity.findMany({
      where: {
        organizationId,
        city: { equals: query.city, mode: "insensitive" },
        ...(query.categories?.length ? { category: { in: query.categories } } : {}),
        ...(query.calculatedFrom ? { calculatedAt: { gte: query.calculatedFrom } } : {})
      },
      orderBy: { calculatedAt: "desc" },
      take: Math.min(query.limit * 10, 1000)
    });

    const latestByCategory = new Map<string, (typeof rows)[number]>();
    for (const row of rows) {
      const key = row.category.trim().toLocaleLowerCase("pt-BR");
      if (!latestByCategory.has(key)) latestByCategory.set(key, row);
    }

    return [...latestByCategory.values()]
      .sort((left, right) => right.opportunityScore - left.opportunityScore)
      .slice(0, query.limit)
      .map(({ organizationId: _organizationId, calculatedAt, ...row }) => ({
        ...row,
        calculatedAt: calculatedAt.toISOString()
      }));
  }
}

export const dataService = new DataService();

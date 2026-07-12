import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { type Job } from "bullmq";
import { disconnectPrisma, getPrisma } from "@prospectflow/database";
import { resetEnvCache } from "@prospectflow/config";
import {
  type CompanyDiscoveryJobData,
  type CompanyEnrichmentJobData,
  type OpportunityScoringJobData,
  type SearchFinalizationJobData,
  type WebsiteAnalysisJobData
} from "@prospectflow/shared";

const queueMocks = vi.hoisted(() => ({
  enqueueEnrichmentBulk: vi.fn().mockResolvedValue(undefined),
  enqueueFinalization: vi.fn().mockResolvedValue(undefined),
  enqueueWebsiteAnalysis: vi.fn().mockResolvedValue("website-job"),
  enqueueScoring: vi.fn().mockResolvedValue("scoring-job")
}));

vi.mock("../queues.js", () => queueMocks);

import { resetPlacesProvider } from "../providers/places/factory.js";
import { processCompanyDiscovery } from "./company-discovery.js";
import { processCompanyEnrichment } from "./company-enrichment.js";
import { processOpportunityScoring } from "./opportunity-scoring.js";
import { processSearchFinalization } from "./search-finalization.js";
import { processWebsiteAnalysis } from "./website-analysis.js";

const suffix = `${Date.now()}-${Math.floor(Math.random() * 10_000)}`;
let userId = "";
let organizationId = "";
let searchId = "";

function job<T>(data: T, id: string): Job<T> {
  return {
    id,
    data,
    updateProgress: vi.fn().mockResolvedValue(undefined)
  } as unknown as Job<T>;
}

beforeAll(async () => {
  process.env.NODE_ENV = "test";
  process.env.PLACES_PROVIDER = "mock";
  process.env.ALLOW_MOCK_PROVIDERS = "true";
  process.env.SERPER_API_KEY = "";
  resetEnvCache();
  resetPlacesProvider();

  const prisma = getPrisma();
  const user = await prisma.user.create({
    data: {
      name: "Pipeline Test",
      email: `pipeline-${suffix}@example.dev`,
      passwordHash: "test"
    }
  });
  userId = user.id;
  const organization = await prisma.organization.create({
    data: {
      name: "Pipeline Test",
      slug: `pipeline-${suffix}`,
      ownerId: user.id,
      credits: 100
    }
  });
  organizationId = organization.id;
  const search = await prisma.search.create({
    data: {
      organizationId,
      createdById: userId,
      name: "Pipeline Test",
      country: "Brasil",
      state: "SP",
      city: "São Paulo",
      niche: "Clínicas",
      maxResults: 1,
      status: "QUEUED"
    }
  });
  searchId = search.id;
});

beforeEach(() => {
  vi.clearAllMocks();
});

afterAll(async () => {
  const prisma = getPrisma();
  if (organizationId) {
    await prisma.organization.deleteMany({ where: { id: organizationId } });
  }
  if (userId) await prisma.user.deleteMany({ where: { id: userId } });
  await disconnectPrisma();
  resetPlacesProvider();
  resetEnvCache();
});

describe("Data Engine worker pipeline", () => {
  it("is idempotent from discovery through finalization", async () => {
    const discoveryData: CompanyDiscoveryJobData = { searchId, organizationId };
    await processCompanyDiscovery(job(discoveryData, `discovery-${suffix}`));
    await processCompanyDiscovery(job(discoveryData, `discovery-${suffix}`));

    const prisma = getPrisma();
    const links = await prisma.searchCompany.findMany({
      where: { searchId },
      include: { company: { include: { externalMappings: true } } }
    });
    expect(links).toHaveLength(1);
    const company = links[0]!.company;
    expect(company.externalMappings).toHaveLength(1);
    expect(company.enrichmentStatus).toBe("PENDING");

    const runToken = `run-${suffix}`;
    const enrichmentData: CompanyEnrichmentJobData = {
      searchId,
      organizationId,
      companyId: company.id,
      runToken
    };
    await processCompanyEnrichment(job(enrichmentData, `enrich-${suffix}`));

    const websiteData: WebsiteAnalysisJobData = {
      searchId,
      organizationId,
      companyId: company.id,
      runToken
    };
    await processWebsiteAnalysis(job(websiteData, `website-${suffix}`));

    const afterWebsite = await prisma.company.findUniqueOrThrow({
      where: { id: company.id }
    });
    expect(afterWebsite.websiteStatus).toBe("UNKNOWN");
    expect(afterWebsite.enrichmentStatus).toBe("PARTIAL");
    expect(
      await prisma.websiteAnalysis.findFirstOrThrow({
        where: { companyId: company.id },
        orderBy: { createdAt: "desc" }
      })
    ).toMatchObject({ status: "PENDING", url: null });

    const scoringData: OpportunityScoringJobData = {
      searchId,
      organizationId,
      companyId: company.id,
      runToken
    };
    await processOpportunityScoring(job(scoringData, `score-${suffix}`));
    await processSearchFinalization(
      job<SearchFinalizationJobData>(
        { searchId, organizationId, runToken },
        `finalize-${suffix}`
      )
    );

    const completed = await prisma.search.findUniqueOrThrow({
      where: { id: searchId }
    });
    expect(completed.status).toBe("COMPLETED");
    expect(completed.processedCompanies).toBe(1);
    expect(await prisma.opportunity.count({ where: { companyId: company.id } })).toBe(1);
  });
});

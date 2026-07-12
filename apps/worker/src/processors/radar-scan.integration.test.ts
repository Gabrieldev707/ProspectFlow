import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { type Job } from "bullmq";
import { resetEnvCache } from "@prospectflow/config";
import { disconnectPrisma, getPrisma } from "@prospectflow/database";
import {
  type MarketRadarScanJobData,
  type SearchFinalizationJobData
} from "@prospectflow/shared";
import { resetPlacesProvider } from "../providers/places/factory.js";

const queueMocks = vi.hoisted(() => ({
  enqueueEnrichmentBulk: vi.fn().mockResolvedValue(undefined)
}));
vi.mock("../queues.js", () => queueMocks);

import {
  processRadarScan,
  selectDeepEnrichmentCategories
} from "./radar-scan.js";
import { processSearchFinalization } from "./search-finalization.js";

const suffix = `${Date.now()}-${Math.floor(Math.random() * 10_000)}`;
let userId = "";
let organizationId = "";

beforeAll(async () => {
  process.env.NODE_ENV = "test";
  process.env.PLACES_PROVIDER = "mock";
  process.env.ALLOW_MOCK_PROVIDERS = "true";
  resetEnvCache();
  resetPlacesProvider();
  const prisma = getPrisma();
  const user = await prisma.user.create({
    data: {
      name: "Radar Test",
      email: `radar-${suffix}@example.dev`,
      passwordHash: "test"
    }
  });
  userId = user.id;
  const organization = await prisma.organization.create({
    data: {
      name: "Radar Test",
      slug: `radar-${suffix}`,
      ownerId: user.id
    }
  });
  organizationId = organization.id;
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

describe("processRadarScan", () => {
  it("selects only the highest scoring categories for phase 2", () => {
    const selected = selectDeepEnrichmentCategories(
      [
        { category: "Baixa", marketOpportunityId: "1", opportunityScore: 10, companies: [] },
        { category: "Alta", marketOpportunityId: "2", opportunityScore: 90, companies: [] },
        { category: "Média", marketOpportunityId: "3", opportunityScore: 50, companies: [] }
      ],
      2
    );
    expect(selected.map((sample) => sample.category)).toEqual(["Alta", "Média"]);
  });

  it("persists superficial category samples without creating false gaps", async () => {
    const data: MarketRadarScanJobData = {
      organizationId,
      userId,
      country: "Brasil",
      state: "SP",
      city: "São Paulo",
      radiusKm: 10,
      categories: ["Clínicas", "Academias"],
      sampleSize: 10,
      runToken: `radar-${suffix}`
    };
    const updateProgress = vi.fn().mockResolvedValue(undefined);

    await processRadarScan({
      data,
      updateProgress
    } as unknown as Job<MarketRadarScanJobData>);

    const rows = await getPrisma().marketOpportunity.findMany({
      where: { organizationId },
      orderBy: { category: "asc" }
    });
    expect(rows).toHaveLength(2);
    expect(rows.every((row) => row.runToken === data.runToken)).toBe(true);
    expect(rows.every((row) => row.websitesNotFoundAfterSearch === 0)).toBe(true);
    expect(
      rows.every(
        (row) => row.websitesUnknown + row.websitesFound === row.companiesFound
      )
    ).toBe(true);
    expect(updateProgress).toHaveBeenLastCalledWith(100);
    expect(queueMocks.enqueueEnrichmentBulk).not.toHaveBeenCalled();
  });

  it("enqueues deep enrichment for winners and none for discarded categories", async () => {
    const runToken = `deep-${suffix}`;
    const data: MarketRadarScanJobData = {
      organizationId,
      userId,
      country: "Brasil",
      state: "SP",
      city: "Campinas",
      radiusKm: 10,
      categories: ["Clínicas", "Academias", "Restaurantes"],
      sampleSize: 10,
      runToken,
      deepEnrichmentTopCategories: 1
    };

    await processRadarScan({
      data,
      updateProgress: vi.fn().mockResolvedValue(undefined)
    } as unknown as Job<MarketRadarScanJobData>);
    await processRadarScan({
      data,
      updateProgress: vi.fn().mockResolvedValue(undefined)
    } as unknown as Job<MarketRadarScanJobData>);

    const deepSearches = await getPrisma().search.findMany({
      where: {
        organizationId,
        providerRequestId: { startsWith: runToken }
      }
    });
    expect(deepSearches).toHaveLength(1);
    expect(queueMocks.enqueueEnrichmentBulk).toHaveBeenCalledTimes(2);
    expect(queueMocks.enqueueEnrichmentBulk.mock.calls[0]?.[0]).toHaveLength(10);
    expect(queueMocks.enqueueEnrichmentBulk.mock.calls[0]?.[0]).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ runToken: expect.not.stringContaining(":") })
      ])
    );

    const deepSearch = deepSearches[0]!;
    const metadata = deepSearch.providerMetadata as Record<string, unknown>;
    const marketOpportunityId = String(metadata.marketOpportunityId);
    await getPrisma().company.updateMany({
      where: { searches: { some: { searchId: deepSearch.id } } },
      data: {
        websiteStatus: "NOT_FOUND_AFTER_SEARCH",
        enrichmentStatus: "COMPLETE"
      }
    });
    await processSearchFinalization({
      data: {
        searchId: deepSearch.id,
        organizationId,
        runToken: deepSearch.providerRequestId ?? undefined
      }
    } as unknown as Job<SearchFinalizationJobData>);

    const recalculated = await getPrisma().marketOpportunity.findUniqueOrThrow({
      where: { id: marketOpportunityId }
    });
    expect(recalculated.websitesUnknown).toBe(0);
    expect(recalculated.websitesNotFoundAfterSearch).toBe(10);
    expect(recalculated.confidenceLevel).toBe("HIGH");
  });
});

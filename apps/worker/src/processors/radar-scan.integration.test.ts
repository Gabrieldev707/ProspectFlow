import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { type Job } from "bullmq";
import { resetEnvCache } from "@prospectflow/config";
import { disconnectPrisma, getPrisma } from "@prospectflow/database";
import { type MarketRadarScanJobData } from "@prospectflow/shared";
import { resetPlacesProvider } from "../providers/places/factory.js";
import { processRadarScan } from "./radar-scan.js";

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
    expect(rows.every((row) => row.websitesNotFoundAfterSearch === 0)).toBe(true);
    expect(
      rows.every(
        (row) => row.websitesUnknown + row.websitesFound === row.companiesFound
      )
    ).toBe(true);
    expect(updateProgress).toHaveBeenLastCalledWith(100);
  });
});

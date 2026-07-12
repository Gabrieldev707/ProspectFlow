import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type FastifyInstance } from "fastify";
import { loadEnv } from "@prospectflow/config";
import {
  EvidenceEngineService,
  disconnectPrisma,
  getPrisma
} from "@prospectflow/database";
import {
  ConfidenceLevel,
  EvidenceField,
  EvidenceSource,
  ExtractionMethod
} from "@prospectflow/shared";
import { buildApp } from "../../app.js";
import { dataService } from "./data.service.js";

const suffix = `${Date.now()}-${Math.floor(Math.random() * 10_000)}`;
const email = `data-api-${suffix}@example.dev`;
const password = "senha-data-api-123";
let app: FastifyInstance;
let accessToken = "";
let userId = "";
let organizationId = "";
let companyId = "";
let evidenceId = "";

beforeAll(async () => {
  process.env.NODE_ENV = "test";
  app = await buildApp(loadEnv({ NODE_ENV: "test" }));
  const registration = await app.inject({
    method: "POST",
    url: "/api/v1/auth/register",
    payload: {
      name: "Data API Test",
      email,
      password,
      organizationName: "Data API Test"
    }
  });
  const body = registration.json();
  accessToken = body.accessToken;
  userId = body.user.id;
  organizationId = body.organization.id;

  const prisma = getPrisma();
  const company = await prisma.company.create({
    data: {
      organizationId,
      name: "Empresa Data API",
      normalizedName: "empresa data api"
    }
  });
  companyId = company.id;
  const evidence = await new EvidenceEngineService(prisma).registerEvidence({
    organizationId,
    companyId,
    candidate: {
      field: EvidenceField.PHONE,
      value: "(11) 99999-8888",
      normalizedValue: "",
      source: EvidenceSource.MANUAL,
      extractionMethod: ExtractionMethod.MANUAL_INPUT,
      confidence: ConfidenceLevel.HIGH
    }
  });
  evidenceId = evidence.id;
});

afterAll(async () => {
  const prisma = getPrisma();
  if (organizationId) {
    await prisma.organization.deleteMany({ where: { id: organizationId } });
  }
  if (userId) await prisma.user.deleteMany({ where: { id: userId } });
  await app.close();
  await disconnectPrisma();
});

describe("ProspectFlow Data API", () => {
  it("requires authentication", async () => {
    const response = await app.inject({
      method: "GET",
      url: `/api/v1/data/evidence/${companyId}`
    });
    expect(response.statusCode).toBe(401);
  });

  it("lists only evidence from the authenticated organization", async () => {
    const response = await app.inject({
      method: "GET",
      url: `/api/v1/data/evidence/${companyId}`,
      headers: { authorization: `Bearer ${accessToken}` }
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: evidenceId,
          field: EvidenceField.PHONE,
          source: EvidenceSource.MANUAL
        })
      ])
    );
  });

  it("rejects invalid discovery payloads with 400", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/data/discover",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: {
        country: "Brasil",
        state: "SP",
        city: "São Paulo",
        radiusKm: -5,
        niche: "Clínicas",
        keywords: [],
        maxResults: 20
      }
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error).toBe("VALIDATION_ERROR");
  });

  it("checks credits before enqueueing enrichment", async () => {
    const prisma = getPrisma();
    const original = await prisma.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: { credits: true }
    });
    await prisma.organization.update({
      where: { id: organizationId },
      data: { credits: 0 }
    });

    const response = await app.inject({
      method: "POST",
      url: "/api/v1/data/enrich",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: { companyId }
    });

    expect(response.statusCode).toBe(402);
    await prisma.organization.update({
      where: { id: organizationId },
      data: { credits: original.credits }
    });
  });

  it("rejects evidence and rolls back the consolidated field", async () => {
    const response = await app.inject({
      method: "POST",
      url: `/api/v1/data/evidence/${evidenceId}/reject`,
      headers: { authorization: `Bearer ${accessToken}` },
      payload: { reason: "Contato confirmado como inválido" }
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ rejected: true, promotedFallbackId: null });
    expect(
      (await getPrisma().company.findUniqueOrThrow({ where: { id: companyId } })).phone
    ).toBeNull();
  });

  it("validates radar sample boundaries", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/data/market-radar/scan",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: {
        country: "Brasil",
        state: "SP",
        city: "São Paulo",
        categories: ["Clínicas"],
        sampleSize: 5
      }
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error).toBe("VALIDATION_ERROR");
  });

  it("lists the latest radar result for each requested category", async () => {
    const prisma = getPrisma();
    const radarCity = `Radar City ${suffix}`;
    const category = `Odontologia ${suffix}`;
    const baseData = {
      organizationId,
      city: radarCity,
      category,
      companiesFound: 15,
      companiesWithContact: 10,
      companiesWithWhatsapp: 8,
      companiesWithPhone: 10,
      companiesWithInstagram: 6,
      websitesFound: 4,
      websitesNotFoundAfterSearch: 7,
      websitesUnknown: 4,
      websitesInaccessible: 0,
      websitesJsRenderRequired: 0,
      weakWebsites: 2,
      contactCoverage: 0.8,
      confirmedDigitalGap: 0.6,
      marketDensity: 15,
      confidenceScore: 82,
      confidenceLevel: ConfidenceLevel.HIGH,
      sampleSize: 15
    };
    await prisma.marketOpportunity.createMany({
      data: [
        { ...baseData, opportunityScore: 61, calculatedAt: new Date(Date.now() - 5_000) },
        { ...baseData, opportunityScore: 84, calculatedAt: new Date() }
      ]
    });
    const directResults = await dataService.listMarketOpportunities(organizationId, {
      city: radarCity,
      categories: [category],
      limit: 20
    });
    expect(directResults).toEqual([
      expect.objectContaining({ category, opportunityScore: 84 })
    ]);

    const response = await app.inject({
      method: "GET",
      url: `/api/v1/data/market-radar/results?city=${encodeURIComponent(radarCity)}&categories=${encodeURIComponent(category)}`,
      headers: { authorization: `Bearer ${accessToken}` }
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([
      expect.objectContaining({ category, opportunityScore: 84 })
    ]);
  });

  it("reports radar progress and isolates jobs by organization", async () => {
    const jobId = `radar-status-${suffix}`;
    await getPrisma().jobRecord.create({
      data: {
        organizationId,
        queue: "market-radar-scan",
        jobId,
        type: "market-radar-scan",
        status: "RUNNING",
        progress: 67,
        startedAt: new Date()
      }
    });

    const response = await app.inject({
      method: "GET",
      url: `/api/v1/data/market-radar/jobs/${jobId}`,
      headers: { authorization: `Bearer ${accessToken}` }
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ jobId, status: "RUNNING", progress: 67 });

    const missing = await app.inject({
      method: "GET",
      url: "/api/v1/data/market-radar/jobs/job-de-outra-organizacao",
      headers: { authorization: `Bearer ${accessToken}` }
    });
    expect(missing.statusCode).toBe(404);
  });

  it("enforces the route rate limit with 429", async () => {
    const responses = [];
    for (let index = 0; index < 25; index += 1) {
      responses.push(
        await app.inject({
          method: "GET",
          url: `/api/v1/data/evidence/${companyId}`,
          headers: { authorization: `Bearer ${accessToken}` }
        })
      );
    }
    expect(responses.some((response) => response.statusCode === 429)).toBe(true);
  });
});

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type FastifyInstance } from "fastify";
import { loadEnv } from "@prospectflow/config";
import { disconnectPrisma, getPrisma } from "@prospectflow/database";
import { MIN_SAMPLE } from "@prospectflow/shared";
import { buildApp } from "../../app.js";

const suffix = `${Date.now()}-${Math.floor(Math.random() * 10_000)}`;
const email = `insights-${suffix}@example.dev`;
const password = "senha-insights-123";
let app: FastifyInstance;
let accessToken = "";
let userId = "";
let organizationId = "";

/** Cria uma oportunidade já posicionada numa etapa do funil. */
async function seedOpportunity(index: number, stage: "contacted" | "won" | "lost") {
  const prisma = getPrisma();
  const now = new Date();
  const company = await prisma.company.create({
    data: {
      organizationId,
      name: `Empresa ${index}`,
      normalizedName: `empresa ${index}`,
      category: "Odontologia",
      websiteUrl: null
    }
  });

  await prisma.opportunity.create({
    data: {
      organizationId,
      companyId: company.id,
      score: 75,
      recommendedService: "LANDING_PAGE",
      status: stage === "won" ? "WON" : stage === "lost" ? "LOST" : "CONTACTED",
      contactedAt: now,
      repliedAt: stage === "contacted" ? null : now,
      proposalAt: stage === "contacted" ? null : now,
      wonAt: stage === "won" ? now : null,
      lostAt: stage === "lost" ? now : null,
      lostReason: stage === "lost" ? "Preço acima do orçamento" : null
    }
  });
}

beforeAll(async () => {
  process.env.NODE_ENV = "test";
  app = await buildApp(loadEnv({ NODE_ENV: "test" }));
  const registration = await app.inject({
    method: "POST",
    url: "/api/v1/auth/register",
    payload: { name: "Insights Test", email, password, organizationName: "Insights Test" }
  });
  const body = registration.json();
  accessToken = body.accessToken;
  userId = body.user.id;
  organizationId = body.organization.id;
});

afterAll(async () => {
  const prisma = getPrisma();
  if (organizationId) await prisma.organization.deleteMany({ where: { id: organizationId } });
  if (userId) await prisma.user.deleteMany({ where: { id: userId } });
  await app.close();
  await disconnectPrisma();
});

async function fetchLearning() {
  const response = await app.inject({
    method: "GET",
    url: "/api/v1/insights/learning",
    headers: { authorization: `Bearer ${accessToken}` }
  });
  expect(response.statusCode).toBe(200);
  return response.json();
}

describe("Loop de aprendizado", () => {
  it("base vazia não quebra e não inventa taxa", async () => {
    const body = await fetchLearning();
    expect(body.overall.total).toBe(0);
    expect(body.overall.sufficientSample).toBe(false);
    expect(body.overall.closeRate).toBeNull();
  });

  it("com amostra pequena, mostra os números crus mas NÃO a taxa", async () => {
    for (let index = 0; index < 3; index += 1) {
      await seedOpportunity(index, "won");
    }

    const body = await fetchLearning();
    // 3 ganhas em 3 tentativas não é "100% de conversão" — é acaso.
    expect(body.overall.won).toBe(3);
    expect(body.overall.sufficientSample).toBe(false);
    expect(body.overall.closeRate).toBeNull();
    expect(body.overall.samplesUntilSignal).toBe(MIN_SAMPLE - 3);
  });

  it("atingida a amostra mínima, as taxas passam a existir", async () => {
    // 3 ganhas já existem; completa até MIN_SAMPLE com perdidas.
    for (let index = 3; index < MIN_SAMPLE; index += 1) {
      await seedOpportunity(index, "lost");
    }

    const body = await fetchLearning();
    expect(body.overall.total).toBe(MIN_SAMPLE);
    expect(body.overall.sufficientSample).toBe(true);
    expect(body.overall.closeRate).toBeGreaterThan(0);

    // O motivo de perda mais frequente aparece ranqueado.
    expect(body.topLostReasons[0].reason).toBe("Preço acima do orçamento");

    // O segmento passa a ter sinal.
    const segmento = body.breakdowns.find((item: { dimension: string }) => item.dimension === "segment");
    expect(segmento.anySignal).toBe(true);
    expect(segmento.buckets[0].label).toBe("Odontologia");
  });

  it("exige autenticação", async () => {
    const response = await app.inject({ method: "GET", url: "/api/v1/insights/learning" });
    expect(response.statusCode).toBe(401);
  });
});

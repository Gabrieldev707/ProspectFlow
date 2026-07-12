import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type FastifyInstance } from "fastify";
import { loadEnv } from "@prospectflow/config";
import { disconnectPrisma, getPrisma } from "@prospectflow/database";
import { CreditTransactionType } from "@prospectflow/shared";
import { buildApp } from "../../app.js";

const suffix = `${Date.now()}-${Math.floor(Math.random() * 10_000)}`;
const email = `credits-api-${suffix}@example.dev`;
const password = "senha-credits-api-123";
let app: FastifyInstance;
let accessToken = "";
let userId = "";
let organizationId = "";

beforeAll(async () => {
  process.env.NODE_ENV = "test";
  app = await buildApp(loadEnv({ NODE_ENV: "test" }));
  const registration = await app.inject({
    method: "POST",
    url: "/api/v1/auth/register",
    payload: {
      name: "Credits API Test",
      email,
      password,
      organizationName: "Credits API Test"
    }
  });
  const body = registration.json();
  accessToken = body.accessToken;
  userId = body.user.id;
  organizationId = body.organization.id;

  const prisma = getPrisma();
  await prisma.creditTransaction.createMany({
    data: [
      { organizationId, type: CreditTransactionType.DEBIT, amount: 5, description: "Consumo de pesquisa" },
      { organizationId, type: CreditTransactionType.DEBIT, amount: 3, description: "Consumo de radar" },
      { organizationId, type: CreditTransactionType.REFUND, amount: 2, description: "Estorno parcial" }
    ]
  });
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

describe("ProspectFlow Credits API", () => {
  it("filters the statement by transaction type server-side", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/v1/credits/transactions?type=DEBIT",
      headers: { authorization: `Bearer ${accessToken}` }
    });

    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.total).toBe(2);
    expect(body.items).toHaveLength(2);
    expect(body.items.every((item: { type: string }) => item.type === "DEBIT")).toBe(true);
  });

  it("returns every type when no filter is supplied", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/v1/credits/transactions",
      headers: { authorization: `Bearer ${accessToken}` }
    });

    expect(response.statusCode).toBe(200);
    const body = response.json();
    // 3 seeded transactions plus the initial signup credit grant.
    expect(body.total).toBeGreaterThanOrEqual(3);
    const types = new Set(body.items.map((item: { type: string }) => item.type));
    expect(types.has("DEBIT")).toBe(true);
    expect(types.has("REFUND")).toBe(true);
  });

  it("rejects an unknown transaction type with 400", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/v1/credits/transactions?type=INVALID",
      headers: { authorization: `Bearer ${accessToken}` }
    });

    expect(response.statusCode).toBe(400);
  });
});

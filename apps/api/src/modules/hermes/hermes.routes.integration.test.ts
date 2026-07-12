import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { loadEnv } from "@prospectflow/config";
import { disconnectPrisma, getPrisma } from "@prospectflow/database";
import { buildApp } from "../../app.js";

const suffix = `${Date.now()}-${Math.floor(Math.random() * 10_000)}`;
const password = "senha-hermes-123";
let app: FastifyInstance;
const organizationIds: string[] = [];
const userIds: string[] = [];
const tokens: string[] = [];
let opportunityId = "";

beforeAll(async () => {
  process.env.NODE_ENV = "test";
  process.env.QWEN_API_KEY = "";
  app = await buildApp(loadEnv({ NODE_ENV: "test", QWEN_API_KEY: "" }));
  for (const index of [1, 2]) {
    const registration = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: {
        name: `Hermes API ${index}`,
        email: `hermes-api-${index}-${suffix}@example.dev`,
        password,
        organizationName: `Hermes API ${index}`
      }
    });
    const body = registration.json();
    organizationIds.push(body.organization.id);
    userIds.push(body.user.id);
    tokens.push(body.accessToken);
  }

  const prisma = getPrisma();
  const company = await prisma.company.create({
    data: {
      organizationId: organizationIds[0] ?? "",
      name: "Clínica Hermes",
      normalizedName: "clinica hermes",
      category: "Clínica",
      city: "Campinas",
      whatsapp: "5519999999999"
    }
  });
  await prisma.websiteAnalysis.create({
    data: { companyId: company.id, status: "COMPLETED", issuesJson: ["Sem CTA claro"] }
  });
  const opportunity = await prisma.opportunity.create({
    data: {
      organizationId: organizationIds[0] ?? "",
      companyId: company.id,
      score: 88,
      scoreConfidence: "HIGH",
      recommendedService: "LANDING_PAGE",
      reasonsJson: ["Boa reputação local"],
      recommendationReasonsJson: ["Conversão de contatos"]
    }
  });
  opportunityId = opportunity.id;
});

afterAll(async () => {
  const prisma = getPrisma();
  await prisma.organization.deleteMany({ where: { id: { in: organizationIds } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  await app.close();
  await disconnectPrisma();
});

describe("Hermes API", () => {
  it("requires authentication on every route", async () => {
    expect((await app.inject({ method: "GET", url: "/api/v1/hermes/approvals" })).statusCode).toBe(401);
    expect((await app.inject({ method: "POST", url: `/api/v1/hermes/analyze/${opportunityId}` })).statusCode).toBe(401);
  });

  it("creates, isolates and atomically approves a contact action", async () => {
    const analyzed = await app.inject({
      method: "POST",
      url: `/api/v1/hermes/analyze/${opportunityId}`,
      headers: { authorization: `Bearer ${tokens[0]}` }
    });
    expect(analyzed.statusCode).toBe(201);
    const approval = analyzed.json();
    expect(approval).toMatchObject({ status: "PENDING", opportunityId, decision: { provider: "SYSTEM", recommendedChannel: "WHATSAPP", requiresApproval: true } });

    const ownList = await app.inject({ method: "GET", url: "/api/v1/hermes/approvals", headers: { authorization: `Bearer ${tokens[0]}` } });
    const otherList = await app.inject({ method: "GET", url: "/api/v1/hermes/approvals", headers: { authorization: `Bearer ${tokens[1]}` } });
    expect(ownList.json().map((item: { id: string }) => item.id)).toContain(approval.id);
    expect(otherList.json()).toEqual([]);

    const crossTenant = await app.inject({ method: "POST", url: `/api/v1/hermes/approvals/${approval.id}/approve`, headers: { authorization: `Bearer ${tokens[1]}` }, payload: {} });
    expect(crossTenant.statusCode).toBe(404);

    const approved = await app.inject({
      method: "POST",
      url: `/api/v1/hermes/approvals/${approval.id}/approve`,
      headers: { authorization: `Bearer ${tokens[0]}` },
      payload: { editedMessage: "Olá! Posso compartilhar uma ideia rápida para a Clínica Hermes?" }
    });
    expect(approved.statusCode).toBe(200);
    expect(approved.json().status).toBe("APPROVED");

    const prisma = getPrisma();
    expect((await prisma.opportunity.findUniqueOrThrow({ where: { id: opportunityId } })).status).toBe("CONTACTED");
    expect(await prisma.cRMActivity.count({ where: { opportunityId, organizationId: organizationIds[0] } })).toBe(2);
    expect(await prisma.agentExecution.findFirst({ where: { approvalId: approval.id, status: "COMPLETED" } })).not.toBeNull();
  });

  it("rejects a pending action without changing the CRM status", async () => {
    const analyzed = await app.inject({ method: "POST", url: `/api/v1/hermes/analyze/${opportunityId}`, headers: { authorization: `Bearer ${tokens[0]}` } });
    const approval = analyzed.json();
    const rejected = await app.inject({
      method: "POST",
      url: `/api/v1/hermes/approvals/${approval.id}/reject`,
      headers: { authorization: `Bearer ${tokens[0]}` },
      payload: { rejectionReason: "Serviço incorreto" }
    });
    expect(rejected.statusCode).toBe(200);
    expect(rejected.json().status).toBe("REJECTED");
    expect((await getPrisma().opportunity.findUniqueOrThrow({ where: { id: opportunityId } })).status).toBe("CONTACTED");
  });
});

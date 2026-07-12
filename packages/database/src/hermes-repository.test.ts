import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  ApprovalActionType,
  ApprovalRiskLevel,
  ApprovalStatus,
  HermesActionType,
  HermesChannel,
  HermesPriority
} from "@prisma/client";
import { disconnectPrisma, getPrisma } from "./index.js";
import { HermesOwnershipError, HermesRepository } from "./hermes-repository.js";

const suffix = `${Date.now()}-${Math.floor(Math.random() * 10_000)}`;
const organizationIds: string[] = [];
const userIds: string[] = [];
const companyIds: string[] = [];
const opportunityIds: string[] = [];

beforeAll(async () => {
  process.env.NODE_ENV = "test";
  const prisma = getPrisma();
  for (const index of [1, 2]) {
    const user = await prisma.user.create({
      data: { name: `Hermes ${index}`, email: `hermes-${index}-${suffix}@test.dev`, passwordHash: "test" }
    });
    const organization = await prisma.organization.create({
      data: { name: `Hermes ${index}`, slug: `hermes-${index}-${suffix}`, ownerId: user.id }
    });
    const company = await prisma.company.create({
      data: { organizationId: organization.id, name: `Empresa ${index}`, normalizedName: `empresa ${index}` }
    });
    const opportunity = await prisma.opportunity.create({
      data: { organizationId: organization.id, companyId: company.id, score: 78 }
    });
    userIds.push(user.id);
    organizationIds.push(organization.id);
    companyIds.push(company.id);
    opportunityIds.push(opportunity.id);
  }
});

afterAll(async () => {
  const prisma = getPrisma();
  await prisma.organization.deleteMany({ where: { id: { in: organizationIds } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  await disconnectPrisma();
});

function decisionInput(organizationIndex = 0) {
  return {
    organizationId: organizationIds[organizationIndex] ?? "",
    opportunityId: opportunityIds[organizationIndex] ?? "",
    companyId: companyIds[organizationIndex] ?? "",
    priority: HermesPriority.HIGH,
    recommendedAction: HermesActionType.CONTACT,
    recommendedChannel: HermesChannel.WHATSAPP,
    recommendedService: "LANDING_PAGE",
    approachTone: "CONSULTATIVE",
    mainArgument: "Presença digital com conversão",
    messageDraft: "Olá, gostaria de conversar sobre sua presença digital.",
    contextSnapshot: { score: 78 },
    approval: {
      actionType: ApprovalActionType.SEND_MESSAGE,
      summary: "Enviar primeiro contato",
      payload: { message: "Olá" },
      riskLevel: ApprovalRiskLevel.LOW
    }
  };
}

describe("HermesRepository", () => {
  it("creates a decision and pending approval atomically", async () => {
    const repository = new HermesRepository(getPrisma());
    const decision = await repository.createDecisionWithApproval(decisionInput());
    expect(decision.approvalRequest).toMatchObject({
      organizationId: organizationIds[0],
      status: ApprovalStatus.PENDING
    });
    expect(await repository.findPendingApprovals(organizationIds[0] ?? "")).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: decision.approvalRequest?.id })])
    );
  });

  it("approves or rejects only inside the authenticated organization", async () => {
    const repository = new HermesRepository(getPrisma());
    const approvedDecision = await repository.createDecisionWithApproval(decisionInput());
    const approvalId = approvedDecision.approvalRequest?.id ?? "";
    expect(await repository.approveRequest(organizationIds[1] ?? "", approvalId)).toBeNull();
    const approved = await repository.approveRequest(organizationIds[0] ?? "", approvalId, { message: "Texto revisado" });
    expect(approved?.status).toBe(ApprovalStatus.APPROVED);
    expect(approved?.approvedPayload).toEqual({ message: "Texto revisado" });

    const rejectedDecision = await repository.createDecisionWithApproval(decisionInput());
    const rejected = await repository.rejectRequest(
      organizationIds[0] ?? "",
      rejectedDecision.approvalRequest?.id ?? "",
      "Serviço incorreto"
    );
    expect(rejected).toMatchObject({ status: ApprovalStatus.REJECTED, rejectionReason: "Serviço incorreto" });
  });

  it("rejects cross-tenant opportunity/company combinations", async () => {
    const repository = new HermesRepository(getPrisma());
    await expect(repository.createDecisionWithApproval({
      ...decisionInput(),
      companyId: companyIds[1] ?? ""
    })).rejects.toBeInstanceOf(HermesOwnershipError);
  });
});

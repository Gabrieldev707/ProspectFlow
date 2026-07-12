import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { disconnectPrisma, getPrisma } from "@prospectflow/database";
import { crmService } from "../crm/crm.service.js";
import { opportunityStatusTransitionService } from "./opportunity-status-transition.service.js";

const suffix = `${Date.now()}-${Math.floor(Math.random() * 10_000)}`;
let userId = "";
let organizationId = "";
let otherOrganizationId = "";
let opportunityId = "";

beforeAll(async () => {
  process.env.NODE_ENV = "test";
  const prisma = getPrisma();
  const user = await prisma.user.create({
    data: {
      name: "CRM Transition Test",
      email: `crm-transition-${suffix}@example.dev`,
      passwordHash: "test"
    }
  });
  userId = user.id;
  const [organization, otherOrganization] = await Promise.all([
    prisma.organization.create({
      data: {
        name: "CRM Transition Test",
        slug: `crm-transition-${suffix}`,
        ownerId: user.id
      }
    }),
    prisma.organization.create({
      data: {
        name: "Other CRM Transition Test",
        slug: `crm-transition-other-${suffix}`,
        ownerId: user.id
      }
    })
  ]);
  organizationId = organization.id;
  otherOrganizationId = otherOrganization.id;
  const company = await prisma.company.create({
    data: {
      organizationId,
      externalProvider: "test",
      externalId: `crm-transition-${suffix}`,
      name: "Empresa CRM",
      normalizedName: "empresa crm"
    }
  });
  const opportunity = await prisma.opportunity.create({
    data: { organizationId, companyId: company.id }
  });
  opportunityId = opportunity.id;
});

afterAll(async () => {
  const prisma = getPrisma();
  if (organizationId || otherOrganizationId) {
    await prisma.organization.deleteMany({
      where: { id: { in: [organizationId, otherOrganizationId].filter(Boolean) } }
    });
  }
  if (userId) await prisma.user.deleteMany({ where: { id: userId } });
  await disconnectPrisma();
});

describe("OpportunityStatusTransitionService persistence", () => {
  it("persiste status e histórico atomicamente, exige confirmação e motivo de perda", async () => {
    const prisma = getPrisma();

    await opportunityStatusTransitionService.transition(
      organizationId,
      opportunityId,
      userId,
      { to: "REVIEWED", confirmed: false, note: "Dados conferidos" }
    );

    const reviewedActivity = await prisma.cRMActivity.findFirstOrThrow({
      where: { opportunityId, type: "STATUS_CHANGE" },
      orderBy: { createdAt: "desc" }
    });
    expect(reviewedActivity.metadataJson).toMatchObject({
      from: "NEW",
      to: "REVIEWED",
      note: "Dados conferidos"
    });

    await expect(
      opportunityStatusTransitionService.transition(
        organizationId,
        opportunityId,
        userId,
        { to: "WON", confirmed: true }
      )
    ).rejects.toMatchObject({ code: "CONFLICT" });

    await opportunityStatusTransitionService.transition(
      organizationId,
      opportunityId,
      userId,
      { to: "CONTACT_READY", confirmed: false }
    );
    await opportunityStatusTransitionService.transition(
      organizationId,
      opportunityId,
      userId,
      { to: "CONTACTED", confirmed: false }
    );

    await expect(
      opportunityStatusTransitionService.transition(
        organizationId,
        opportunityId,
        userId,
        { to: "LOST", confirmed: false, lossReason: "Sem orçamento" }
      )
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });

    const lost = await opportunityStatusTransitionService.transition(
      organizationId,
      opportunityId,
      userId,
      {
        to: "LOST",
        confirmed: true,
        lossReason: "Sem orçamento",
        note: "Retomar no próximo trimestre"
      }
    );
    expect(lost.status).toBe("LOST");
    expect(lost.lostReason).toBe("Sem orçamento");
    expect(lost.lastContactAt).not.toBeNull();

    const lostActivity = await prisma.cRMActivity.findFirstOrThrow({
      where: { opportunityId, type: "STATUS_CHANGE" },
      orderBy: { createdAt: "desc" }
    });
    expect(lostActivity.metadataJson).toMatchObject({
      from: "CONTACTED",
      to: "LOST",
      lossReason: "Sem orçamento"
    });

    await expect(
      opportunityStatusTransitionService.options(otherOrganizationId, opportunityId)
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    await expect(
      crmService.createActivity(organizationId, userId, {
        opportunityId,
        type: "STATUS_CHANGE",
        title: "Histórico manual"
      })
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });
});

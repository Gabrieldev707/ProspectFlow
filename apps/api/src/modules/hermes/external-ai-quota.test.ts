import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { disconnectPrisma, getPrisma } from "@prospectflow/database";
import { ExternalAIQuotaService } from "./external-ai-quota.js";

const suffix = `${Date.now()}-${Math.floor(Math.random() * 10_000)}`;
const organizationIds: string[] = [];
const userIds: string[] = [];

beforeAll(async () => {
  const prisma = getPrisma();
  for (const index of [1, 2]) {
    const user = await prisma.user.create({ data: { name: `Quota ${index}`, email: `quota-${index}-${suffix}@test.dev`, passwordHash: "test" } });
    const organization = await prisma.organization.create({ data: { name: `Quota ${index}`, slug: `quota-${index}-${suffix}`, ownerId: user.id } });
    userIds.push(user.id);
    organizationIds.push(organization.id);
  }
});

afterAll(async () => {
  await getPrisma().organization.deleteMany({ where: { id: { in: organizationIds } } });
  await getPrisma().user.deleteMany({ where: { id: { in: userIds } } });
  await disconnectPrisma();
});

describe("ExternalAIQuotaService", () => {
  it("blocks paid calls at the daily limit and isolates organizations", async () => {
    const quota = new ExternalAIQuotaService();
    expect(await quota.consume(organizationIds[0] ?? "", 1)).toBe(true);
    expect(await quota.consume(organizationIds[0] ?? "", 1)).toBe(false);
    expect(await quota.consume(organizationIds[1] ?? "", 1)).toBe(true);
    expect((await quota.usage(organizationIds[0] ?? ""))?.requests).toBe(1);
  });

  it("never enables paid usage when the configured limit is zero", async () => {
    expect(await new ExternalAIQuotaService().consume(organizationIds[0] ?? "", 0)).toBe(false);
  });
});

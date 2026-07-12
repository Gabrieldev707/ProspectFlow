import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  CompanyExternalMappingOwnershipError,
  CompanyExternalMappingRepository
} from "./company-external-mapping.js";
import { disconnectPrisma, getPrisma } from "./index.js";

const suffix = `${Date.now()}-${Math.floor(Math.random() * 10_000)}`;
const organizationIds: string[] = [];
const userIds: string[] = [];
let companyId = "";
let secondOrganizationId = "";

beforeAll(async () => {
  process.env.NODE_ENV = "test";
  const prisma = getPrisma();

  for (const index of [1, 2]) {
    const user = await prisma.user.create({
      data: {
        name: `External Mapping Test ${index}`,
        email: `external-mapping-${index}-${suffix}@example.dev`,
        passwordHash: "test"
      }
    });
    const organization = await prisma.organization.create({
      data: {
        name: `External Mapping Test ${index}`,
        slug: `external-mapping-${index}-${suffix}`,
        ownerId: user.id
      }
    });
    userIds.push(user.id);
    organizationIds.push(organization.id);
  }

  secondOrganizationId = organizationIds[1] ?? "";
  const company = await prisma.company.create({
    data: {
      organizationId: organizationIds[0] ?? "",
      name: "Clínica sem identidade acoplada",
      normalizedName: "clinicasemidentidadeacoplada"
    }
  });
  companyId = company.id;
});

afterAll(async () => {
  const prisma = getPrisma();
  await prisma.organization.deleteMany({
    where: { id: { in: organizationIds } }
  });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  await disconnectPrisma();
});

describe("CompanyExternalMappingRepository", () => {
  it("is idempotent and lets two providers identify the same company", async () => {
    const prisma = getPrisma();
    const repository = new CompanyExternalMappingRepository(prisma);
    const organizationId = organizationIds[0] ?? "";

    const first = await repository.upsert({
      organizationId,
      companyId,
      provider: "geoapify",
      externalId: `geo-${suffix}`,
      sourceUrl: "https://www.geoapify.com/first"
    });
    const repeated = await repository.upsert({
      organizationId,
      companyId,
      provider: "geoapify",
      externalId: `geo-${suffix}`,
      sourceUrl: "https://www.geoapify.com/updated"
    });
    const google = await repository.upsert({
      organizationId,
      companyId,
      provider: "google",
      externalId: `google-${suffix}`
    });

    expect(repeated.id).toBe(first.id);
    expect(repeated.sourceUrl).toBe("https://www.geoapify.com/updated");
    expect(google.companyId).toBe(companyId);
    expect(
      await prisma.companyExternalMapping.count({ where: { companyId } })
    ).toBe(2);
  });

  it("isolates the same provider identity by organization", async () => {
    const prisma = getPrisma();
    const repository = new CompanyExternalMappingRepository(prisma);
    const secondCompany = await prisma.company.create({
      data: {
        organizationId: secondOrganizationId,
        name: "Empresa da segunda organização",
        normalizedName: "empresadasegundaorganizacao"
      }
    });

    await repository.upsert({
      organizationId: secondOrganizationId,
      companyId: secondCompany.id,
      provider: "geoapify",
      externalId: `geo-${suffix}`
    });

    const firstOrganizationMapping = await repository.findByIdentity({
      organizationId: organizationIds[0] ?? "",
      provider: "geoapify",
      externalId: `geo-${suffix}`
    });
    const secondOrganizationMapping = await repository.findByIdentity({
      organizationId: secondOrganizationId,
      provider: "geoapify",
      externalId: `geo-${suffix}`
    });

    expect(firstOrganizationMapping?.companyId).toBe(companyId);
    expect(secondOrganizationMapping?.companyId).toBe(secondCompany.id);
  });

  it("rejects a cross-tenant company link", async () => {
    const repository = new CompanyExternalMappingRepository(getPrisma());

    await expect(
      repository.upsert({
        organizationId: secondOrganizationId,
        companyId,
        provider: "google",
        externalId: `cross-tenant-${suffix}`
      })
    ).rejects.toBeInstanceOf(CompanyExternalMappingOwnershipError);
  });

  it("removes mappings when the company is deleted", async () => {
    const prisma = getPrisma();
    const repository = new CompanyExternalMappingRepository(prisma);
    const organizationId = organizationIds[0] ?? "";
    const disposable = await prisma.company.create({
      data: {
        organizationId,
        name: "Empresa descartável",
        normalizedName: "empresadescartavel"
      }
    });
    const mapping = await repository.upsert({
      organizationId,
      companyId: disposable.id,
      provider: "google",
      externalId: `cascade-${suffix}`
    });

    await prisma.company.delete({ where: { id: disposable.id } });

    expect(
      await prisma.companyExternalMapping.findUnique({
        where: { id: mapping.id }
      })
    ).toBeNull();
  });
});

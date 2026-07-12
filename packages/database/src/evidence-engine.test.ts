import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  ConfidenceLevel,
  EvidenceField,
  EvidenceSource,
  EvidenceStatus,
  ExtractionMethod,
  type CompanyEvidenceCandidate
} from "@prospectflow/shared";
import {
  EvidenceEngineService,
  EvidenceOwnershipError
} from "./evidence-engine.js";
import { disconnectPrisma, getPrisma } from "./index.js";

const suffix = `${Date.now()}-${Math.floor(Math.random() * 10_000)}`;
const organizationIds: string[] = [];
const userIds: string[] = [];
let companyId = "";
let searchId = "";

beforeAll(async () => {
  process.env.NODE_ENV = "test";
  const prisma = getPrisma();

  for (const index of [1, 2]) {
    const user = await prisma.user.create({
      data: {
        name: `Evidence Engine Test ${index}`,
        email: `evidence-engine-${index}-${suffix}@example.dev`,
        passwordHash: "test"
      }
    });
    const organization = await prisma.organization.create({
      data: {
        name: `Evidence Engine Test ${index}`,
        slug: `evidence-engine-${index}-${suffix}`,
        ownerId: user.id
      }
    });
    userIds.push(user.id);
    organizationIds.push(organization.id);
  }

  const organizationId = organizationIds[0] ?? "";
  const company = await prisma.company.create({
    data: {
      organizationId,
      name: "Clínica Evidence",
      normalizedName: "clinica evidence"
    }
  });
  companyId = company.id;
  const search = await prisma.search.create({
    data: {
      organizationId,
      createdById: userIds[0] ?? "",
      name: "Pesquisa Evidence",
      country: "Brasil",
      state: "SP",
      city: "São Paulo",
      niche: "Clínicas"
    }
  });
  searchId = search.id;
});

afterAll(async () => {
  const prisma = getPrisma();
  await prisma.organization.deleteMany({ where: { id: { in: organizationIds } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  await disconnectPrisma();
});

function phoneCandidate(
  value: string,
  overrides: Partial<CompanyEvidenceCandidate> = {}
): CompanyEvidenceCandidate {
  return {
    field: EvidenceField.PHONE,
    value,
    normalizedValue: "",
    source: EvidenceSource.GEOAPIFY,
    extractionMethod: ExtractionMethod.API,
    confidence: ConfidenceLevel.MEDIUM,
    ...overrides
  };
}

describe("EvidenceEngineService", () => {
  it("deduplicates repeated observations and increments occurrences", async () => {
    const engine = new EvidenceEngineService(getPrisma());
    const organizationId = organizationIds[0] ?? "";
    const first = await engine.registerEvidence({
      organizationId,
      companyId,
      searchId,
      candidate: phoneCandidate("(11) 3333-4444"),
      autoPromote: false
    });
    const repeated = await engine.registerEvidence({
      organizationId,
      companyId,
      searchId,
      candidate: phoneCandidate("11 3333 4444"),
      autoPromote: false
    });

    expect(repeated.id).toBe(first.id);
    expect(repeated.normalizedValue).toBe("551133334444");
    expect(repeated.occurrences).toBe(2);
  });

  it("promotes stronger website evidence and rolls back after rejection", async () => {
    const prisma = getPrisma();
    const engine = new EvidenceEngineService(prisma);
    const organizationId = organizationIds[0] ?? "";
    const official = await engine.registerEvidence({
      organizationId,
      companyId,
      searchId,
      candidate: phoneCandidate("(11) 99999-8888", {
        source: EvidenceSource.COMPANY_WEBSITE,
        sourceUrl: "https://clinica.example.com/contato",
        extractionMethod: ExtractionMethod.HTML_LINK,
        confidence: ConfidenceLevel.HIGH
      })
    });

    expect(
      (await prisma.company.findUniqueOrThrow({ where: { id: companyId } })).phone
    ).toBe("(11) 99999-8888");
    expect(official.status).toBe(EvidenceStatus.ACCEPTED);

    await engine.rejectEvidence({
      organizationId,
      evidenceId: official.id,
      rejectedBy: userIds[0],
      reason: "Número desatualizado"
    });

    const company = await prisma.company.findUniqueOrThrow({
      where: { id: companyId }
    });
    const fallback = await prisma.companyEvidence.findFirstOrThrow({
      where: {
        companyId,
        normalizedValue: "551133334444",
        source: EvidenceSource.GEOAPIFY
      }
    });
    expect(company.phone).toBe("(11) 3333-4444");
    expect(fallback.status).toBe(EvidenceStatus.ACCEPTED);
  });

  it("never lets automatic evidence override a manual value", async () => {
    const prisma = getPrisma();
    const engine = new EvidenceEngineService(prisma);
    const organizationId = organizationIds[0] ?? "";
    await engine.registerEvidence({
      organizationId,
      companyId,
      candidate: phoneCandidate("(11) 98888-7777", {
        source: EvidenceSource.MANUAL,
        extractionMethod: ExtractionMethod.MANUAL_INPUT,
        confidence: ConfidenceLevel.HIGH
      })
    });
    await engine.registerEvidence({
      organizationId,
      companyId,
      candidate: phoneCandidate("(11) 97777-6666", {
        source: EvidenceSource.COMPANY_WEBSITE,
        sourceUrl: "https://clinica.example.com",
        extractionMethod: ExtractionMethod.HTML_LINK,
        confidence: ConfidenceLevel.HIGH
      })
    });

    expect(
      (await prisma.company.findUniqueOrThrow({ where: { id: companyId } })).phone
    ).toBe("(11) 98888-7777");
  });

  it("promotes medium-confidence Geoapify API contacts without overriding manual data", async () => {
    const prisma = getPrisma();
    const organizationId = organizationIds[0] ?? "";
    const company = await prisma.company.create({
      data: {
        organizationId,
        name: "Contato Geoapify",
        normalizedName: "contato geoapify"
      }
    });
    const evidence = await new EvidenceEngineService(prisma).registerEvidence({
      organizationId,
      companyId: company.id,
      candidate: phoneCandidate("(83) 3333-2222")
    });

    expect(evidence.status).toBe(EvidenceStatus.ACCEPTED);
    expect(
      (await prisma.company.findUniqueOrThrow({ where: { id: company.id } })).phone
    ).toBe("(83) 3333-2222");
  });

  it("rejects cross-tenant writes without persisting partial data", async () => {
    const prisma = getPrisma();
    const engine = new EvidenceEngineService(prisma);
    const before = await prisma.companyEvidence.count({ where: { companyId } });

    await expect(
      engine.registerEvidence({
        organizationId: organizationIds[1] ?? "",
        companyId,
        candidate: phoneCandidate("(11) 96666-5555")
      })
    ).rejects.toBeInstanceOf(EvidenceOwnershipError);

    expect(await prisma.companyEvidence.count({ where: { companyId } })).toBe(before);
  });
});

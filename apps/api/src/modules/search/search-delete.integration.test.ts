import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { disconnectPrisma, getPrisma } from "@prospectflow/database";
import { searchService } from "./search.service.js";

const suffix = `${Date.now()}-${Math.floor(Math.random() * 10_000)}`;
const email = `search-delete-${suffix}@example.dev`;
const jobIds = [`search-${suffix}`, `exclusive-${suffix}`, `shared-${suffix}`] as const;

let userId = "";
let organizationId = "";

beforeAll(async () => {
  process.env.NODE_ENV = "test";
  const prisma = getPrisma();
  const user = await prisma.user.create({
    data: { name: "Search Delete Test", email, passwordHash: "test" }
  });
  userId = user.id;
  const organization = await prisma.organization.create({
    data: {
      name: "Search Delete Test",
      slug: `search-delete-${suffix}`,
      ownerId: user.id
    }
  });
  organizationId = organization.id;
});

afterAll(async () => {
  const prisma = getPrisma();
  await prisma.jobRecord.deleteMany({ where: { jobId: { in: [...jobIds] } } });
  if (organizationId) {
    await prisma.organization.deleteMany({ where: { id: organizationId } });
  }
  if (userId) {
    await prisma.user.deleteMany({ where: { id: userId } });
  }
  await disconnectPrisma();
});

describe("SearchService.delete", () => {
  it("removes exclusive search data and preserves shared companies and credit history", async () => {
    const prisma = getPrisma();
    const [search, otherSearch] = await Promise.all([
      prisma.search.create({
        data: {
          organizationId,
          createdById: userId,
          name: "Pesquisa removida",
          country: "Brasil",
          state: "SP",
          city: "São Paulo",
          niche: "Tecnologia"
        }
      }),
      prisma.search.create({
        data: {
          organizationId,
          createdById: userId,
          name: "Pesquisa preservada",
          country: "Brasil",
          state: "SP",
          city: "Campinas",
          niche: "Tecnologia"
        }
      })
    ]);
    const marketOpportunity = await prisma.marketOpportunity.create({
      data: {
        organizationId,
        city: search.city,
        category: search.niche,
        companiesFound: 1,
        companiesWithContact: 0,
        companiesWithWhatsapp: 0,
        companiesWithPhone: 0,
        companiesWithInstagram: 0,
        websitesFound: 0,
        websitesNotFoundAfterSearch: 0,
        websitesUnknown: 1,
        websitesInaccessible: 0,
        websitesJsRenderRequired: 0,
        weakWebsites: 0,
        contactCoverage: 0,
        confirmedDigitalGap: 0,
        marketDensity: 1,
        opportunityScore: 10,
        confidenceScore: 20,
        confidenceLevel: "LOW",
        sampleSize: 1
      }
    });
    await prisma.search.update({
      where: { id: search.id },
      data: { providerMetadata: { marketOpportunityId: marketOpportunity.id } }
    });
    const [exclusiveCompany, sharedCompany] = await Promise.all([
      prisma.company.create({
        data: {
          organizationId,
          externalProvider: "test",
          externalId: `exclusive-${suffix}`,
          name: "Empresa exclusiva",
          normalizedName: "empresa exclusiva"
        }
      }),
      prisma.company.create({
        data: {
          organizationId,
          externalProvider: "test",
          externalId: `shared-${suffix}`,
          name: "Empresa compartilhada",
          normalizedName: "empresa compartilhada"
        }
      })
    ]);

    await prisma.searchCompany.createMany({
      data: [
        { searchId: search.id, companyId: exclusiveCompany.id, position: 1 },
        { searchId: search.id, companyId: sharedCompany.id, position: 2 },
        { searchId: otherSearch.id, companyId: sharedCompany.id, position: 1 }
      ]
    });
    const opportunity = await prisma.opportunity.create({
      data: { organizationId, companyId: exclusiveCompany.id }
    });
    const proposal = await prisma.proposal.create({
      data: {
        organizationId,
        companyId: exclusiveCompany.id,
        opportunityId: opportunity.id,
        createdById: userId,
        number: `TEST-${suffix}`,
        title: "Proposta da pesquisa",
        recommendedService: "UNKNOWN",
        selectedService: "UNKNOWN"
      }
    });

    await Promise.all([
      prisma.websiteAnalysis.create({ data: { companyId: exclusiveCompany.id } }),
      prisma.aIAnalysis.create({
        data: { companyId: exclusiveCompany.id, opportunityId: opportunity.id, provider: "test", model: "test" }
      }),
      prisma.contact.create({ data: { companyId: exclusiveCompany.id, name: "Contato" } }),
      prisma.cRMActivity.create({
        data: { organizationId, opportunityId: opportunity.id, type: "NOTE", title: "Nota" }
      }),
      prisma.proposalItem.create({
        data: { proposalId: proposal.id, name: "Serviço", unitPrice: 100, total: 100, position: 1 }
      }),
      prisma.creditTransaction.create({
        data: {
          organizationId,
          type: "DEBIT",
          amount: 1,
          description: "Crédito auditável",
          referenceType: "SEARCH",
          referenceId: search.id
        }
      }),
      prisma.jobRecord.createMany({
        data: [
          { organizationId, queue: "test", jobId: jobIds[0], type: "search", payloadJson: { searchId: search.id } },
          { organizationId, queue: "test", jobId: jobIds[1], type: "company", payloadJson: { companyId: exclusiveCompany.id } },
          { organizationId, queue: "test", jobId: jobIds[2], type: "company", payloadJson: { companyId: sharedCompany.id } }
        ]
      })
    ]);

    const result = await searchService.delete(organizationId, search.id);

    expect(result).toEqual({
      deletedSearch: true,
      deletedCompanies: 1,
      preservedSharedCompanies: 1
    });
    expect(await prisma.search.findUnique({ where: { id: search.id } })).toBeNull();
    expect(await prisma.company.findUnique({ where: { id: exclusiveCompany.id } })).toBeNull();
    expect(await prisma.company.findUnique({ where: { id: sharedCompany.id } })).not.toBeNull();
    expect(await prisma.searchCompany.count({ where: { companyId: sharedCompany.id } })).toBe(1);
    expect(await prisma.opportunity.count({ where: { id: opportunity.id } })).toBe(0);
    expect(await prisma.proposal.count({ where: { id: proposal.id } })).toBe(0);
    expect(await prisma.marketOpportunity.count({ where: { id: marketOpportunity.id } })).toBe(0);
    expect(await prisma.jobRecord.count({ where: { jobId: { in: jobIds.slice(0, 2) } } })).toBe(0);
    expect(await prisma.jobRecord.count({ where: { jobId: jobIds[2] } })).toBe(1);
    expect(
      await prisma.creditTransaction.count({ where: { referenceId: search.id } })
    ).toBe(1);
  });
});

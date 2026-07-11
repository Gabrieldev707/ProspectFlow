import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { disconnectPrisma, getPrisma } from "@prospectflow/database";
import { companyService } from "../company/company.service.js";
import { dashboardService } from "../dashboard/dashboard.service.js";
import { opportunityService } from "./opportunity.service.js";

const suffix = `${Date.now()}-${Math.floor(Math.random() * 10_000)}`;
let userId = "";
let organizationId = "";
let otherOrganizationId = "";

beforeAll(async () => {
  process.env.NODE_ENV = "test";
  const prisma = getPrisma();
  const user = await prisma.user.create({
    data: {
      name: "Operational Intelligence Test",
      email: `operational-intelligence-${suffix}@example.dev`,
      passwordHash: "test"
    }
  });
  userId = user.id;
  const [organization, otherOrganization] = await Promise.all([
    prisma.organization.create({
      data: {
        name: "Operational Intelligence Test",
        slug: `operational-intelligence-${suffix}`,
        ownerId: user.id
      }
    }),
    prisma.organization.create({
      data: {
        name: "Other Operational Intelligence Test",
        slug: `other-operational-intelligence-${suffix}`,
        ownerId: user.id
      }
    })
  ]);
  organizationId = organization.id;
  otherOrganizationId = otherOrganization.id;

  const [clinic, store, office, otherClinic] = await Promise.all([
    prisma.company.create({
      data: {
        organizationId,
        externalProvider: "google",
        externalId: `clinic-${suffix}`,
        name: "Clínica Moema",
        normalizedName: "clinica moema",
        category: "Clínica odontológica",
        district: "Moema",
        city: "São Paulo",
        state: "SP",
        phone: "11999999999",
        whatsapp: "11999999999",
        rating: 4.8,
        reviewsCount: 220,
        businessStatus: "OPERATIONAL",
        lastAnalyzedAt: new Date()
      }
    }),
    prisma.company.create({
      data: {
        organizationId,
        externalProvider: "google",
        externalId: `store-${suffix}`,
        name: "Loja Centro",
        normalizedName: "loja centro",
        category: "Loja de móveis",
        district: "Centro",
        city: "São Paulo",
        state: "SP",
        websiteUrl: "https://example.com",
        instagramUrl: "https://instagram.com/example",
        rating: 4.1,
        reviewsCount: 30
      }
    }),
    prisma.company.create({
      data: {
        organizationId,
        externalProvider: "mock",
        externalId: `office-${suffix}`,
        name: "Escritório Novo",
        normalizedName: "escritorio novo",
        category: "Serviços",
        district: "Moema",
        city: "São Paulo",
        state: "SP",
        reviewsCount: 5
      }
    }),
    prisma.company.create({
      data: {
        organizationId: otherOrganizationId,
        externalProvider: "google",
        externalId: `other-clinic-${suffix}`,
        name: "Clínica de Outra Organização",
        normalizedName: "clinica de outra organizacao",
        category: "Clínica odontológica",
        district: "Moema",
        city: "São Paulo",
        phone: "11888888888",
        whatsapp: "11888888888",
        rating: 5,
        reviewsCount: 1000,
        lastAnalyzedAt: new Date()
      }
    })
  ]);

  const oldContact = new Date(Date.now() - 45 * 86_400_000);
  const [won, ready, fresh] = await Promise.all([
    prisma.opportunity.create({
      data: {
        organizationId,
        companyId: clinic.id,
        score: 90,
        priority: "VERY_HIGH",
        scoreConfidence: "HIGH",
        status: "WON",
        contactedAt: oldContact,
        repliedAt: oldContact,
        meetingAt: oldContact,
        proposalAt: oldContact,
        wonAt: new Date(),
        lastContactAt: oldContact,
        lastActivityAt: new Date()
      }
    }),
    prisma.opportunity.create({
      data: {
        organizationId,
        companyId: store.id,
        score: 55,
        priority: "HIGH",
        scoreConfidence: "MEDIUM",
        status: "CONTACT_READY"
      }
    }),
    prisma.opportunity.create({
      data: {
        organizationId,
        companyId: office.id,
        score: 20,
        priority: "LOW",
        scoreConfidence: "LOW",
        status: "NEW"
      }
    })
  ]);

  await Promise.all([
    prisma.opportunity.create({
      data: {
        organizationId: otherOrganizationId,
        companyId: otherClinic.id,
        score: 99,
        priority: "VERY_HIGH",
        scoreConfidence: "HIGH",
        status: "WON",
        contactedAt: oldContact,
        repliedAt: oldContact,
        meetingAt: oldContact,
        proposalAt: oldContact,
        wonAt: new Date()
      }
    }),
    prisma.cRMActivity.create({
      data: {
        organizationId,
        opportunityId: ready.id,
        type: "FOLLOW_UP",
        title: "Retornar contato",
        scheduledAt: new Date(Date.now() - 86_400_000)
      }
    }),
    prisma.websiteAnalysis.createMany({
      data: [
        {
          companyId: store.id,
          status: "UNREACHABLE",
          createdAt: new Date(Date.now() - 86_400_000)
        },
        {
          companyId: store.id,
          status: "COMPLETED",
          seoScore: 85,
          performanceScore: 85,
          conversionScore: 80,
          isOutdated: false,
          createdAt: new Date()
        },
        {
          companyId: office.id,
          status: "COMPLETED",
          seoScore: 20,
          performanceScore: 35,
          conversionScore: 30,
          isOutdated: true,
          createdAt: new Date()
        }
      ]
    }),
    prisma.proposal.create({
      data: {
        organizationId,
        opportunityId: won.id,
        companyId: clinic.id,
        createdById: userId,
        number: `INT-${suffix}`,
        title: "Proposta aceita",
        status: "ACCEPTED",
        recommendedService: "INSTITUTIONAL_WEBSITE",
        selectedService: "INSTITUTIONAL_WEBSITE",
        total: 1000
      }
    })
  ]);

  void fresh;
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

describe("operational intelligence queries", () => {
  it("combina filtros de empresas e preserva o isolamento por organização", async () => {
    const result = await companyService.list(organizationId, {
      page: 1,
      perPage: 20,
      category: "Clínica",
      district: "Moema",
      hasPhone: true,
      hasWhatsapp: true,
      minRating: 4.5,
      minReviews: 100,
      source: "google",
      analyzed: true,
      sortBy: "reviewsCount",
      sortOrder: "desc"
    });

    expect(result.total).toBe(1);
    expect(result.items[0]?.name).toBe("Clínica Moema");
  });

  it("combina filtros de oportunidades e ordena por avaliações", async () => {
    const filtered = await opportunityService.list(organizationId, {
      page: 1,
      perPage: 20,
      minScore: 75,
      confidence: "HIGH",
      hasWhatsapp: true,
      district: "Moema",
      minReviews: 100,
      sortBy: "reviewsCount",
      sortOrder: "desc"
    });
    const ordered = await opportunityService.list(organizationId, {
      page: 1,
      perPage: 20,
      sortBy: "reviewsCount",
      sortOrder: "desc"
    });
    const weakWebsite = await opportunityService.list(organizationId, {
      page: 1,
      perPage: 20,
      weakWebsite: true,
      sortBy: "score",
      sortOrder: "desc"
    });
    const currentlyDown = await opportunityService.list(organizationId, {
      page: 1,
      perPage: 20,
      websiteDown: true,
      sortBy: "score",
      sortOrder: "desc"
    });

    expect(filtered.total).toBe(1);
    expect(filtered.items[0]?.company.name).toBe("Clínica Moema");
    expect(ordered.items.map((item) => item.company.reviewsCount)).toEqual([
      220,
      30,
      5
    ]);
    expect(weakWebsite.items.map((item) => item.company.name)).toEqual([
      "Escritório Novo"
    ]);
    expect(currentlyDown.total).toBe(0);
  });

  it("calcula métricas reais sem incluir dados de outra organização", async () => {
    const summary = await dashboardService.summary(organizationId);

    expect(summary).toMatchObject({
      totalOpportunities: 3,
      newOpportunities: 1,
      contactReady: 1,
      contacted: 1,
      replied: 1,
      meetings: 1,
      proposals: 1,
      won: 1,
      lost: 0,
      responseRate: 100,
      meetingRate: 100,
      closingRate: 100,
      totalProposalValue: 1000,
      wonValue: 1000,
      opportunitiesWithoutContact: 2,
      overdueFollowUps: 1
    });
  });
});

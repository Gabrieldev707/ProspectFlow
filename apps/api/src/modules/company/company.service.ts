import { getPrisma, upsertJobRecord, type Prisma } from "@prospectflow/database";
import {
  QUEUES,
  type CompanyDTO,
  type ListCompaniesQuery,
  type PaginatedDTO
} from "@prospectflow/shared";
import { NotFoundError } from "../../lib/errors.js";
import { paginate, skipTake } from "../../lib/pagination.js";
import { cityBranches, stripAccents, textSearchBranches } from "../../lib/text-search.js";
import {
  serializeAIAnalysis,
  serializeCompany,
  serializeOpportunity,
  serializeWebsiteAnalysis
} from "../../lib/serializers.js";
import { enqueueWebsiteAnalysis, getQueue } from "../../queues/index.js";

export class CompanyService {
  private get prisma() {
    return getPrisma();
  }

  async list(
    organizationId: string,
    query: ListCompaniesQuery
  ): Promise<PaginatedDTO<CompanyDTO>> {
    const name = query.name ?? query.search;
    const collectedAt: Prisma.DateTimeNullableFilter = {
      ...(query.collectedFrom ? { gte: query.collectedFrom } : {}),
      ...(query.collectedTo ? { lte: query.collectedTo } : {})
    };
    const where: Prisma.CompanyWhereInput = {
      organizationId,
      // Ver `lib/text-search.ts`: `equals` exigia o texto exato e devolvia
      // lista vazia sem erro para qualquer variação de grafia.
      ...(name ? { OR: textSearchBranches(name) } : {}),
      ...(query.city ? { OR: cityBranches(query.city) } : {}),
      ...(query.district
        ? { district: { contains: stripAccents(query.district), mode: "insensitive" } }
        : {}),
      ...(query.state ? { state: { equals: query.state, mode: "insensitive" } } : {}),
      ...(query.category
        ? { category: { contains: query.category, mode: "insensitive" } }
        : {}),
      ...(query.subCategory
        ? { subCategory: { contains: query.subCategory, mode: "insensitive" } }
        : {}),
      ...(query.hasPhone === true ? { phone: { not: null } } : {}),
      ...(query.hasPhone === false ? { phone: null } : {}),
      ...(query.hasWhatsapp === true ? { whatsapp: { not: null } } : {}),
      ...(query.hasWhatsapp === false ? { whatsapp: null } : {}),
      ...(query.hasWebsite === true ? { websiteUrl: { not: null } } : {}),
      ...(query.hasWebsite === false ? { websiteUrl: null } : {}),
      ...(query.hasInstagram === true ? { instagramUrl: { not: null } } : {}),
      ...(query.hasInstagram === false ? { instagramUrl: null } : {}),
      ...(query.minRating !== undefined ? { rating: { gte: query.minRating } } : {}),
      ...(query.minReviews !== undefined
        ? { reviewsCount: { gte: query.minReviews } }
        : {}),
      ...(query.source
        ? {
            OR: [
              {
                externalMappings: {
                  some: {
                    provider: { equals: query.source, mode: "insensitive" }
                  }
                }
              },
              {
                externalMappings: { none: {} },
                externalProvider: {
                  equals: query.source,
                  mode: "insensitive"
                }
              }
            ]
          }
        : {}),
      ...(query.businessStatus ? { businessStatus: query.businessStatus } : {}),
      ...(query.analyzed === true ? { lastAnalyzedAt: { not: null } } : {}),
      ...(query.analyzed === false ? { lastAnalyzedAt: null } : {}),
      ...(query.searchId || query.dataSource || Object.keys(collectedAt).length > 0
        ? {
            searches: {
              some: {
                ...(query.searchId ? { searchId: query.searchId } : {}),
                search: {
                  ...(query.dataSource ? { dataSource: query.dataSource } : {}),
                  ...(Object.keys(collectedAt).length > 0
                    ? { collectedAt }
                    : {})
                }
              }
            }
          }
        : {})
    };

    const orderBy: Prisma.CompanyOrderByWithRelationInput =
      query.sortBy === "name"
        ? { name: query.sortOrder }
        : query.sortBy === "rating"
          ? { rating: { sort: query.sortOrder, nulls: "last" } }
          : query.sortBy === "reviewsCount"
            ? { reviewsCount: { sort: query.sortOrder, nulls: "last" } }
            : { createdAt: query.sortOrder };

    const [rows, total] = await Promise.all([
      this.prisma.company.findMany({
        where,
        orderBy,
        ...skipTake(query.page, query.perPage)
      }),
      this.prisma.company.count({ where })
    ]);

    return paginate(rows.map(serializeCompany), total, query.page, query.perPage);
  }

  async getById(organizationId: string, companyId: string) {
    const company = await this.prisma.company.findFirst({
      where: { id: companyId, organizationId },
      include: {
        websiteAnalyses: { orderBy: { createdAt: "desc" }, take: 1 },
        opportunities: {
          where: { organizationId },
          include: { company: true },
          take: 1
        },
        aiAnalyses: { orderBy: { createdAt: "desc" }, take: 5 },
        contacts: { orderBy: { isPrimary: "desc" } }
      }
    });

    if (!company) {
      throw new NotFoundError("Empresa");
    }

    const latestAnalysis = company.websiteAnalyses[0];
    const opportunity = company.opportunities[0];

    return {
      company: serializeCompany(company),
      websiteAnalysis: latestAnalysis ? serializeWebsiteAnalysis(latestAnalysis) : null,
      opportunity: opportunity ? serializeOpportunity(opportunity) : null,
      aiAnalyses: company.aiAnalyses.map(serializeAIAnalysis),
      contacts: company.contacts.map((contact) => ({
        id: contact.id,
        name: contact.name,
        role: contact.role,
        email: contact.email,
        phone: contact.phone,
        linkedinUrl: contact.linkedinUrl,
        instagramUrl: contact.instagramUrl,
        isPrimary: contact.isPrimary,
        source: contact.source
      }))
    };
  }

  async requestWebsiteAnalysis(
    organizationId: string,
    companyId: string
  ): Promise<{ enqueued: boolean }> {
    const company = await this.findOwned(organizationId, companyId);

    const jobId = await enqueueWebsiteAnalysis({ companyId: company.id, organizationId });
    await upsertJobRecord(this.prisma, {
      queue: QUEUES.WEBSITE_ANALYSIS,
      jobId,
      type: "website-analysis",
      organizationId,
      payload: { companyId: company.id }
    });

    return { enqueued: true };
  }

  async requestEnrichment(
    organizationId: string,
    companyId: string
  ): Promise<{ enqueued: boolean }> {
    const company = await this.findOwned(organizationId, companyId);

    const job = await getQueue(QUEUES.COMPANY_ENRICHMENT).add("enrich", {
      companyId: company.id,
      organizationId,
      searchId: ""
    });
    await upsertJobRecord(this.prisma, {
      queue: QUEUES.COMPANY_ENRICHMENT,
      jobId: job.id ?? "",
      type: "company-enrichment",
      organizationId,
      payload: { companyId: company.id }
    });

    return { enqueued: true };
  }

  private async findOwned(organizationId: string, companyId: string) {
    const company = await this.prisma.company.findFirst({
      where: { id: companyId, organizationId }
    });
    if (!company) {
      throw new NotFoundError("Empresa");
    }
    return company;
  }
}

export const companyService = new CompanyService();

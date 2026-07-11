import { getPrisma, upsertJobRecord, type Prisma } from "@prospectflow/database";
import {
  QUEUES,
  type CompanyDTO,
  type ListCompaniesQuery,
  type PaginatedDTO
} from "@prospectflow/shared";
import { NotFoundError } from "../../lib/errors.js";
import { paginate, skipTake } from "../../lib/pagination.js";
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
    const where: Prisma.CompanyWhereInput = {
      organizationId,
      ...(query.search
        ? { name: { contains: query.search, mode: "insensitive" } }
        : {}),
      ...(query.city ? { city: { equals: query.city, mode: "insensitive" } } : {}),
      ...(query.state ? { state: { equals: query.state, mode: "insensitive" } } : {}),
      ...(query.category
        ? { category: { contains: query.category, mode: "insensitive" } }
        : {}),
      ...(query.hasWebsite === true ? { websiteUrl: { not: null } } : {}),
      ...(query.hasWebsite === false ? { websiteUrl: null } : {}),
      ...(query.searchId ? { searches: { some: { searchId: query.searchId } } } : {})
    };

    const [rows, total] = await Promise.all([
      this.prisma.company.findMany({
        where,
        orderBy: { createdAt: "desc" },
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

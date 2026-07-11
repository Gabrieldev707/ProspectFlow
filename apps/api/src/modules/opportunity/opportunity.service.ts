import { getPrisma, type Prisma } from "@prospectflow/database";
import {
  type ListOpportunitiesQuery,
  type OpportunityDTO,
  type PaginatedDTO,
  type UpdateOpportunityInput
} from "@prospectflow/shared";
import { NotFoundError } from "../../lib/errors.js";
import { paginate, skipTake } from "../../lib/pagination.js";
import {
  serializeAIAnalysis,
  serializeOpportunity,
  serializeWebsiteAnalysis
} from "../../lib/serializers.js";

const STATUS_LABELS: Record<string, string> = {
  NEW: "Nova",
  REVIEWED: "Analisada",
  CONTACT_READY: "Pronta para contato",
  CONTACTED: "Contatada",
  REPLIED: "Respondeu",
  MEETING: "Reunião",
  PROPOSAL: "Proposta",
  WON: "Ganha",
  LOST: "Perdida",
  ARCHIVED: "Arquivada"
};

export class OpportunityService {
  private get prisma() {
    return getPrisma();
  }

  async list(
    organizationId: string,
    query: ListOpportunitiesQuery
  ): Promise<PaginatedDTO<OpportunityDTO>> {
    const companyFilter: Prisma.CompanyWhereInput = {
      ...(query.search
        ? { name: { contains: query.search, mode: "insensitive" } }
        : {}),
      ...(query.city ? { city: { equals: query.city, mode: "insensitive" } } : {}),
      ...(query.state ? { state: { equals: query.state, mode: "insensitive" } } : {}),
      ...(query.niche
        ? { category: { contains: query.niche, mode: "insensitive" } }
        : {}),
      ...(query.hasWebsite === true ? { websiteUrl: { not: null } } : {}),
      ...(query.hasWebsite === false ? { websiteUrl: null } : {}),
      ...(query.hasPhone === true ? { phone: { not: null } } : {}),
      ...(query.hasPhone === false ? { phone: null } : {}),
      ...(query.hasEmail === true ? { email: { not: null } } : {}),
      ...(query.hasEmail === false ? { email: null } : {}),
      ...(query.searchId ? { searches: { some: { searchId: query.searchId } } } : {})
    };

    const scoreFilter: Prisma.IntFilter = {
      ...(query.minScore !== undefined ? { gte: query.minScore } : {}),
      ...(query.maxScore !== undefined ? { lte: query.maxScore } : {})
    };

    const where: Prisma.OpportunityWhereInput = {
      organizationId,
      ...(Object.keys(scoreFilter).length > 0 ? { score: scoreFilter } : {}),
      ...(query.priority ? { priority: query.priority } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.recommendedService
        ? { recommendedService: query.recommendedService }
        : {}),
      ...(query.favorite !== undefined ? { favorite: query.favorite } : {}),
      ...(Object.keys(companyFilter).length > 0 ? { company: companyFilter } : {})
    };

    const orderBy: Prisma.OpportunityOrderByWithRelationInput =
      query.sortBy === "name"
        ? { company: { name: query.sortOrder } }
        : query.sortBy === "createdAt"
          ? { createdAt: query.sortOrder }
          : { score: query.sortOrder };

    const [rows, total] = await Promise.all([
      this.prisma.opportunity.findMany({
        where,
        include: { company: true },
        orderBy,
        ...skipTake(query.page, query.perPage)
      }),
      this.prisma.opportunity.count({ where })
    ]);

    return paginate(
      rows.map(serializeOpportunity),
      total,
      query.page,
      query.perPage
    );
  }

  async getById(organizationId: string, opportunityId: string) {
    const opportunity = await this.prisma.opportunity.findFirst({
      where: { id: opportunityId, organizationId },
      include: {
        company: {
          include: {
            websiteAnalyses: { orderBy: { createdAt: "desc" }, take: 1 }
          }
        },
        aiAnalyses: { orderBy: { createdAt: "desc" }, take: 10 }
      }
    });

    if (!opportunity) {
      throw new NotFoundError("Oportunidade");
    }

    const latestWebsiteAnalysis = opportunity.company.websiteAnalyses[0];

    return {
      opportunity: serializeOpportunity(opportunity),
      websiteAnalysis: latestWebsiteAnalysis
        ? serializeWebsiteAnalysis(latestWebsiteAnalysis)
        : null,
      aiAnalyses: opportunity.aiAnalyses.map(serializeAIAnalysis)
    };
  }

  async update(
    organizationId: string,
    opportunityId: string,
    userId: string,
    input: UpdateOpportunityInput
  ): Promise<OpportunityDTO> {
    const opportunity = await this.prisma.opportunity.findFirst({
      where: { id: opportunityId, organizationId }
    });
    if (!opportunity) {
      throw new NotFoundError("Oportunidade");
    }

    const updated = await this.prisma.opportunity.update({
      where: { id: opportunity.id },
      data: {
        ...(input.status ? { status: input.status } : {}),
        ...(input.favorite !== undefined ? { favorite: input.favorite } : {}),
        ...(input.recommendedService
          ? { recommendedService: input.recommendedService }
          : {})
      },
      include: { company: true }
    });

    // Status changes are tracked in the activity timeline (spec section 8.7).
    if (input.status && input.status !== opportunity.status) {
      await this.prisma.cRMActivity.create({
        data: {
          organizationId,
          opportunityId: opportunity.id,
          userId,
          type: "STATUS_CHANGE",
          title: `Status alterado: ${STATUS_LABELS[opportunity.status] ?? opportunity.status} → ${STATUS_LABELS[input.status] ?? input.status}`,
          metadataJson: { from: opportunity.status, to: input.status }
        }
      });
    }

    return serializeOpportunity(updated);
  }

  async toggleFavorite(
    organizationId: string,
    opportunityId: string
  ): Promise<OpportunityDTO> {
    const opportunity = await this.prisma.opportunity.findFirst({
      where: { id: opportunityId, organizationId }
    });
    if (!opportunity) {
      throw new NotFoundError("Oportunidade");
    }

    const updated = await this.prisma.opportunity.update({
      where: { id: opportunity.id },
      data: { favorite: !opportunity.favorite },
      include: { company: true }
    });

    return serializeOpportunity(updated);
  }
}

export const opportunityService = new OpportunityService();

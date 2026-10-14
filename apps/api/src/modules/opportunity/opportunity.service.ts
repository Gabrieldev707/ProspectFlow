import { getPrisma, Prisma } from "@prospectflow/database";
import {
  type ListOpportunitiesQuery,
  type OpportunityDTO,
  type OpportunityListDTO,
  type UpdateOpportunityInput
} from "@prospectflow/shared";
import { NotFoundError } from "../../lib/errors.js";
import { paginate, skipTake } from "../../lib/pagination.js";
import { cityBranches, stripAccents, textSearchBranches } from "../../lib/text-search.js";
import {
  serializeAIAnalysis,
  serializeOpportunity,
  serializeWebsiteAnalysis
} from "../../lib/serializers.js";
import { opportunityStatusTransitionService } from "./opportunity-status-transition.service.js";

export class OpportunityService {
  private get prisma() {
    return getPrisma();
  }

  async list(
    organizationId: string,
    query: ListOpportunitiesQuery
  ): Promise<OpportunityListDTO> {
    const hasWebsite = query.withoutWebsite === true ? false : query.hasWebsite;
    const websiteCompanyIds =
      query.weakWebsite === true || query.websiteDown === true
        ? await this.companyIdsByWebsiteHealth(
            organizationId,
            query.weakWebsite === true,
            query.websiteDown === true
          )
        : null;
    const companyFilter: Prisma.CompanyWhereInput = {
      // Busca por nome cobre também o segmento e a cidade: quem digita
      // "odonto campina" espera resultado, não lista vazia.
      ...(query.search ? { OR: textSearchBranches(query.search) } : {}),
      // Cidade e bairro usavam `equals`: digitar "campina" não achava
      // "CAMPINA GRANDE", e qualquer palavra a mais zerava o resultado. O
      // `mode: insensitive` resolve só a caixa — a Receita grava sem acento
      // ("SOLANEA"), então o acento digitado também precisa ser tratado.
      ...(query.city ? { OR: cityBranches(query.city) } : {}),
      ...(query.district
        ? { district: { contains: stripAccents(query.district), mode: "insensitive" } }
        : {}),
      // UF tem dois caracteres — aqui exato é o certo.
      ...(query.state ? { state: { equals: query.state, mode: "insensitive" } } : {}),
      ...(query.category || query.niche
        ? {
            category: {
              contains: query.category ?? query.niche,
              mode: "insensitive"
            }
          }
        : {}),
      ...(hasWebsite === true ? { websiteUrl: { not: null } } : {}),
      ...(hasWebsite === false ? { websiteUrl: null } : {}),
      ...(query.hasPhone === true ? { phone: { not: null } } : {}),
      ...(query.hasPhone === false ? { phone: null } : {}),
      ...(query.hasWhatsapp === true ? { whatsapp: { not: null } } : {}),
      ...(query.hasWhatsapp === false ? { whatsapp: null } : {}),
      ...(query.hasInstagram === true ? { instagramUrl: { not: null } } : {}),
      ...(query.hasInstagram === false ? { instagramUrl: null } : {}),
      ...(query.hasEmail === true ? { email: { not: null } } : {}),
      ...(query.hasEmail === false ? { email: null } : {}),
      ...(query.minReviews !== undefined
        ? { reviewsCount: { gte: query.minReviews } }
        : {}),
      ...(query.searchId ? { searches: { some: { searchId: query.searchId } } } : {}),
      ...(websiteCompanyIds
        ? { id: { in: websiteCompanyIds } }
        : {})
    };

    const scoreFilter: Prisma.IntFilter = {
      ...(query.minScore !== undefined ? { gte: query.minScore } : {}),
      ...(query.maxScore !== undefined ? { lte: query.maxScore } : {})
    };

    const where: Prisma.OpportunityWhereInput = {
      organizationId,
      ...(Object.keys(scoreFilter).length > 0 ? { score: scoreFilter } : {}),
      ...(query.priority ? { priority: query.priority } : {}),
      ...(query.confidence ? { scoreConfidence: query.confidence } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.recommendedService
        ? { recommendedService: query.recommendedService }
        : {}),
      ...(query.favorite !== undefined ? { favorite: query.favorite } : {}),
      ...(query.lastActivityFrom || query.lastActivityTo
        ? {
            lastActivityAt: {
              ...(query.lastActivityFrom ? { gte: query.lastActivityFrom } : {}),
              ...(query.lastActivityTo ? { lte: query.lastActivityTo } : {})
            }
          }
        : {}),
      ...(query.noContactDays !== undefined
        ? {
            OR: [
              { lastContactAt: null },
              {
                lastContactAt: {
                  lte: new Date(Date.now() - query.noContactDays * 86_400_000)
                }
              }
            ]
          }
        : {}),
      ...(Object.keys(companyFilter).length > 0 ? { company: companyFilter } : {})
    };

    const orderBy: Prisma.OpportunityOrderByWithRelationInput =
      query.sortBy === "name"
        ? { company: { name: query.sortOrder } }
        : query.sortBy === "reviewsCount"
          ? { company: { reviewsCount: query.sortOrder } }
          : query.sortBy === "rating"
            ? { company: { rating: query.sortOrder } }
            : query.sortBy === "lastActivity"
              ? { lastActivityAt: { sort: query.sortOrder, nulls: "last" } }
              : query.sortBy === "inactivity"
                ? { lastContactAt: { sort: query.sortOrder, nulls: "first" } }
        : query.sortBy === "createdAt"
          ? { createdAt: query.sortOrder }
          : { score: query.sortOrder };

    // Agregados do conjunto inteiro que casa com os filtros. Cada contagem é o
    // `where` da lista + a condição do card, via AND para não sobrescrever um
    // filtro de score que o operador já tenha aplicado.
    const [rows, total, hotCount, noWebsiteCount, favoriteCount] = await Promise.all([
      this.prisma.opportunity.findMany({
        where,
        include: { company: true },
        orderBy,
        ...skipTake(query.page, query.perPage)
      }),
      this.prisma.opportunity.count({ where }),
      this.prisma.opportunity.count({ where: { AND: [where, { score: { gte: 75 } }] } }),
      this.prisma.opportunity.count({
        where: { AND: [where, { company: { websiteStatus: "NOT_FOUND_AFTER_SEARCH" } }] }
      }),
      this.prisma.opportunity.count({ where: { AND: [where, { favorite: true }] } })
    ]);

    return {
      ...paginate(
        rows.map(serializeOpportunity),
        total,
        query.page,
        query.perPage
      ),
      aggregates: { hotCount, noWebsiteCount, favoriteCount }
    };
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

    let statusResult: OpportunityDTO | null = null;
    if (input.status) {
      statusResult = await opportunityStatusTransitionService.transition(
        organizationId,
        opportunity.id,
        userId,
        {
          to: input.status,
          confirmed: input.statusConfirmed ?? false,
          note: input.statusNote,
          lossReason: input.lossReason
        }
      );
    }

    const hasOtherChanges =
      input.favorite !== undefined || input.recommendedService !== undefined;
    if (!hasOtherChanges) {
      if (statusResult) return statusResult;
      const unchanged = await this.prisma.opportunity.findUniqueOrThrow({
        where: { id: opportunity.id },
        include: { company: true }
      });
      return serializeOpportunity(unchanged);
    }

    const updated = await this.prisma.opportunity.update({
      where: { id: opportunity.id },
      data: {
        ...(input.favorite !== undefined ? { favorite: input.favorite } : {}),
        ...(input.recommendedService
          ? { recommendedService: input.recommendedService }
          : {})
      },
      include: { company: true }
    });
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

  private async companyIdsByWebsiteHealth(
    organizationId: string,
    weakWebsite: boolean,
    websiteDown: boolean
  ): Promise<string[]> {
    const conditions: Prisma.Sql[] = [];
    if (weakWebsite) {
      conditions.push(Prisma.sql`
        (latest."status" = 'COMPLETED' AND (
          latest."isOutdated" = true OR
          latest."seoScore" < 40 OR
          latest."performanceScore" < 50 OR
          latest."conversionScore" < 40
        ))
      `);
    }
    if (websiteDown) {
      conditions.push(Prisma.sql`latest."status" IN ('UNREACHABLE', 'FAILED')`);
    }

    const rows = await this.prisma.$queryRaw<Array<{ companyId: string }>>(
      Prisma.sql`
        WITH latest AS (
          SELECT DISTINCT ON (analysis."companyId")
            analysis."companyId",
            analysis."status",
            analysis."isOutdated",
            analysis."seoScore",
            analysis."performanceScore",
            analysis."conversionScore"
          FROM "website_analyses" AS analysis
          INNER JOIN "companies" AS company ON company."id" = analysis."companyId"
          WHERE company."organizationId" = ${organizationId}
          ORDER BY analysis."companyId", analysis."createdAt" DESC
        )
        SELECT latest."companyId"
        FROM latest
        WHERE ${Prisma.join(conditions, " OR ")}
      `
    );
    return rows.map((row) => row.companyId);
  }
}

export const opportunityService = new OpportunityService();

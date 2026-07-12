import { getPrisma, type Prisma } from "@prospectflow/database";
import {
  NICHE_INSIGHTS_MIN_SAMPLE,
  NICHE_SUGGESTIONS,
  type NicheInsightDTO,
  type NicheSuggestionDTO
} from "@prospectflow/shared";

/**
 * NicheInsightsService — aggregated opportunity metrics per niche.
 *
 * Only REAL searches count (spec section 9): dataSource GOOGLE_PLACES,
 * never demo/mock data. Rates come from what is stored in the database —
 * no invented market percentages.
 */
export class NicheInsightsService {
  private get prisma() {
    return getPrisma();
  }

  async listNiches(organizationId: string): Promise<NicheInsightDTO[]> {
    // Real data regardless of source (Google or Geoapify); demo/mock and
    // imported data never feed the insights.
    const realSearchFilter: Prisma.SearchWhereInput = {
      organizationId,
      dataSource: { in: ["GOOGLE_PLACES", "GEOAPIFY"] },
      isDemoData: false,
      status: "COMPLETED"
    };

    const niches = await this.prisma.search.groupBy({
      by: ["niche"],
      where: realSearchFilter,
      _count: { _all: true },
      _max: { collectedAt: true }
    });

    const insights = await Promise.all(
      niches.map((group) =>
        this.buildInsight(
          organizationId,
          group.niche,
          group._count._all,
          group._max.collectedAt
        )
      )
    );

    return insights.sort((a, b) => b.opportunityRate - a.opportunityRate);
  }

  async suggestions(organizationId: string): Promise<NicheSuggestionDTO[]> {
    const insights = await this.listNiches(organizationId);
    const byNiche = new Map(
      insights.map((insight) => [this.normalize(insight.niche), insight])
    );

    const suggestions: NicheSuggestionDTO[] = NICHE_SUGGESTIONS.map((niche) => ({
      niche,
      insight: byNiche.get(this.normalize(niche)) ?? null
    }));

    // Niches the org actually searched but that are not in the static list.
    for (const insight of insights) {
      const known = NICHE_SUGGESTIONS.some(
        (niche) => this.normalize(niche) === this.normalize(insight.niche)
      );
      if (!known) {
        suggestions.push({ niche: insight.niche, insight });
      }
    }

    return suggestions;
  }

  private async buildInsight(
    organizationId: string,
    niche: string,
    searchCount: number,
    lastAnalyzedAt: Date | null
  ): Promise<NicheInsightDTO> {
    // Companies reached through REAL completed searches of this niche.
    const companyFilter: Prisma.CompanyWhereInput = {
      organizationId,
      searches: {
        some: {
          search: {
            organizationId,
            niche,
            dataSource: { in: ["GOOGLE_PLACES", "GEOAPIFY"] },
            isDemoData: false,
            status: "COMPLETED"
          }
        }
      }
    };

    const opportunityFilter: Prisma.OpportunityWhereInput = {
      organizationId,
      company: companyFilter
    };

    const [
      totalCompanies,
      companiesWithoutWebsite,
      companiesWithWeakWebsite,
      contactableCompanies,
      highOpportunityCount,
      veryHighOpportunityCount,
      scoreAggregate
    ] = await Promise.all([
      this.prisma.company.count({ where: companyFilter }),
      this.prisma.company.count({
        where: { ...companyFilter, websiteUrl: null }
      }),
      this.prisma.company.count({
        where: {
          ...companyFilter,
          websiteUrl: { not: null },
          websiteAnalyses: {
            some: { OR: [{ isOutdated: true }, { seoScore: { lt: 40 } }] }
          }
        }
      }),
      this.prisma.company.count({
        where: {
          ...companyFilter,
          OR: [
            { phone: { not: null } },
            { whatsapp: { not: null } },
            { email: { not: null } }
          ]
        }
      }),
      this.prisma.opportunity.count({
        where: { ...opportunityFilter, priority: "HIGH" }
      }),
      this.prisma.opportunity.count({
        where: { ...opportunityFilter, priority: "VERY_HIGH" }
      }),
      this.prisma.opportunity.aggregate({
        where: opportunityFilter,
        _avg: { score: true }
      })
    ]);

    const opportunityRate =
      totalCompanies > 0
        ? (highOpportunityCount + veryHighOpportunityCount) / totalCompanies
        : 0;

    return {
      niche,
      totalCompanies,
      companiesWithoutWebsite,
      companiesWithWeakWebsite,
      highOpportunityCount,
      veryHighOpportunityCount,
      averageScore: Math.round(scoreAggregate._avg.score ?? 0),
      contactableCompanies,
      searchCount,
      lastAnalyzedAt: lastAnalyzedAt ? lastAnalyzedAt.toISOString() : null,
      opportunityRate: Number(opportunityRate.toFixed(4)),
      smallSample: totalCompanies < NICHE_INSIGHTS_MIN_SAMPLE
    };
  }

  private normalize(value: string): string {
    return value.trim().toLowerCase();
  }
}

export const nicheInsightsService = new NicheInsightsService();

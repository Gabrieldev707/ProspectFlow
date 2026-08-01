import { getPrisma } from "@prospectflow/database";
import {
  FUNNEL_STATUS_ORDER,
  type DashboardCitySliceDTO,
  type DashboardFunnelStageDTO,
  type DashboardServiceSliceDTO,
  type DashboardSummaryDTO,
  type RecommendedService
} from "@prospectflow/shared";
import { serializeActivity } from "../../lib/serializers.js";

export class DashboardService {
  private get prisma() {
    return getPrisma();
  }

  async summary(organizationId: string): Promise<DashboardSummaryDTO> {
    const [
      totalOpportunities,
      veryHighOpportunities,
      companiesWithoutWebsite,
      statusCounts,
      scoreAggregate,
      contacted,
      replied,
      meetings,
      proposals,
      totalProposalValue,
      wonValue,
      opportunitiesWithoutContact,
      overdueFollowUps
    ] = await Promise.all([
      this.prisma.opportunity.count({ where: { organizationId } }),
      this.prisma.opportunity.count({
        where: { organizationId, priority: "VERY_HIGH" }
      }),
      // "Sem site" no painel precisa significar AUSÊNCIA VERIFICADA, não
      // ausência de URL. Contar `websiteUrl: null` incluía as empresas em
      // UNKNOWN — aquelas que ninguém chegou a pesquisar, porque o orçamento
      // do Serper acabou. O número virava maior e mais bonito, e o operador
      // abordaria dizendo "vi que vocês não têm site" para quem tem.
      //
      // A mesma distinção já vale no scoring: UNKNOWN é sinal fraco,
      // NOT_FOUND_AFTER_SEARCH é a tese de venda.
      this.prisma.company.count({
        where: {
          organizationId,
          websiteStatus: "NOT_FOUND_AFTER_SEARCH",
          opportunities: { some: { organizationId } }
        }
      }),
      this.prisma.opportunity.groupBy({
        by: ["status"],
        where: { organizationId },
        _count: { _all: true }
      }),
      this.prisma.opportunity.aggregate({
        where: { organizationId },
        _avg: { score: true }
      }),
      this.prisma.opportunity.count({
        where: { organizationId, contactedAt: { not: null } }
      }),
      this.prisma.opportunity.count({
        where: { organizationId, repliedAt: { not: null } }
      }),
      this.prisma.opportunity.count({
        where: { organizationId, meetingAt: { not: null } }
      }),
      this.prisma.opportunity.count({
        where: { organizationId, proposalAt: { not: null } }
      }),
      this.prisma.proposal.aggregate({
        where: { organizationId, status: { notIn: ["CANCELLED"] } },
        _sum: { total: true }
      }),
      this.prisma.proposal.aggregate({
        where: { organizationId, status: "ACCEPTED" },
        _sum: { total: true }
      }),
      this.prisma.opportunity.count({
        where: {
          organizationId,
          lastContactAt: null,
          status: {
            notIn: ["WON", "LOST", "ARCHIVED"]
          }
        }
      }),
      this.prisma.cRMActivity.count({
        where: {
          organizationId,
          type: "FOLLOW_UP",
          scheduledAt: { lt: new Date() },
          completedAt: null
        }
      })
    ]);

    const byStatus = new Map(
      statusCounts.map((entry) => [entry.status, entry._count._all])
    );
    const countStatus = (status: string): number =>
      byStatus.get(status as never) ?? 0;
    const rate = (value: number, total: number): number | null =>
      total > 0 ? Math.round((value / total) * 1000) / 10 : null;

    return {
      totalOpportunities,
      newOpportunities: countStatus("NEW"),
      contactReady: countStatus("CONTACT_READY"),
      veryHighOpportunities,
      companiesWithoutWebsite,
      contacted,
      replied,
      meetings,
      proposals,
      won: countStatus("WON"),
      lost: countStatus("LOST"),
      responseRate: rate(replied, contacted),
      meetingRate: rate(meetings, replied),
      closingRate: rate(countStatus("WON"), proposals),
      totalProposalValue: Number(totalProposalValue._sum.total ?? 0),
      wonValue: Number(wonValue._sum.total ?? 0),
      opportunitiesWithoutContact,
      overdueFollowUps,
      averageScore: Math.round(scoreAggregate._avg.score ?? 0)
    };
  }

  async funnel(organizationId: string): Promise<DashboardFunnelStageDTO[]> {
    const counts = await this.prisma.opportunity.groupBy({
      by: ["status"],
      where: { organizationId },
      _count: { _all: true }
    });

    const byStatus = new Map(counts.map((entry) => [entry.status, entry._count._all]));

    return FUNNEL_STATUS_ORDER.map((status) => ({
      status,
      count: byStatus.get(status) ?? 0
    }));
  }

  async services(organizationId: string): Promise<DashboardServiceSliceDTO[]> {
    const counts = await this.prisma.opportunity.groupBy({
      by: ["recommendedService"],
      where: { organizationId },
      _count: { _all: true },
      orderBy: { _count: { recommendedService: "desc" } }
    });

    return counts.map((entry) => ({
      service: entry.recommendedService as RecommendedService,
      count: entry._count._all
    }));
  }

  async cities(organizationId: string): Promise<DashboardCitySliceDTO[]> {
    // Aggregate in the database — loading every opportunity into memory
    // truncates the ranking for large organizations.
    const groups = await this.prisma.company.groupBy({
      by: ["city"],
      where: { organizationId, opportunities: { some: { organizationId } } },
      _count: { _all: true }
    });

    return groups
      .map((group) => ({
        city: group.city ?? "Sem cidade",
        count: group._count._all
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
  }

  async recentActivities(organizationId: string) {
    const activities = await this.prisma.cRMActivity.findMany({
      where: { organizationId },
      include: {
        user: { select: { name: true } },
        opportunity: {
          select: { company: { select: { name: true } } }
        }
      },
      orderBy: { createdAt: "desc" },
      take: 20
    });

    return activities.map((activity) => ({
      ...serializeActivity(activity),
      companyName: activity.opportunity.company.name
    }));
  }
}

export const dashboardService = new DashboardService();

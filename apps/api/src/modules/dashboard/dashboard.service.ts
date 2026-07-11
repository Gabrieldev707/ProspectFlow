import { getPrisma } from "@prospectflow/database";
import {
  type DashboardCitySliceDTO,
  type DashboardFunnelStageDTO,
  type DashboardServiceSliceDTO,
  type DashboardSummaryDTO,
  type OpportunityStatus,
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
      scoreAggregate
    ] = await Promise.all([
      this.prisma.opportunity.count({ where: { organizationId } }),
      this.prisma.opportunity.count({
        where: { organizationId, priority: "VERY_HIGH" }
      }),
      this.prisma.company.count({
        where: { organizationId, websiteUrl: null }
      }),
      this.prisma.opportunity.groupBy({
        by: ["status"],
        where: { organizationId },
        _count: { _all: true }
      }),
      this.prisma.opportunity.aggregate({
        where: { organizationId },
        _avg: { score: true }
      })
    ]);

    const byStatus = new Map(
      statusCounts.map((entry) => [entry.status, entry._count._all])
    );
    const countFrom = (statuses: string[]): number =>
      statuses.reduce((sum, status) => sum + (byStatus.get(status as never) ?? 0), 0);

    return {
      totalOpportunities,
      veryHighOpportunities,
      companiesWithoutWebsite,
      contacted: countFrom(["CONTACTED", "REPLIED", "MEETING", "PROPOSAL", "WON", "LOST"]),
      replied: countFrom(["REPLIED", "MEETING", "PROPOSAL", "WON"]),
      meetings: countFrom(["MEETING", "PROPOSAL", "WON"]),
      proposals: countFrom(["PROPOSAL", "WON"]),
      won: countFrom(["WON"]),
      averageScore: Math.round(scoreAggregate._avg.score ?? 0)
    };
  }

  async funnel(organizationId: string): Promise<DashboardFunnelStageDTO[]> {
    const statusOrder: OpportunityStatus[] = [
      "NEW",
      "REVIEWED",
      "CONTACT_READY",
      "CONTACTED",
      "REPLIED",
      "MEETING",
      "PROPOSAL",
      "WON",
      "LOST"
    ];

    const counts = await this.prisma.opportunity.groupBy({
      by: ["status"],
      where: { organizationId },
      _count: { _all: true }
    });

    const byStatus = new Map(counts.map((entry) => [entry.status, entry._count._all]));

    return statusOrder.map((status) => ({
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
    const opportunities = await this.prisma.opportunity.findMany({
      where: { organizationId },
      select: { company: { select: { city: true } } },
      take: 10_000
    });

    const counter = new Map<string, number>();
    for (const item of opportunities) {
      const city = item.company.city ?? "Sem cidade";
      counter.set(city, (counter.get(city) ?? 0) + 1);
    }

    return [...counter.entries()]
      .map(([city, count]) => ({ city, count }))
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

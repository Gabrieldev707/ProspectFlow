import { getPrisma } from "@prospectflow/database";
import {
  buildInsights,
  type LearningInsights,
  type OutcomeRecord
} from "@prospectflow/shared";

/**
 * Alimenta o loop de aprendizado com o que já aconteceu de verdade.
 *
 * As etapas do funil são lidas dos TIMESTAMPS (`repliedAt`, `meetingAt`,
 * `wonAt`...), não do status atual. Um lead perdido depois da reunião ainda
 * conta como reunião realizada — o status sozinho apagaria essa informação.
 *
 * O volume aqui é de centenas ou poucos milhares de oportunidades (ferramenta
 * pessoal), então agregamos em memória: é mais simples, mais testável e mais
 * fácil de auditar que malabarismo de GROUP BY.
 */
export class OutcomeStatsService {
  private get prisma() {
    return getPrisma();
  }

  async insights(organizationId: string): Promise<LearningInsights> {
    const opportunities = await this.prisma.opportunity.findMany({
      where: { organizationId },
      select: {
        score: true,
        recommendedService: true,
        contactedAt: true,
        repliedAt: true,
        meetingAt: true,
        proposalAt: true,
        wonAt: true,
        lostAt: true,
        lostReason: true,
        company: { select: { category: true, websiteUrl: true } },
        // O canal que o Hermes escolheu — é o que queremos avaliar.
        hermesDecisions: {
          select: { recommendedChannel: true },
          orderBy: { createdAt: "asc" },
          take: 1
        },
        proposals: {
          select: { total: true, status: true },
          where: { status: "ACCEPTED" },
          take: 1
        }
      }
    });

    const records: OutcomeRecord[] = opportunities.map((opportunity) => ({
      score: opportunity.score,
      service: opportunity.recommendedService,
      segment: opportunity.company.category,
      channel: opportunity.hermesDecisions[0]?.recommendedChannel ?? null,
      hasWebsite: Boolean(opportunity.company.websiteUrl),
      contactedAt: opportunity.contactedAt,
      repliedAt: opportunity.repliedAt,
      meetingAt: opportunity.meetingAt,
      proposalAt: opportunity.proposalAt,
      wonAt: opportunity.wonAt,
      lostAt: opportunity.lostAt,
      lostReason: opportunity.lostReason,
      wonValue: opportunity.proposals[0]
        ? Number(opportunity.proposals[0].total)
        : null
    }));

    return buildInsights(records);
  }
}

export const outcomeStatsService = new OutcomeStatsService();

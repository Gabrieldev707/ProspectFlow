import { getPrisma, type Prisma } from "@prospectflow/database";
import {
  OpportunityStatus,
  type CRMActivityDTO,
  type CRMBoardColumnDTO,
  type CreateActivityInput,
  type ListActivitiesQuery,
  type PaginatedDTO,
  type UpdateActivityInput
} from "@prospectflow/shared";
import { NotFoundError } from "../../lib/errors.js";
import { paginate, skipTake } from "../../lib/pagination.js";
import { serializeActivity, serializeOpportunity } from "../../lib/serializers.js";

const BOARD_STATUSES: OpportunityStatus[] = [
  OpportunityStatus.NEW,
  OpportunityStatus.REVIEWED,
  OpportunityStatus.CONTACT_READY,
  OpportunityStatus.CONTACTED,
  OpportunityStatus.REPLIED,
  OpportunityStatus.MEETING,
  OpportunityStatus.PROPOSAL,
  OpportunityStatus.WON,
  OpportunityStatus.LOST
];

const BOARD_COLUMN_LIMIT = 50;

export class CRMService {
  private get prisma() {
    return getPrisma();
  }

  async getBoard(organizationId: string): Promise<CRMBoardColumnDTO[]> {
    const [rows, counts] = await Promise.all([
      this.prisma.opportunity.findMany({
        where: { organizationId, status: { in: BOARD_STATUSES } },
        include: { company: true },
        orderBy: { score: "desc" }
      }),
      this.prisma.opportunity.groupBy({
        by: ["status"],
        where: { organizationId },
        _count: { _all: true }
      })
    ]);

    const countByStatus = new Map(
      counts.map((entry) => [entry.status as OpportunityStatus, entry._count._all])
    );

    return BOARD_STATUSES.map((status) => ({
      status,
      total: countByStatus.get(status) ?? 0,
      opportunities: rows
        .filter((row) => row.status === status)
        .slice(0, BOARD_COLUMN_LIMIT)
        .map(serializeOpportunity)
    }));
  }

  async createActivity(
    organizationId: string,
    userId: string,
    input: CreateActivityInput
  ): Promise<CRMActivityDTO> {
    const opportunity = await this.prisma.opportunity.findFirst({
      where: { id: input.opportunityId, organizationId },
      select: { id: true }
    });
    if (!opportunity) {
      throw new NotFoundError("Oportunidade");
    }

    const activity = await this.prisma.cRMActivity.create({
      data: {
        organizationId,
        opportunityId: input.opportunityId,
        userId,
        type: input.type,
        title: input.title,
        description: input.description ?? null,
        scheduledAt: input.scheduledAt ?? null
      },
      include: { user: { select: { name: true } } }
    });

    return serializeActivity(activity);
  }

  async listActivities(
    organizationId: string,
    query: ListActivitiesQuery
  ): Promise<PaginatedDTO<CRMActivityDTO>> {
    const where: Prisma.CRMActivityWhereInput = {
      organizationId,
      ...(query.opportunityId ? { opportunityId: query.opportunityId } : {}),
      ...(query.type ? { type: query.type } : {})
    };

    const [rows, total] = await Promise.all([
      this.prisma.cRMActivity.findMany({
        where,
        include: { user: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
        ...skipTake(query.page, query.perPage)
      }),
      this.prisma.cRMActivity.count({ where })
    ]);

    return paginate(rows.map(serializeActivity), total, query.page, query.perPage);
  }

  async updateActivity(
    organizationId: string,
    activityId: string,
    input: UpdateActivityInput
  ): Promise<CRMActivityDTO> {
    const existing = await this.prisma.cRMActivity.findFirst({
      where: { id: activityId, organizationId },
      select: { id: true }
    });
    if (!existing) {
      throw new NotFoundError("Atividade");
    }

    const activity = await this.prisma.cRMActivity.update({
      where: { id: existing.id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.scheduledAt !== undefined ? { scheduledAt: input.scheduledAt } : {}),
        ...(input.completedAt !== undefined ? { completedAt: input.completedAt } : {})
      },
      include: { user: { select: { name: true } } }
    });

    return serializeActivity(activity);
  }
}

export const crmService = new CRMService();

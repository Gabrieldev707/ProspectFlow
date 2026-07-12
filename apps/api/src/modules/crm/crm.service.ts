import { getPrisma, type Prisma } from "@prospectflow/database";
import {
  FUNNEL_STATUS_ORDER,
  type CRMActivityDTO,
  type CRMBoardColumnDTO,
  type CreateActivityInput,
  type ListActivitiesQuery,
  type OpportunityStatus,
  type PaginatedDTO,
  type UpdateActivityInput
} from "@prospectflow/shared";
import { NotFoundError, ValidationError } from "../../lib/errors.js";
import { paginate, skipTake } from "../../lib/pagination.js";
import { serializeActivity, serializeOpportunity } from "../../lib/serializers.js";

const BOARD_COLUMN_LIMIT = 50;
const CONTACT_ACTIVITY_TYPES = new Set([
  "CALL",
  "WHATSAPP",
  "EMAIL",
  "INSTAGRAM",
  "LINKEDIN",
  "MEETING"
]);

export class CRMService {
  private get prisma() {
    return getPrisma();
  }

  async getBoard(organizationId: string): Promise<CRMBoardColumnDTO[]> {
    // One limited query per column: the 50-row cut happens in the database
    // instead of loading every opportunity (plus company join) into memory.
    const [counts, ...columns] = await Promise.all([
      this.prisma.opportunity.groupBy({
        by: ["status"],
        where: { organizationId },
        _count: { _all: true }
      }),
      ...FUNNEL_STATUS_ORDER.map((status) =>
        this.prisma.opportunity.findMany({
          where: { organizationId, status },
          include: { company: true },
          orderBy: { score: "desc" },
          take: BOARD_COLUMN_LIMIT
        })
      )
    ]);

    const countByStatus = new Map(
      counts.map((entry) => [entry.status as OpportunityStatus, entry._count._all])
    );

    return FUNNEL_STATUS_ORDER.map((status, index) => ({
      status,
      total: countByStatus.get(status) ?? 0,
      opportunities: (columns[index] ?? []).map(serializeOpportunity)
    }));
  }

  async createActivity(
    organizationId: string,
    userId: string,
    input: CreateActivityInput
  ): Promise<CRMActivityDTO> {
    if (input.type === "STATUS_CHANGE") {
      throw new ValidationError(
        "Mudanças de status só podem ser registradas pelo fluxo de transição"
      );
    }
    const opportunity = await this.prisma.opportunity.findFirst({
      where: { id: input.opportunityId, organizationId },
      select: { id: true }
    });
    if (!opportunity) {
      throw new NotFoundError("Oportunidade");
    }

    const now = new Date();
    const representsContact =
      CONTACT_ACTIVITY_TYPES.has(input.type) &&
      (!input.scheduledAt || input.scheduledAt <= now);
    const activity = await this.prisma.$transaction(async (transaction) => {
      const created = await transaction.cRMActivity.create({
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
      await transaction.opportunity.update({
        where: { id: opportunity.id },
        data: {
          lastActivityAt: now,
          ...(representsContact ? { lastContactAt: now } : {})
        }
      });
      return created;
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
      select: { id: true, opportunityId: true, type: true, completedAt: true }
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

    if (
      input.completedAt &&
      !existing.completedAt &&
      CONTACT_ACTIVITY_TYPES.has(existing.type)
    ) {
      await this.prisma.opportunity.update({
        where: { id: existing.opportunityId },
        data: {
          lastActivityAt: input.completedAt,
          lastContactAt: input.completedAt
        }
      });
    }

    return serializeActivity(activity);
  }
}

export const crmService = new CRMService();

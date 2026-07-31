import { type FastifyInstance } from "fastify";
import { type ZodTypeProvider } from "fastify-type-provider-zod";
import { getPrisma } from "@prospectflow/database";
import {
  listCreditTransactionsQuerySchema,
  type CreditsSummaryDTO,
  type PlanType
} from "@prospectflow/shared";
import { authenticate, requireAuth } from "../../lib/authenticate.js";
import { NotFoundError } from "../../lib/errors.js";
import { paginate, skipTake } from "../../lib/pagination.js";
import { serializeCreditTransaction } from "../../lib/serializers.js";

export async function creditsRoutes(app: FastifyInstance): Promise<void> {
  const router = app.withTypeProvider<ZodTypeProvider>();

  router.addHook("preHandler", authenticate);

  router.get(
    "/",
    { schema: { tags: ["credits"], summary: "Saldo de créditos da organização" } },
    async (request): Promise<CreditsSummaryDTO> => {
      const auth = requireAuth(request);
      const org = await getPrisma().organization.findUnique({
        where: { id: auth.organizationId },
        select: { credits: true, plan: true }
      });
      if (!org) {
        throw new NotFoundError("Organização");
      }
      return { credits: org.credits, plan: org.plan as PlanType };
    }
  );

  router.get(
    "/transactions",
    {
      schema: {
        tags: ["credits"],
        summary: "Extrato de créditos",
        querystring: listCreditTransactionsQuerySchema
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      const prisma = getPrisma();
      const where = {
        organizationId: auth.organizationId,
        ...(request.query.type ? { type: request.query.type } : {})
      };

      const [rows, total] = await Promise.all([
        prisma.creditTransaction.findMany({
          where,
          orderBy: { createdAt: "desc" },
          ...skipTake(request.query.page, request.query.perPage)
        }),
        prisma.creditTransaction.count({ where })
      ]);

      return paginate(
        rows.map(serializeCreditTransaction),
        total,
        request.query.page,
        request.query.perPage
      );
    }
  );
}

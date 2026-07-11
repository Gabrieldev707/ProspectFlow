import { type FastifyInstance } from "fastify";
import { type ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  createActivitySchema,
  listActivitiesQuerySchema,
  updateActivitySchema
} from "@prospectflow/shared";
import { authenticate, requireAuth } from "../../lib/authenticate.js";
import { crmService } from "./crm.service.js";

const activityParamsSchema = z.object({ id: z.string().min(1) });

export async function crmRoutes(app: FastifyInstance): Promise<void> {
  const router = app.withTypeProvider<ZodTypeProvider>();

  router.addHook("preHandler", authenticate);

  router.get(
    "/board",
    {
      schema: {
        tags: ["crm"],
        summary: "Retorna o funil kanban de oportunidades"
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      return crmService.getBoard(auth.organizationId);
    }
  );

  router.post(
    "/activities",
    {
      schema: {
        tags: ["crm"],
        summary: "Cria uma atividade (nota, tarefa, contato)",
        body: createActivitySchema
      }
    },
    async (request, reply) => {
      const auth = requireAuth(request);
      const activity = await crmService.createActivity(
        auth.organizationId,
        auth.userId,
        request.body
      );
      return reply.code(201).send(activity);
    }
  );

  router.get(
    "/activities",
    {
      schema: {
        tags: ["crm"],
        summary: "Lista atividades",
        querystring: listActivitiesQuerySchema
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      return crmService.listActivities(auth.organizationId, request.query);
    }
  );

  router.patch(
    "/activities/:id",
    {
      schema: {
        tags: ["crm"],
        summary: "Atualiza uma atividade",
        params: activityParamsSchema,
        body: updateActivitySchema
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      return crmService.updateActivity(
        auth.organizationId,
        request.params.id,
        request.body
      );
    }
  );
}

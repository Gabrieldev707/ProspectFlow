import { type FastifyInstance } from "fastify";
import { type ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  generateFollowUpSchema,
  generateMessageSchema,
  listOpportunitiesQuerySchema,
  transitionOpportunitySchema,
  updateOpportunitySchema
} from "@prospectflow/shared";
import { authenticate, requireAuth } from "../../lib/authenticate.js";
import { aiAnalysisService } from "../ai/ai.service.js";
import { opportunityService } from "./opportunity.service.js";
import { opportunityStatusTransitionService } from "./opportunity-status-transition.service.js";

const opportunityParamsSchema = z.object({ id: z.string().min(1) });

export async function opportunityRoutes(app: FastifyInstance): Promise<void> {
  const router = app.withTypeProvider<ZodTypeProvider>();

  router.addHook("preHandler", authenticate);

  router.get(
    "/",
    {
      schema: {
        tags: ["opportunities"],
        summary: "Lista oportunidades com filtros",
        querystring: listOpportunitiesQuerySchema
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      return opportunityService.list(auth.organizationId, request.query);
    }
  );

  router.get(
    "/:id",
    {
      schema: {
        tags: ["opportunities"],
        summary: "Detalha uma oportunidade com análises",
        params: opportunityParamsSchema
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      return opportunityService.getById(auth.organizationId, request.params.id);
    }
  );

  router.patch(
    "/:id",
    {
      schema: {
        tags: ["opportunities"],
        summary: "Atualiza status, favorito ou serviço recomendado",
        params: opportunityParamsSchema,
        body: updateOpportunitySchema
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      return opportunityService.update(
        auth.organizationId,
        request.params.id,
        auth.userId,
        request.body
      );
    }
  );

  router.get(
    "/:id/transitions",
    {
      schema: {
        tags: ["opportunities", "crm"],
        summary: "Lista as próximas transições válidas da oportunidade",
        params: opportunityParamsSchema
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      return opportunityStatusTransitionService.options(
        auth.organizationId,
        request.params.id
      );
    }
  );

  router.post(
    "/:id/status",
    {
      schema: {
        tags: ["opportunities", "crm"],
        summary: "Move a oportunidade usando as regras do funil",
        params: opportunityParamsSchema,
        body: transitionOpportunitySchema
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      return opportunityStatusTransitionService.transition(
        auth.organizationId,
        request.params.id,
        auth.userId,
        request.body
      );
    }
  );

  router.post(
    "/:id/favorite",
    {
      schema: {
        tags: ["opportunities"],
        summary: "Alterna o favorito da oportunidade",
        params: opportunityParamsSchema
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      return opportunityService.toggleFavorite(auth.organizationId, request.params.id);
    }
  );

  router.post(
    "/:id/generate-analysis",
    {
      schema: {
        tags: ["opportunities", "ai"],
        summary: "Gera diagnóstico comercial com IA (3 créditos)",
        params: opportunityParamsSchema
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      return aiAnalysisService.generateDiagnosis(
        auth.organizationId,
        auth.userId,
        request.params.id
      );
    }
  );

  router.post(
    "/:id/generate-message",
    {
      schema: {
        tags: ["opportunities", "ai"],
        summary: "Gera mensagem comercial com IA (1 crédito)",
        params: opportunityParamsSchema,
        body: generateMessageSchema
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      return aiAnalysisService.generateMessage(
        auth.organizationId,
        auth.userId,
        request.params.id,
        request.body.channel,
        request.body.tone
      );
    }
  );

  router.post(
    "/:id/generate-follow-up",
    {
      schema: {
        tags: ["opportunities", "ai"],
        summary: "Gera follow-up com IA (1 crédito)",
        params: opportunityParamsSchema,
        body: generateFollowUpSchema
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      return aiAnalysisService.generateFollowUp(
        auth.organizationId,
        request.params.id,
        request.body.channel
      );
    }
  );
}

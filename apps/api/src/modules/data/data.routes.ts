import { type FastifyInstance } from "fastify";
import { type ZodTypeProvider } from "fastify-type-provider-zod";
import {
  dataDiscoverSchema,
  dataEnrichSchema,
  evidenceIdParamsSchema,
  evidenceParamsSchema,
  listEvidenceQuerySchema,
  marketRadarResultsQuerySchema,
  marketRadarJobParamsSchema,
  marketRadarRunParamsSchema,
  marketRadarScanSchema,
  rejectEvidenceSchema
} from "@prospectflow/shared";
import { authenticate, requireAuth } from "../../lib/authenticate.js";
import { dataService } from "./data.service.js";

const routeRateLimit = { max: 20, timeWindow: "1 minute" };
const radarPollingRateLimit = { max: 60, timeWindow: "1 minute" };

export async function dataRoutes(app: FastifyInstance): Promise<void> {
  const router = app.withTypeProvider<ZodTypeProvider>();
  router.addHook("preHandler", authenticate);

  router.post(
    "/discover",
    {
      config: { rateLimit: routeRateLimit },
      schema: {
        tags: ["data-engine"],
        summary: "Inicia descoberta assíncrona de empresas",
        security: [{ bearerAuth: [] }],
        body: dataDiscoverSchema
      }
    },
    async (request, reply) => {
      const auth = requireAuth(request);
      const search = await dataService.discover(
        auth.organizationId,
        auth.userId,
        request.body
      );
      return reply.code(202).send({ search });
    }
  );

  router.get(
    "/market-radar/results",
    {
      config: { rateLimit: radarPollingRateLimit },
      schema: {
        tags: ["data-engine"],
        summary: "Lista os resultados mais recentes do radar local",
        security: [{ bearerAuth: [] }],
        querystring: marketRadarResultsQuerySchema
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      return dataService.listMarketOpportunities(auth.organizationId, request.query);
    }
  );

  router.post(
    "/enrich",
    {
      config: { rateLimit: routeRateLimit },
      schema: {
        tags: ["data-engine"],
        summary: "Enfileira enriquecimento de uma empresa",
        security: [{ bearerAuth: [] }],
        body: dataEnrichSchema
      }
    },
    async (request, reply) => {
      const auth = requireAuth(request);
      const result = await dataService.enrich(
        auth.organizationId,
        request.body.companyId
      );
      return reply.code(202).send(result);
    }
  );

  router.get(
    "/evidence/:companyId",
    {
      config: { rateLimit: routeRateLimit },
      schema: {
        tags: ["data-engine"],
        summary: "Lista evidências auditáveis de uma empresa",
        security: [{ bearerAuth: [] }],
        params: evidenceParamsSchema,
        querystring: listEvidenceQuerySchema
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      return dataService.listEvidence(
        auth.organizationId,
        request.params.companyId,
        request.query
      );
    }
  );

  router.post(
    "/evidence/:evidenceId/reject",
    {
      config: { rateLimit: routeRateLimit },
      schema: {
        tags: ["data-engine"],
        summary: "Rejeita uma evidência e restaura o melhor fallback",
        security: [{ bearerAuth: [] }],
        params: evidenceIdParamsSchema,
        body: rejectEvidenceSchema
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      return dataService.rejectEvidence(
        auth.organizationId,
        auth.userId,
        request.params.evidenceId,
        request.body
      );
    }
  );

  router.post(
    "/market-radar/scan",
    {
      config: { rateLimit: routeRateLimit },
      schema: {
        tags: ["data-engine"],
        summary: "Enfileira uma varredura superficial do radar local",
        security: [{ bearerAuth: [] }],
        body: marketRadarScanSchema
      }
    },
    async (request, reply) => {
      const auth = requireAuth(request);
      const result = await dataService.scanMarket(
        auth.organizationId,
        auth.userId,
        request.body
      );
      return reply.code(202).send(result);
    }
  );

  router.get(
    "/market-radar/jobs/:jobId",
    {
      config: { rateLimit: radarPollingRateLimit },
      schema: {
        tags: ["data-engine"],
        summary: "Consulta o progresso de uma execução do radar local",
        security: [{ bearerAuth: [] }],
        params: marketRadarJobParamsSchema
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      return dataService.getMarketScanStatus(auth.organizationId, request.params.jobId);
    }
  );

  router.get(
    "/market-radar/runs/:runToken/companies",
    {
      config: { rateLimit: radarPollingRateLimit },
      schema: {
        tags: ["data-engine"],
        summary: "Lista apenas as empresas da execução atual do Radar",
        security: [{ bearerAuth: [] }],
        params: marketRadarRunParamsSchema
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      return dataService.listMarketRunCompanies(
        auth.organizationId,
        request.params.runToken
      );
    }
  );

  router.delete(
    "/market-radar/history",
    {
      config: { rateLimit: routeRateLimit },
      schema: {
        tags: ["data-engine"],
        summary: "Remove histórico, KPIs e dados de demonstração do Radar",
        security: [{ bearerAuth: [] }]
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      return dataService.clearMarketRadarHistory(auth.organizationId);
    }
  );
}

import { type FastifyInstance } from "fastify";
import { type ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { listCompaniesQuerySchema } from "@prospectflow/shared";
import { authenticate, requireAuth } from "../../lib/authenticate.js";
import { companyService } from "./company.service.js";

const companyParamsSchema = z.object({ id: z.string().min(1) });

export async function companyRoutes(app: FastifyInstance): Promise<void> {
  const router = app.withTypeProvider<ZodTypeProvider>();

  router.addHook("preHandler", authenticate);

  router.get(
    "/",
    {
      schema: {
        tags: ["companies"],
        summary: "Lista empresas da organização",
        querystring: listCompaniesQuerySchema
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      return companyService.list(auth.organizationId, request.query);
    }
  );

  router.get(
    "/:id",
    {
      schema: {
        tags: ["companies"],
        summary: "Detalha uma empresa com análise de site, oportunidade e contatos",
        params: companyParamsSchema
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      return companyService.getById(auth.organizationId, request.params.id);
    }
  );

  router.post(
    "/:id/analyze-website",
    {
      schema: {
        tags: ["companies"],
        summary: "Reanalisa o site da empresa (consome 1 crédito no processamento)",
        params: companyParamsSchema
      }
    },
    async (request, reply) => {
      const auth = requireAuth(request);
      const result = await companyService.requestWebsiteAnalysis(
        auth.organizationId,
        request.params.id
      );
      return reply.code(202).send(result);
    }
  );

  router.post(
    "/:id/enrich",
    {
      schema: {
        tags: ["companies"],
        summary: "Reenriquece os dados da empresa (consome 1 crédito no processamento)",
        params: companyParamsSchema
      }
    },
    async (request, reply) => {
      const auth = requireAuth(request);
      const result = await companyService.requestEnrichment(
        auth.organizationId,
        request.params.id
      );
      return reply.code(202).send(result);
    }
  );
}

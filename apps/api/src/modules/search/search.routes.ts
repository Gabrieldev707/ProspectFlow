import { type FastifyInstance } from "fastify";
import { type ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { createSearchSchema, listSearchesQuerySchema } from "@prospectflow/shared";
import { authenticate, requireAuth } from "../../lib/authenticate.js";
import { searchService } from "./search.service.js";

const searchParamsSchema = z.object({ id: z.string().min(1) });

export async function searchRoutes(app: FastifyInstance): Promise<void> {
  const router = app.withTypeProvider<ZodTypeProvider>();

  router.addHook("preHandler", authenticate);

  router.post(
    "/",
    {
      schema: {
        tags: ["searches"],
        summary: "Cria uma pesquisa (consome 1 crédito)",
        body: createSearchSchema
      }
    },
    async (request, reply) => {
      const auth = requireAuth(request);
      const search = await searchService.create(
        auth.organizationId,
        auth.userId,
        request.body
      );
      return reply.code(201).send(search);
    }
  );

  router.get(
    "/",
    {
      schema: {
        tags: ["searches"],
        summary: "Lista pesquisas da organização",
        querystring: listSearchesQuerySchema
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      return searchService.list(auth.organizationId, request.query);
    }
  );

  router.get(
    "/:id",
    {
      schema: {
        tags: ["searches"],
        summary: "Detalha uma pesquisa",
        params: searchParamsSchema
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      return searchService.getById(auth.organizationId, request.params.id);
    }
  );

  router.post(
    "/:id/run",
    {
      schema: {
        tags: ["searches"],
        summary: "Coloca a pesquisa na fila de coleta",
        params: searchParamsSchema
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      return searchService.run(auth.organizationId, request.params.id);
    }
  );

  router.post(
    "/:id/cancel",
    {
      schema: {
        tags: ["searches"],
        summary: "Cancela uma pesquisa em execução",
        params: searchParamsSchema
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      return searchService.cancel(auth.organizationId, request.params.id);
    }
  );

  router.post(
    "/:id/retry",
    {
      schema: {
        tags: ["searches"],
        summary: "Reprocessa uma pesquisa com falha",
        params: searchParamsSchema
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      return searchService.retry(auth.organizationId, request.params.id);
    }
  );

  router.delete(
    "/:id",
    {
      schema: {
        tags: ["searches"],
        summary: "Exclui uma pesquisa e seus dados exclusivos",
        params: searchParamsSchema
      }
    },
    async (request, reply) => {
      const auth = requireAuth(request);
      const result = await searchService.delete(auth.organizationId, request.params.id);
      return reply.code(200).send(result);
    }
  );
}

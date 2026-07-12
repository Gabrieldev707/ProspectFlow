import { type FastifyInstance } from "fastify";
import { type ZodTypeProvider } from "fastify-type-provider-zod";
import { authenticate, requireAuth } from "../../lib/authenticate.js";
import { nicheInsightsService } from "./insights.service.js";

export async function insightsRoutes(app: FastifyInstance): Promise<void> {
  const router = app.withTypeProvider<ZodTypeProvider>();

  router.addHook("preHandler", authenticate);

  router.get(
    "/niches",
    {
      schema: {
        tags: ["insights"],
        summary: "Métricas de oportunidade por nicho (somente pesquisas reais)"
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      return nicheInsightsService.listNiches(auth.organizationId);
    }
  );

  router.get(
    "/niches/suggestions",
    {
      schema: {
        tags: ["insights"],
        summary: "Sugestões de segmentos com métricas quando disponíveis"
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      return nicheInsightsService.suggestions(auth.organizationId);
    }
  );
}

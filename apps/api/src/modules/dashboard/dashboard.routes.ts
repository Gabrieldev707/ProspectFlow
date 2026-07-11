import { type FastifyInstance } from "fastify";
import { type ZodTypeProvider } from "fastify-type-provider-zod";
import { authenticate, requireAuth } from "../../lib/authenticate.js";
import { dashboardService } from "./dashboard.service.js";

export async function dashboardRoutes(app: FastifyInstance): Promise<void> {
  const router = app.withTypeProvider<ZodTypeProvider>();

  router.addHook("preHandler", authenticate);

  router.get(
    "/summary",
    { schema: { tags: ["dashboard"], summary: "Indicadores gerais" } },
    async (request) => {
      const auth = requireAuth(request);
      return dashboardService.summary(auth.organizationId);
    }
  );

  router.get(
    "/funnel",
    { schema: { tags: ["dashboard"], summary: "Funil de vendas" } },
    async (request) => {
      const auth = requireAuth(request);
      return dashboardService.funnel(auth.organizationId);
    }
  );

  router.get(
    "/services",
    { schema: { tags: ["dashboard"], summary: "Oportunidades por serviço" } },
    async (request) => {
      const auth = requireAuth(request);
      return dashboardService.services(auth.organizationId);
    }
  );

  router.get(
    "/cities",
    { schema: { tags: ["dashboard"], summary: "Oportunidades por cidade" } },
    async (request) => {
      const auth = requireAuth(request);
      return dashboardService.cities(auth.organizationId);
    }
  );

  router.get(
    "/recent-activities",
    { schema: { tags: ["dashboard"], summary: "Atividades recentes" } },
    async (request) => {
      const auth = requireAuth(request);
      return dashboardService.recentActivities(auth.organizationId);
    }
  );
}

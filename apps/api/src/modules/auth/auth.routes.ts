import { type FastifyInstance } from "fastify";
import { type ZodTypeProvider } from "fastify-type-provider-zod";
import { loginSchema, refreshSchema, registerSchema } from "@prospectflow/shared";
import { authenticate, requireAuth } from "../../lib/authenticate.js";
import { authService } from "./auth.service.js";

export async function authRoutes(app: FastifyInstance): Promise<void> {
  const router = app.withTypeProvider<ZodTypeProvider>();

  router.post(
    "/register",
    {
      schema: {
        tags: ["auth"],
        summary: "Cria uma conta e a organização inicial",
        body: registerSchema
      },
      config: { rateLimit: { max: 10, timeWindow: "1 minute" } }
    },
    async (request, reply) => {
      const result = await authService.register(request.body);
      return reply.code(201).send(result);
    }
  );

  router.post(
    "/login",
    {
      schema: {
        tags: ["auth"],
        summary: "Autentica um usuário",
        body: loginSchema
      },
      config: { rateLimit: { max: 15, timeWindow: "1 minute" } }
    },
    async (request) => {
      return authService.login(request.body);
    }
  );

  router.post(
    "/refresh",
    {
      schema: {
        tags: ["auth"],
        summary: "Renova o par de tokens usando um refresh token válido",
        body: refreshSchema
      },
      config: { rateLimit: { max: 30, timeWindow: "1 minute" } }
    },
    async (request) => {
      return authService.refresh(request.body.refreshToken);
    }
  );

  router.post(
    "/logout",
    {
      schema: {
        tags: ["auth"],
        summary: "Revoga o refresh token informado",
        body: refreshSchema
      }
    },
    async (request, reply) => {
      await authService.logout(request.body.refreshToken);
      return reply.code(204).send();
    }
  );

  router.get(
    "/me",
    {
      preHandler: [authenticate],
      schema: {
        tags: ["auth"],
        summary: "Retorna o usuário autenticado e sua organização"
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      return authService.me(auth.userId, auth.organizationId);
    }
  );
}

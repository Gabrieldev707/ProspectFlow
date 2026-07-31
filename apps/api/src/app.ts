import crypto from "node:crypto";
import fastify, { LogController, type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import {
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler
} from "fastify-type-provider-zod";
import { ZodError } from "zod";
import { loadEnv, type Env } from "@prospectflow/config";
import { API_PREFIX } from "@prospectflow/shared";
import { AppError } from "./lib/errors.js";
import { authRoutes } from "./modules/auth/auth.routes.js";
import { companyRoutes } from "./modules/company/company.routes.js";
import { creditsRoutes } from "./modules/credits/credits.routes.js";
import { crmRoutes } from "./modules/crm/crm.routes.js";
import { dashboardRoutes } from "./modules/dashboard/dashboard.routes.js";
import { dataRoutes } from "./modules/data/data.routes.js";
import { insightsRoutes } from "./modules/insights/insights.routes.js";
import { hermesRoutes } from "./modules/hermes/hermes.routes.js";
import { opportunityRoutes } from "./modules/opportunity/opportunity.routes.js";
import { quoteRoutes } from "./modules/quote/quote.routes.js";
import { proposalRoutes } from "./modules/proposal/proposal.routes.js";
import { searchRoutes } from "./modules/search/search.routes.js";
import { settingsRoutes } from "./modules/settings/settings.routes.js";

export async function buildApp(env: Env = loadEnv()): Promise<FastifyInstance> {
  const app = fastify({
    logger: {
      level: env.NODE_ENV === "test" ? "silent" : "info",
      ...(env.NODE_ENV === "development"
        ? {
            transport: {
              target: "pino-pretty",
              options: { translateTime: "HH:MM:ss", ignore: "pid,hostname" }
            }
          }
        : {}),
      redact: ["req.headers.authorization", "*.password", "*.passwordHash"]
    },
    genReqId: () => crypto.randomUUID(),
    logController: new LogController({ disableRequestLogging: true })
  });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  // Structured request logging (spec section 24).
  app.addHook("onResponse", (request, reply, done) => {
    request.log.info(
      {
        requestId: request.id,
        userId: request.auth?.userId ?? null,
        organizationId: request.auth?.organizationId ?? null,
        route: `${request.method} ${request.routeOptions.url ?? request.url}`,
        statusCode: reply.statusCode,
        duration: Math.round(reply.elapsedTime)
      },
      "request completed"
    );
    done();
  });

  await app.register(helmet, {
    contentSecurityPolicy: false // swagger-ui needs inline scripts
  });

  await app.register(cors, {
    origin: env.CORS_ORIGIN.split(",").map((origin) => origin.trim()),
    credentials: true
  });

  await app.register(rateLimit, {
    max: 300,
    timeWindow: "1 minute"
  });

  await app.register(swagger, {
    openapi: {
      info: {
        title: "ProspectFlow API",
        description:
          "API de prospecção comercial: descoberta de empresas, análise de presença digital, oportunidades e CRM.",
        version: "0.1.0"
      },
      components: {
        securitySchemes: {
          bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" }
        }
      }
    },
    transform: jsonSchemaTransform
  });

  await app.register(swaggerUi, { routePrefix: "/docs" });

  app.setErrorHandler((error, request, reply) => {
    const requestId = request.id;

    if (error instanceof AppError) {
      return reply.status(error.statusCode).send({
        statusCode: error.statusCode,
        error: error.code,
        message: error.message,
        requestId
      });
    }

    if (error instanceof ZodError) {
      return reply.status(400).send({
        statusCode: 400,
        error: "VALIDATION_ERROR",
        message: error.issues
          .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
          .join("; "),
        requestId
      });
    }

    const known = error instanceof Error ? error : new Error(String(error));
    const statusCode = (error as { statusCode?: unknown }).statusCode;
    const code = (error as { code?: unknown }).code;
    const validation = (error as { validation?: unknown }).validation;

    if (code === "FST_ERR_VALIDATION" || Array.isArray(validation)) {
      return reply.status(400).send({
        statusCode: 400,
        error: "VALIDATION_ERROR",
        message: known.message,
        requestId
      });
    }

    if (typeof statusCode === "number" && statusCode < 500) {
      return reply.status(statusCode).send({
        statusCode,
        error: typeof code === "string" ? code : "BAD_REQUEST",
        message: known.message,
        requestId
      });
    }

    request.log.error({ err: known, requestId }, "unhandled error");

    // Never leak stack traces or internals in production (spec section 22).
    return reply.status(500).send({
      statusCode: 500,
      error: "INTERNAL_SERVER_ERROR",
      message:
        env.NODE_ENV === "production"
          ? "Erro interno. Tente novamente."
          : known.message,
      requestId
    });
  });

  app.get("/health", async () => ({
    status: "ok",
    timestamp: new Date().toISOString()
  }));

  await app.register(authRoutes, { prefix: `${API_PREFIX}/auth` });
  await app.register(searchRoutes, { prefix: `${API_PREFIX}/searches` });
  await app.register(companyRoutes, { prefix: `${API_PREFIX}/companies` });
  await app.register(opportunityRoutes, { prefix: `${API_PREFIX}/opportunities` });
  await app.register(crmRoutes, { prefix: `${API_PREFIX}/crm` });
  await app.register(dashboardRoutes, { prefix: `${API_PREFIX}/dashboard` });
  await app.register(creditsRoutes, { prefix: `${API_PREFIX}/credits` });
  await app.register(insightsRoutes, { prefix: `${API_PREFIX}/insights` });
  await app.register(proposalRoutes, { prefix: `${API_PREFIX}/proposals` });
  await app.register(quoteRoutes, { prefix: `${API_PREFIX}/quote` });
  await app.register(settingsRoutes, { prefix: `${API_PREFIX}/settings` });
  await app.register(dataRoutes, { prefix: `${API_PREFIX}/data` });
  await app.register(hermesRoutes, { prefix: `${API_PREFIX}/hermes` });

  return app;
}

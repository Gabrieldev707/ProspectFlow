import { type FastifyInstance } from "fastify";
import { type ZodTypeProvider } from "fastify-type-provider-zod";
import { loadEnv } from "@prospectflow/config";
import { getPrisma, HermesDraftProvider } from "@prospectflow/database";
import { hermesDraftSettingsSchema } from "@prospectflow/shared";
import { authenticate, requireAuth } from "../../lib/authenticate.js";
import { ValidationError } from "../../lib/errors.js";
import { hermesDraftingService } from "../hermes/hermes-drafting.service.js";

function hermesRuntime(provider: HermesDraftProvider) {
  const env = loadEnv();
  const normalized = provider.toLocaleLowerCase("en-US") as "system" | "ollama" | "external";
  const configured = provider === HermesDraftProvider.SYSTEM
    || (provider === HermesDraftProvider.OLLAMA && Boolean(env.OLLAMA_BASE_URL && env.OLLAMA_MODEL))
    || (provider === HermesDraftProvider.EXTERNAL
      && env.HERMES_EXTERNAL_AI_ENABLED
      && env.HERMES_EXTERNAL_DAILY_LIMIT > 0
      && env.QWEN_API_KEY.trim().length > 0);
  return {
    provider: normalized,
    model: provider === HermesDraftProvider.OLLAMA
      ? env.OLLAMA_MODEL
      : provider === HermesDraftProvider.EXTERNAL
        ? env.QWEN_MODEL
        : null,
    configured,
    fallbackProvider: "system" as const,
    externalEnabled: env.HERMES_EXTERNAL_AI_ENABLED,
    externalDailyLimit: env.HERMES_EXTERNAL_DAILY_LIMIT
  };
}

export async function settingsRoutes(app: FastifyInstance): Promise<void> {
  const router = app.withTypeProvider<ZodTypeProvider>();
  router.addHook("preHandler", authenticate);

  router.get(
    "/runtime",
    {
      schema: {
        tags: ["settings"],
        summary: "Retorna o estado seguro dos providers e limites da aplicação"
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      const env = loadEnv();
      const organization = await getPrisma().organization.findUniqueOrThrow({
        where: { id: auth.organizationId },
        select: { hermesDraftProvider: true }
      });

      const placesConfigured =
        env.PLACES_PROVIDER === "geoapify"
          ? env.GEOAPIFY_API_KEY.trim().length > 0
          : env.PLACES_PROVIDER === "google"
            ? env.GOOGLE_PLACES_API_KEY.trim().length > 0
            : env.ALLOW_MOCK_PROVIDERS;

      return {
        environment: env.NODE_ENV,
        places: {
          provider: env.PLACES_PROVIDER,
          configured: placesConfigured,
          realDataOnly: !env.ALLOW_MOCK_PROVIDERS,
          // Geoapify serves OpenStreetMap-based data: attribution is required.
          attribution:
            env.PLACES_PROVIDER === "geoapify"
              ? "Dados de empresas © OpenStreetMap contributors, via Geoapify"
              : null
        },
        ai: {
          provider: env.AI_PROVIDER,
          model: env.AI_PROVIDER === "openai" ? env.OPENAI_MODEL : null,
          configured:
            env.AI_PROVIDER === "system" ||
            (env.AI_PROVIDER === "openai" && env.OPENAI_API_KEY.trim().length > 0) ||
            (env.AI_PROVIDER === "mock" && env.ALLOW_MOCK_PROVIDERS)
        },
        hermes: hermesRuntime(organization.hermesDraftProvider),
        limits: {
          // The public search contract currently caps requests at 60.
          maxSearchResults: Math.min(env.MAX_SEARCH_RESULTS, 60),
          placesTimeoutMs: env.PLACES_REQUEST_TIMEOUT_MS,
          websiteAnalysisTimeoutMs: env.WEBSITE_ANALYSIS_TIMEOUT_MS
        }
      };
    }
  );

  router.post(
    "/hermes",
    {
      schema: {
        tags: ["settings"],
        summary: "Seleciona o redator utilizado pelo Hermes",
        body: hermesDraftSettingsSchema
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      const env = loadEnv();
      if (request.body.provider === "external" && !env.HERMES_EXTERNAL_AI_ENABLED) {
        throw new ValidationError("O provider externo está desabilitado no servidor");
      }
      const provider = HermesDraftProvider[request.body.provider.toUpperCase() as keyof typeof HermesDraftProvider];
      await getPrisma().organization.update({
        where: { id: auth.organizationId },
        data: { hermesDraftProvider: provider }
      });
      return hermesRuntime(provider);
    }
  );

  router.post(
    "/hermes/test",
    {
      schema: {
        tags: ["settings"],
        summary: "Testa a saúde do redator Hermes sem gerar contato"
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      const organization = await getPrisma().organization.findUniqueOrThrow({
        where: { id: auth.organizationId },
        select: { hermesDraftProvider: true }
      });
      const health = await hermesDraftingService.health(organization.hermesDraftProvider);
      return { ...health, circuitOpen: health.circuitOpen ?? false, fallbackOperational: true as const };
    }
  );
}

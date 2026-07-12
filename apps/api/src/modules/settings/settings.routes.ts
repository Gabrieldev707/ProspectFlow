import { type FastifyInstance } from "fastify";
import { loadEnv } from "@prospectflow/config";
import { authenticate, requireAuth } from "../../lib/authenticate.js";

export async function settingsRoutes(app: FastifyInstance): Promise<void> {
  app.addHook("preHandler", authenticate);

  app.get(
    "/runtime",
    {
      schema: {
        tags: ["settings"],
        summary: "Retorna o estado seguro dos providers e limites da aplicação"
      }
    },
    async (request) => {
      requireAuth(request);
      const env = loadEnv();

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
        limits: {
          // The public search contract currently caps requests at 60.
          maxSearchResults: Math.min(env.MAX_SEARCH_RESULTS, 60),
          placesTimeoutMs: env.PLACES_REQUEST_TIMEOUT_MS,
          websiteAnalysisTimeoutMs: env.WEBSITE_ANALYSIS_TIMEOUT_MS
        }
      };
    }
  );
}

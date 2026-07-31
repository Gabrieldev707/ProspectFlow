import { loadEnv } from "@prospectflow/config";
import { SEARCH_ERROR_CODES, type PlacesProvider } from "@prospectflow/shared";
import { ReceitaPlacesProvider } from "../receita/receita-provider.js";
import { GeoapifyPlacesProvider } from "./geoapify-places-provider.js";
import { GooglePlacesProvider } from "./google-places-provider.js";
import { MockPlacesProvider } from "./mock-places-provider.js";
import { PlacesDataEngineAdapter } from "./data-engine-adapter.js";

/**
 * Thrown when real data collection is not properly configured.
 * There is NO silent fallback to mocks (spec section 3): outside tests,
 * a missing/invalid configuration must fail the search loudly.
 */
export class PlacesConfigurationError extends Error {
  readonly code = SEARCH_ERROR_CODES.PLACES_NOT_CONFIGURED;

  constructor(message: string) {
    super(message);
    this.name = "PlacesConfigurationError";
  }
}

let provider: PlacesProvider | null = null;
let dataEngineAdapter: PlacesDataEngineAdapter | null = null;

export function getPlacesProvider(): PlacesProvider {
  if (provider) return provider;

  const env = loadEnv();

  // Receita Federal: descoberta a partir do censo oficial já carregado no
  // Postgres. Não tem chave de API porque não é uma API — é SQL local. Se a
  // tabela estiver vazia, a busca retorna zero (e o Radar mostra isso), o que
  // é honesto; nunca inventamos empresa.
  if (env.PLACES_PROVIDER === "receita") {
    provider = new ReceitaPlacesProvider();
    return provider;
  }

  // Geoapify (OSM-based) is the default provider. A missing key only fails
  // here — at collection time — never at process startup, so features that
  // do not depend on external search keep working.
  if (env.PLACES_PROVIDER === "geoapify") {
    if (!env.GEOAPIFY_API_KEY) {
      throw new PlacesConfigurationError(
        "GEOAPIFY_API_KEY ausente — pesquisas reais estão desabilitadas"
      );
    }
    provider = new GeoapifyPlacesProvider({
      apiKey: env.GEOAPIFY_API_KEY,
      timeoutMs: env.PLACES_REQUEST_TIMEOUT_MS,
      maxRetries: env.PLACES_MAX_RETRIES,
      rateLimitCooldownMs: env.GEOAPIFY_RATE_LIMIT_COOLDOWN_MS
    });
    return provider;
  }

  if (env.PLACES_PROVIDER === "google") {
    if (!env.GOOGLE_PLACES_API_KEY) {
      throw new PlacesConfigurationError(
        "GOOGLE_PLACES_API_KEY ausente — pesquisas reais estão desabilitadas"
      );
    }
    provider = new GooglePlacesProvider({
      apiKey: env.GOOGLE_PLACES_API_KEY,
      timeoutMs: env.PLACES_REQUEST_TIMEOUT_MS,
      maxRetries: env.PLACES_MAX_RETRIES
    });
    return provider;
  }

  // PLACES_PROVIDER=mock: only allowed in tests (or with the explicit flag).
  if (env.NODE_ENV !== "test" && !env.ALLOW_MOCK_PROVIDERS) {
    throw new PlacesConfigurationError(
      "PLACES_PROVIDER=mock não é permitido fora de testes (ALLOW_MOCK_PROVIDERS=false)"
    );
  }

  provider = new MockPlacesProvider();
  return provider;
}

export function getDataEnginePlacesProvider(): PlacesDataEngineAdapter {
  if (!dataEngineAdapter) {
    dataEngineAdapter = new PlacesDataEngineAdapter(getPlacesProvider());
  }
  return dataEngineAdapter;
}

/** Test hook — clears the cached provider instance. */
export function resetPlacesProvider(): void {
  provider = null;
  dataEngineAdapter = null;
}

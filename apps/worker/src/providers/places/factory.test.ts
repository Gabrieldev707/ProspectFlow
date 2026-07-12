import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resetEnvCache } from "@prospectflow/config";
import { GeoapifyPlacesProvider } from "./geoapify-places-provider.js";
import { GooglePlacesProvider } from "./google-places-provider.js";
import { MockPlacesProvider } from "./mock-places-provider.js";
import {
  PlacesConfigurationError,
  getDataEnginePlacesProvider,
  getPlacesProvider,
  resetPlacesProvider
} from "./factory.js";

const ENV_KEYS = [
  "PLACES_PROVIDER",
  "GEOAPIFY_API_KEY",
  "GOOGLE_PLACES_API_KEY",
  "ALLOW_MOCK_PROVIDERS",
  "NODE_ENV"
] as const;

let saved: Record<string, string | undefined>;

beforeEach(() => {
  saved = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
  for (const key of ENV_KEYS) delete process.env[key];
  process.env.NODE_ENV = "test";
  resetEnvCache();
  resetPlacesProvider();
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
  resetEnvCache();
  resetPlacesProvider();
});

describe("getPlacesProvider (seleção por variável de ambiente)", () => {
  it("geoapify é o padrão quando configurado", () => {
    process.env.GEOAPIFY_API_KEY = "gk-123";
    resetEnvCache();

    const provider = getPlacesProvider();
    expect(provider).toBeInstanceOf(GeoapifyPlacesProvider);
    expect(provider.name).toBe("geoapify");
  });

  it("geoapify sem chave falha com erro de configuração claro", () => {
    process.env.PLACES_PROVIDER = "geoapify";
    resetEnvCache();

    expect(() => getPlacesProvider()).toThrow(PlacesConfigurationError);
    expect(() => getPlacesProvider()).toThrow(/GEOAPIFY_API_KEY/);
  });

  it("Google permanece funcional como opção", () => {
    process.env.PLACES_PROVIDER = "google";
    process.env.GOOGLE_PLACES_API_KEY = "gp-123";
    resetEnvCache();

    const provider = getPlacesProvider();
    expect(provider).toBeInstanceOf(GooglePlacesProvider);
    expect(provider.name).toBe("google");
  });

  it("expõe o provider legado pelo contrato do Data Engine", () => {
    process.env.PLACES_PROVIDER = "google";
    process.env.GOOGLE_PLACES_API_KEY = "gp-123";
    resetEnvCache();

    const provider = getDataEnginePlacesProvider();

    expect(provider.name).toBe("google");
    expect(provider).toBe(getDataEnginePlacesProvider());
  });

  it("google sem chave também falha claramente", () => {
    process.env.PLACES_PROVIDER = "google";
    resetEnvCache();

    expect(() => getPlacesProvider()).toThrow(/GOOGLE_PLACES_API_KEY/);
  });

  it("mock é permitido apenas em ambiente de teste", () => {
    process.env.PLACES_PROVIDER = "mock";
    resetEnvCache();

    expect(getPlacesProvider()).toBeInstanceOf(MockPlacesProvider);
  });

  it("mock é bloqueado fora de testes sem ALLOW_MOCK_PROVIDERS", () => {
    process.env.NODE_ENV = "development";
    process.env.PLACES_PROVIDER = "mock";
    resetEnvCache();

    expect(() => getPlacesProvider()).toThrow(PlacesConfigurationError);
  });
});

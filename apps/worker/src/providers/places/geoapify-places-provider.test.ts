import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type SearchCompaniesInput } from "@prospectflow/shared";
import {
  GeoapifyPlacesProvider,
  GeoapifyRateLimitError,
  GeoapifyRequestError
} from "./geoapify-places-provider.js";

const API_KEY = "test-secret-key";

const baseInput: SearchCompaniesInput = {
  country: "Brasil",
  state: "SP",
  city: "São Paulo",
  district: "Moema",
  latitude: null,
  longitude: null,
  radiusKm: 10,
  niche: "Clínicas odontológicas",
  keywords: [],
  maxResults: 20
};

const geocodeResponse = {
  results: [{ lat: -23.6, lon: -46.66 }]
};

function feature(overrides: Record<string, unknown> = {}) {
  return {
    properties: {
      place_id: "51a2b3c4d5",
      name: "Clínica Sorriso",
      address_line2: "Alameda dos Anapurus, 1000",
      suburb: "Moema",
      city: "São Paulo",
      state: "São Paulo",
      state_code: "SP",
      country: "Brasil",
      postcode: "04087-000",
      lat: -23.61,
      lon: -46.65,
      categories: ["healthcare", "healthcare.dentist"],
      datasource: {
        raw: {
          phone: "+55 11 5555-0000",
          website: "https://sorriso.example.com",
          "contact:instagram": "https://instagram.com/sorriso",
          opening_hours: "Mo-Fr 08:00-18:00"
        }
      },
      ...overrides
    }
  };
}

function okJson(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" }
  });
}

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function provider(maxRetries = 0): GeoapifyPlacesProvider {
  return new GeoapifyPlacesProvider({
    apiKey: API_KEY,
    timeoutMs: 1000,
    maxRetries
  });
}

describe("GeoapifyPlacesProvider.searchCompanies", () => {
  it("geocodifica a região e normaliza os resultados", async () => {
    fetchMock
      .mockResolvedValueOnce(okJson(geocodeResponse))
      .mockResolvedValueOnce(okJson({ features: [feature()] }));

    const companies = await provider().searchCompanies(baseInput);

    expect(companies).toHaveLength(1);
    const company = companies[0]!;
    expect(company.provider).toBe("geoapify");
    expect(company.externalId).toBe("51a2b3c4d5");
    expect(company.name).toBe("Clínica Sorriso");
    expect(company.phone).toBe("+55 11 5555-0000");
    expect(company.websiteUrl).toBe("https://sorriso.example.com");
    expect(company.instagramUrl).toBe("https://instagram.com/sorriso");
    expect(company.city).toBe("São Paulo");
    expect(company.state).toBe("SP");
    expect(company.latitude).toBe(-23.61);
    expect(company.longitude).toBe(-46.65);

    // 1ª chamada: geocoding; 2ª: places com filtro circular e categorias.
    const geocodeUrl = String(fetchMock.mock.calls[0]?.[0]);
    const placesUrl = String(fetchMock.mock.calls[1]?.[0]);
    expect(geocodeUrl).toContain("geocode/search");
    expect(geocodeUrl).toContain("Moema");
    expect(placesUrl).toContain("categories=healthcare.dentist");
    expect(placesUrl).toContain("circle%3A-46.66%2C-23.6%2C10000");
  });

  it("campos ausentes viram null — nunca 0 ou string vazia", async () => {
    fetchMock
      .mockResolvedValueOnce(okJson(geocodeResponse))
      .mockResolvedValueOnce(
        okJson({
          features: [
            feature({
              datasource: { raw: {} },
              website: undefined,
              postcode: undefined,
              suburb: undefined
            })
          ]
        })
      );

    const [company] = await provider().searchCompanies(baseInput);

    expect(company?.phone).toBeNull();
    expect(company?.websiteUrl).toBeNull();
    expect(company?.email).toBeNull();
    expect(company?.instagramUrl).toBeNull();
    expect(company?.postalCode).toBeNull();
    expect(company?.district).toBeNull();
    // Dados que o OSM não possui: sempre null, jamais fabricados.
    expect(company?.rating).toBeNull();
    expect(company?.reviewsCount).toBeNull();
    expect(company?.businessStatus).toBeNull();
  });

  it("descarta POIs sem nome ou sem place_id", async () => {
    fetchMock
      .mockResolvedValueOnce(okJson(geocodeResponse))
      .mockResolvedValueOnce(
        okJson({
          features: [
            feature({ name: undefined }),
            feature({ place_id: undefined }),
            feature({ place_id: "ok-1", name: "Válida" })
          ]
        })
      );

    const companies = await provider().searchCompanies(baseInput);
    expect(companies.map((company) => company.externalId)).toEqual(["ok-1"]);
  });

  it("resposta vazia retorna lista vazia sem erro", async () => {
    fetchMock
      .mockResolvedValueOnce(okJson(geocodeResponse))
      .mockResolvedValueOnce(okJson({ features: [] }));

    await expect(provider().searchCompanies(baseInput)).resolves.toEqual([]);
  });

  it("usa coordenadas fornecidas sem chamar o geocoding", async () => {
    fetchMock.mockResolvedValueOnce(okJson({ features: [feature()] }));

    await provider().searchCompanies({
      ...baseInput,
      latitude: -23.5,
      longitude: -46.6
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain("/v2/places");
  });

  it("falha com mensagem clara quando a região não é encontrada", async () => {
    fetchMock.mockResolvedValueOnce(okJson({ results: [] }));

    await expect(provider().searchCompanies(baseInput)).rejects.toThrow(
      /não foi possível localizar a região/
    );
  });

  it("erro 5xx é retentado; 4xx não", async () => {
    fetchMock
      .mockResolvedValueOnce(okJson(geocodeResponse))
      .mockResolvedValueOnce(new Response("upstream down", { status: 502 }))
      .mockResolvedValueOnce(okJson({ features: [feature()] }));

    const companies = await provider(1).searchCompanies(baseInput);
    expect(companies).toHaveLength(1);

    fetchMock.mockReset();
    fetchMock
      .mockResolvedValueOnce(okJson(geocodeResponse))
      .mockResolvedValueOnce(new Response("bad category", { status: 400 }));

    await expect(provider(1).searchCompanies(baseInput)).rejects.toThrow(
      GeoapifyRequestError
    );
    // 400 não deve gerar nova tentativa: geocode + 1 chamada de places.
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("HTTP 429 abre o circuit breaker e não entra em loop de retries", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response("daily request limit reached", { status: 429 })
    );
    const instance = new GeoapifyPlacesProvider({
      apiKey: API_KEY,
      timeoutMs: 1000,
      maxRetries: 3,
      rateLimitCooldownMs: 60_000
    });
    const inputWithCoordinates = {
      ...baseInput,
      latitude: -23.5,
      longitude: -46.6
    };

    await expect(instance.searchCompanies(inputWithCoordinates)).rejects.toBeInstanceOf(
      GeoapifyRateLimitError
    );
    await expect(instance.searchCompanies(inputWithCoordinates)).rejects.toThrow(
      /circuit breaker/
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("indisponibilidade total (timeout/rede) propaga erro após as tentativas", async () => {
    fetchMock.mockRejectedValue(new Error("network down"));

    await expect(provider(1).searchCompanies(baseInput)).rejects.toThrow(
      "network down"
    );
    expect(fetchMock).toHaveBeenCalledTimes(2); // tentativa + 1 retry
  });

  it("nunca expõe a API key em mensagens de erro", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(`invalid key ${API_KEY} rejected`, { status: 401 })
    );

    const error = await provider()
      .searchCompanies(baseInput)
      .then(() => null)
      .catch((caught: Error) => caught);

    expect(error).toBeInstanceOf(GeoapifyRequestError);
    expect(error?.message).not.toContain(API_KEY);
    expect(error?.message).toContain("***");
  });
});

describe("GeoapifyPlacesProvider.getCompanyDetails", () => {
  it("normaliza detalhes com horários e contatos", async () => {
    fetchMock.mockResolvedValueOnce(okJson({ features: [feature()] }));

    const details = await provider().getCompanyDetails("51a2b3c4d5");

    expect(details?.externalId).toBe("51a2b3c4d5");
    expect(details?.phone).toBe("+55 11 5555-0000");
    expect(details?.openingHours).toEqual(["Mo-Fr 08:00-18:00"]);
    expect(details?.description).toBeNull();
  });

  it("id inexistente retorna null (400/404)", async () => {
    fetchMock.mockResolvedValueOnce(new Response("not found", { status: 400 }));
    await expect(provider().getCompanyDetails("nope")).resolves.toBeNull();
  });

  it("contabiliza métricas de requisições", async () => {
    fetchMock
      .mockResolvedValueOnce(okJson(geocodeResponse))
      .mockResolvedValueOnce(okJson({ features: [feature()] }))
      .mockResolvedValueOnce(okJson({ features: [feature()] }));

    const instance = provider();
    await instance.searchCompanies(baseInput);
    await instance.getCompanyDetails("51a2b3c4d5");

    const metrics = instance.getMetrics();
    expect(metrics.searchRequestCount).toBe(2); // geocode + places
    expect(metrics.detailsRequestCount).toBe(1);
    expect(metrics.estimatedCost).toBe(0);
  });
});

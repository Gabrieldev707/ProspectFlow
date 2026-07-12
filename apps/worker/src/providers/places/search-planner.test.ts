import { describe, expect, it } from "vitest";
import {
  type ExternalCompany,
  type ExternalCompanyDetails,
  type PlacesProvider,
  type SearchCompaniesInput
} from "@prospectflow/shared";
import { SearchPlanner, buildSearchQuery } from "./search-planner.js";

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
  maxResults: 10
};

function fakeCompany(id: string): ExternalCompany {
  return {
    provider: "fake",
    externalId: id,
    name: `Empresa ${id}`,
    category: null,
    subCategory: null,
    phone: null,
    whatsapp: null,
    email: null,
    websiteUrl: null,
    instagramUrl: null,
    facebookUrl: null,
    linkedinUrl: null,
    googleMapsUrl: null,
    addressLine: null,
    district: null,
    city: null,
    state: null,
    country: null,
    postalCode: null,
    latitude: null,
    longitude: null,
    rating: null,
    reviewsCount: null,
    priceLevel: null,
    businessStatus: null
  };
}

function fakeProvider(results: ExternalCompany[]): PlacesProvider {
  return {
    name: "fake",
    searchCompanies: async () => results,
    getCompanyDetails: async () => null as ExternalCompanyDetails | null
  };
}

describe("buildSearchQuery", () => {
  it("combina nicho, bairro, cidade, estado e país", () => {
    expect(buildSearchQuery(baseInput)).toBe(
      "Clínicas odontológicas em Moema, São Paulo, SP, Brasil"
    );
  });

  it("omite o bairro quando ausente", () => {
    expect(buildSearchQuery({ ...baseInput, district: null })).toBe(
      "Clínicas odontológicas em São Paulo, SP, Brasil"
    );
  });

  it("anexa palavras-chave à consulta", () => {
    expect(
      buildSearchQuery({ ...baseInput, keywords: ["dentista", "implante"] })
    ).toContain("dentista implante");
  });
});

describe("SearchPlanner", () => {
  it("deduplica resultados por externalId", async () => {
    const planner = new SearchPlanner(
      fakeProvider([fakeCompany("a"), fakeCompany("b"), fakeCompany("a")])
    );
    const { companies } = await planner.execute(baseInput);
    expect(companies.map((company) => company.externalId)).toEqual(["a", "b"]);
  });

  it("respeita maxResults", async () => {
    const results = Array.from({ length: 30 }, (_, index) =>
      fakeCompany(String(index))
    );
    const planner = new SearchPlanner(fakeProvider(results));
    const { companies } = await planner.execute({ ...baseInput, maxResults: 5 });
    expect(companies).toHaveLength(5);
  });

  it("reporta métricas zeradas para providers sem medição", async () => {
    const planner = new SearchPlanner(fakeProvider([fakeCompany("a")]));
    const { metrics } = await planner.execute(baseInput);
    expect(metrics.searchRequestCount).toBe(0);
    expect(metrics.estimatedCost).toBe(0);
    expect(metrics.query).toContain("Clínicas odontológicas");
  });
});

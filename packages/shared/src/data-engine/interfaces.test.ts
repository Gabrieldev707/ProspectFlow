import { describe, expect, expectTypeOf, it } from "vitest";
import {
  companyCandidateSchema,
  discoveryParamsSchema,
  type CompanyCandidate,
  type DiscoveryParams
} from "./index.js";

const validDiscovery: DiscoveryParams = {
  organizationId: "org_test",
  country: "Brasil",
  state: "SP",
  city: "São Paulo",
  radiusKm: 10,
  niche: "Clínicas odontológicas",
  keywords: ["dentista"],
  maxResults: 60
};

describe("ProspectFlow Data Engine contracts", () => {
  it("accepts a valid discovery payload with its public type", () => {
    const parsed = discoveryParamsSchema.parse(validDiscovery);

    expect(parsed).toEqual(validDiscovery);
    expectTypeOf(parsed).toMatchTypeOf<DiscoveryParams>();
  });

  it("rejects invalid radius and result limits", () => {
    expect(() =>
      discoveryParamsSchema.parse({ ...validDiscovery, radiusKm: -5 })
    ).toThrow();
    expect(() =>
      discoveryParamsSchema.parse({ ...validDiscovery, maxResults: 500 })
    ).toThrow();
  });

  it("validates a normalized company candidate", () => {
    const candidate = companyCandidateSchema.parse({
      provider: "geoapify",
      externalId: "place-123",
      name: "Clínica Exemplo",
      category: "healthcare",
      subCategory: null,
      addressLine: "Rua Exemplo, 10",
      district: "Centro",
      city: "São Paulo",
      state: "SP",
      country: "Brasil",
      postalCode: "01000-000",
      latitude: -23.55,
      longitude: -46.63,
      rawContactSignals: { phone: "+55 11 3333-4444" }
    });

    expect(candidate.externalId).toBe("place-123");
    expectTypeOf(candidate).toMatchTypeOf<CompanyCandidate>();
  });
});

import { describe, expect, it, vi } from "vitest";
import { type ExternalCompany, type PlacesProvider } from "@prospectflow/shared";
import { PlacesDataEngineAdapter } from "./data-engine-adapter.js";

const externalCompany: ExternalCompany = {
  provider: "google",
  externalId: "place-123",
  name: "Clínica Exemplo",
  category: "health",
  subCategory: null,
  phone: "+55 11 3333-4444",
  whatsapp: null,
  email: "contato@example.com",
  websiteUrl: "https://example.com",
  instagramUrl: null,
  facebookUrl: null,
  linkedinUrl: null,
  googleMapsUrl: null,
  addressLine: "Rua Exemplo, 10",
  district: "Centro",
  city: "São Paulo",
  state: "SP",
  country: "Brasil",
  postalCode: "01000-000",
  latitude: -23.55,
  longitude: -46.63,
  rating: 4.8,
  reviewsCount: 120,
  priceLevel: 2,
  businessStatus: "OPERATIONAL"
};

describe("PlacesDataEngineAdapter", () => {
  it("delegates discovery and normalizes contact signals", async () => {
    const searchCompanies = vi.fn().mockResolvedValue([externalCompany]);
    const provider: PlacesProvider = {
      name: "google",
      searchCompanies,
      getCompanyDetails: vi.fn()
    };
    const adapter = new PlacesDataEngineAdapter(provider);

    const [candidate] = await adapter.discover({
      organizationId: "org-1",
      country: "Brasil",
      state: "SP",
      city: "São Paulo",
      radiusKm: 10,
      niche: "Clínicas",
      keywords: [],
      maxResults: 20
    });

    expect(searchCompanies).toHaveBeenCalledWith(
      expect.not.objectContaining({ organizationId: expect.anything() })
    );
    expect(candidate).toMatchObject({
      provider: "google",
      externalId: "place-123",
      rawContactSignals: {
        phone: "+55 11 3333-4444",
        websiteUrl: "https://example.com",
        email: "contato@example.com"
      }
    });
  });

  it("delegates details and preserves a null response", async () => {
    const getCompanyDetails = vi
      .fn()
      .mockResolvedValueOnce({
        ...externalCompany,
        description: "Descrição",
        openingHours: ["Segunda: 08:00–18:00"]
      })
      .mockResolvedValueOnce(null);
    const provider: PlacesProvider = {
      name: "google",
      searchCompanies: vi.fn(),
      getCompanyDetails
    };
    const adapter = new PlacesDataEngineAdapter(provider);

    await expect(adapter.getDetails("place-123")).resolves.toMatchObject({
      externalId: "place-123",
      description: "Descrição"
    });
    await expect(adapter.getDetails("missing")).resolves.toBeNull();
  });
});

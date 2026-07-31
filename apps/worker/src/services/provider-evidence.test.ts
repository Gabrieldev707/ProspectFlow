import { describe, expect, it, vi } from "vitest";
import { InvalidEvidenceValueError } from "@prospectflow/database";
import {
  ConfidenceLevel,
  EvidenceField,
  type ExternalCompany
} from "@prospectflow/shared";
import {
  providerEvidenceCandidates,
  registerProviderEvidence
} from "./provider-evidence.js";

function external(provider: "geoapify" | "google"): ExternalCompany {
  return {
    provider,
    externalId: `${provider}-123`,
    name: "Clínica Exemplo",
    category: "Clínicas",
    subCategory: null,
    phone: "+55 11 3333-4444",
    whatsapp: null,
    email: null,
    websiteUrl: "https://clinica.example.com",
    instagramUrl: null,
    facebookUrl: null,
    linkedinUrl: null,
    googleMapsUrl: null,
    addressLine: "Rua Exemplo, 10",
    district: "Centro",
    city: "São Paulo",
    state: "SP",
    country: "Brasil",
    postalCode: null,
    latitude: -23.5,
    longitude: -46.6,
    rating: null,
    reviewsCount: null,
    priceLevel: null,
    businessStatus: null
  };
}

describe("provider evidence", () => {
  it("keeps Geoapify phone as medium confidence and website as high", () => {
    const candidates = providerEvidenceCandidates(external("geoapify"));

    expect(candidates).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          field: EvidenceField.PHONE,
          confidence: ConfidenceLevel.MEDIUM
        }),
        expect.objectContaining({
          field: EvidenceField.WEBSITE,
          confidence: ConfidenceLevel.HIGH
        })
      ])
    );
  });

  it("registers every signal with tenant and provider identity", async () => {
    const registerEvidence = vi.fn().mockResolvedValue({});
    const company = external("google");

    await registerProviderEvidence(
      { registerEvidence },
      { organizationId: "org-1", companyId: "company-1", runId: "run-1" },
      company
    );

    expect(registerEvidence).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: "org-1",
        companyId: "company-1",
        providerRecordId: "google-123"
      })
    );
    expect(registerEvidence).toHaveBeenCalledTimes(4);
  });

  it("um campo inválido NÃO derruba os outros campos da empresa", async () => {
    // O caso real: a empresa tem um 0800 no cadastro. A validação rejeita esse
    // telefone — e antes a exceção abortava o laço, levando junto o nome, o
    // endereço e o site que já teriam sido aproveitados.
    const registerEvidence = vi.fn().mockImplementation(({ candidate }) => {
      if (candidate.field === EvidenceField.PHONE) {
        throw new InvalidEvidenceValueError(EvidenceField.PHONE, "0800 123 4567");
      }
      return Promise.resolve({});
    });

    const result = await registerProviderEvidence(
      { registerEvidence },
      { organizationId: "org-1", companyId: "company-1", runId: "run-1" },
      external("geoapify")
    );

    expect(result.registered).toBe(3); // nome, endereço e site sobrevivem
    expect(result.skipped).toEqual([
      expect.objectContaining({ field: EvidenceField.PHONE })
    ]);
  });

  it("falha de BANCO continua subindo — não pode virar 'lead sem dados'", async () => {
    // A distinção que importa: dado ruim a gente descarta, sistema quebrado a
    // gente denuncia. Engolir os dois igual esconderia uma quebra real.
    const registerEvidence = vi.fn().mockRejectedValue(new Error("connection reset"));

    await expect(
      registerProviderEvidence(
        { registerEvidence },
        { organizationId: "org-1", companyId: "company-1", runId: "run-1" },
        external("geoapify")
      )
    ).rejects.toThrow(/connection reset/);
  });
});

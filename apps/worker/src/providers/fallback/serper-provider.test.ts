import { describe, expect, it, vi } from "vitest";
import {
  SerperSearchProvider,
  scoreSerperCandidate,
  textSimilarity
} from "./serper-provider.js";

const params = {
  name: "Clínica Sorriso",
  city: "São Paulo",
  state: "SP",
  district: "Moema",
  phone: "+55 11 99999-8888"
};

describe("Serper fallback matching", () => {
  it("accepts an own domain only when a strong anchor is present", () => {
    const result = scoreSerperCandidate(
      {
        link: "https://clinicasorriso.com.br",
        title: "Clínica Sorriso | Dentista em São Paulo",
        snippet: "Moema, São Paulo - Ligue (11) 99999-8888"
      },
      params
    );

    expect(result.status).toBe("ACCEPTED");
    expect(result.matchScore).toBeGreaterThanOrEqual(70);
    expect(result.strongAnchors).toContain("phone");
  });

  it("rejects a homonym in another state and a directory", () => {
    const result = scoreSerperCandidate(
      {
        link: "https://doctoralia.com.br/clinica-sorriso",
        title: "Clínica Sorriso",
        snippet: "Atendimento em Copacabana, Rio de Janeiro - RJ"
      },
      params
    );

    expect(result.status).toBe("REJECTED");
    expect(result.conflicts).toEqual(
      expect.arrayContaining(["state", "directory_domain"])
    );
  });

  it("limits external calls to two queries and stops after an accepted match", async () => {
    const fetchFn = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          organic: [
            {
              link: "https://clinicasorriso.com.br",
              title: "Clínica Sorriso",
              snippet: "Moema São Paulo (11) 99999-8888"
            }
          ]
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    const provider = new SerperSearchProvider({
      apiKey: "test-key",
      fetchFn
    });

    const results = await provider.search(params);

    expect(results[0]?.status).toBe("ACCEPTED");
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("uses deterministic Levenshtein similarity", () => {
    expect(textSimilarity("clinica-sorriso", "Clínica Sorriso")).toBe(1);
    expect(textSimilarity("outra empresa", "Clínica Sorriso")).toBeLessThan(0.4);
  });
});

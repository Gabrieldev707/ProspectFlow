import { describe, expect, it, vi } from "vitest";
import {
  SerperSearchProvider,
  scoreInstagramCandidate,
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
  it("aceita o domínio próprio quando há prova de posse", () => {
    const result = scoreSerperCandidate(
      {
        link: "https://clinicasorriso.com.br",
        title: "Clínica Sorriso | Dentista em São Paulo",
        snippet: "Moema, São Paulo - Ligue (11) 99999-8888"
      },
      params
    );

    expect(result.kind).toBe("WEBSITE");
    expect(result.status).toBe("ACCEPTED");
    expect(result.matchScore).toBeGreaterThanOrEqual(70);
    expect(result.strongAnchors).toContain("domain");
  });

  it("rejeita homônimo em outro estado e diretório", () => {
    const result = scoreSerperCandidate(
      {
        link: "https://doctoralia.com.br/clinica-sorriso",
        title: "Clínica Sorriso",
        snippet: "Atendimento em Copacabana, Rio de Janeiro - RJ"
      },
      params
    );

    expect(result.status).toBe("REJECTED");
    expect(result.conflicts).toEqual(expect.arrayContaining(["state", "directory"]));
  });

  // --- Regressão: o bug do "site nada a ver" -------------------------------

  it("NUNCA aceita um diretório como site oficial, mesmo com o telefone certo", () => {
    // Este é o bug real: o agregador exibia o telefone e o bairro corretos,
    // somava score alto e virava o "website" da empresa.
    const result = scoreSerperCandidate(
      {
        link: "https://www.ruasdobrasil.com.br/sp/sao-paulo/moema",
        title: "Clínica Sorriso - Moema",
        snippet: "Moema, São Paulo - SP. Telefone (11) 99999-8888"
      },
      params
    );

    expect(result.status).toBe("REJECTED");
    expect(result.conflicts).toContain("directory");
  });

  it("bairro sozinho não prova nada — vai para revisão, não para ACCEPTED", () => {
    const result = scoreSerperCandidate(
      {
        link: "https://portalzinho.com.br/pagina-qualquer",
        title: "Clínica Sorriso",
        snippet: "Fica em Moema, São Paulo"
      },
      params
    );

    expect(result.status).not.toBe("ACCEPTED");
    expect(result.weakSignals).toContain("district");
    expect(result.strongAnchors).not.toContain("district");
  });

  it("sem prova de posse do domínio, o melhor status possível é revisão", () => {
    const result = scoreSerperCandidate(
      {
        link: "https://grupoempresarialxyz.com.br/unidades",
        title: "Clínica Sorriso",
        snippet: "Moema, São Paulo - SP - (11) 99999-8888"
      },
      params
    );

    // Telefone + título batem, mas o domínio é de terceiro. Não basta:
    // seria o site errado alimentando o Web Analyzer e o pitch do Hermes.
    expect(["REVIEW_REQUIRED", "REJECTED"]).toContain(result.status);
    expect(result.reasons).toEqual(
      expect.arrayContaining([expect.stringMatching(/prova de posse/i)])
    );
  });

  it("aceita domínio que encurta o nome (Sorria Fácil Implantes → sorriafacil)", () => {
    const result = scoreSerperCandidate(
      {
        link: "https://sorriafacil.com.br",
        title: "Sorria Fácil Implantes | Odontologia em São Paulo",
        snippet: "Moema, São Paulo - (11) 99999-8888"
      },
      {
        ...params,
        name: "Sorria Fácil Implantes Odontológicos"
      }
    );

    expect(result.status).toBe("ACCEPTED");
    expect(result.strongAnchors).toContain("domain");
  });

  // --- Instagram como saída de primeira classe ----------------------------

  it("promove o perfil do Instagram a candidato próprio (não a website)", () => {
    const result = scoreInstagramCandidate(
      {
        link: "https://www.instagram.com/clinicasorriso/",
        title: "Clínica Sorriso (@clinicasorriso) • Instagram",
        snippet: "1.234 seguidores · Moema, São Paulo · Agende (11) 99999-8888"
      },
      params
    );

    expect(result).not.toBeNull();
    expect(result!.kind).toBe("INSTAGRAM");
    expect(result!.status).toBe("ACCEPTED");
    expect(result!.candidateUrl).toBe("https://www.instagram.com/clinicasorriso");
    expect(result!.bioSnippet).toContain("99999-8888");
  });

  it("ignora posts do Instagram (não são canal de contato)", () => {
    const result = scoreInstagramCandidate(
      {
        link: "https://www.instagram.com/p/CxYz123/",
        title: "Clínica Sorriso no Instagram",
        snippet: "Veja este post"
      },
      params
    );

    expect(result).toBeNull();
  });

  // --- Orçamento de chamadas ----------------------------------------------

  it("para na primeira query quando o site oficial já foi provado", async () => {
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
    const provider = new SerperSearchProvider({ apiKey: "test-key", fetchFn });

    const results = await provider.search(params);

    expect(results[0]?.status).toBe("ACCEPTED");
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("gasta a 2ª query buscando Instagram quando não há site provado", async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ organic: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            organic: [
              {
                link: "https://www.instagram.com/clinicasorriso/",
                title: "Clínica Sorriso (@clinicasorriso)",
                snippet: "Moema, São Paulo"
              }
            ]
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      );
    const provider = new SerperSearchProvider({ apiKey: "test-key", fetchFn });

    const results = await provider.search(params);

    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(results[0]?.kind).toBe("INSTAGRAM");
  });

  it("usa similaridade determinística de Levenshtein", () => {
    expect(textSimilarity("clinica-sorriso", "Clínica Sorriso")).toBe(1);
    expect(textSimilarity("outra empresa", "Clínica Sorriso")).toBeLessThan(0.4);
  });
});

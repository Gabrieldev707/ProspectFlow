import { describe, expect, it, vi } from "vitest";
import { ScopeClassifier, SYSTEM_PROMPT } from "./scope-classifier.js";

function completion(payload: unknown): Response {
  return new Response(
    JSON.stringify({ choices: [{ message: { content: JSON.stringify(payload) } }] }),
    { status: 200, headers: { "Content-Type": "application/json" } }
  );
}

const classifierFor = (fetchFn: typeof fetch) =>
  new ScopeClassifier({
    baseUrl: "http://localhost:11434/v1/chat/completions",
    model: "qwen2.5:7b",
    fetchImpl: fetchFn
  });

describe("ScopeClassifier — a IA classifica, o motor precifica", () => {
  it("extrai serviço e escopo de uma descrição livre", async () => {
    const fetchFn = vi.fn().mockResolvedValue(
      completion({
        service: "CUSTOM_SYSTEM",
        scope: { adminPanel: true, authAndRoles: true, complexIntegration: true },
        interpretation: "Aplicativo com painel administrativo, três perfis e pagamento.",
        needsReview: false
      })
    );

    const result = await classifierFor(fetchFn).classify(
      "Quero um app pra estúdio de tatuagem com painel de admin, login de 3 perfis e pagamento"
    );

    expect(result.service).toBe("CUSTOM_SYSTEM");
    expect(result.scope.adminPanel).toBe(true);
    expect(result.scope.authAndRoles).toBe(true);
    // Flags não citadas viram false — nunca undefined.
    expect(result.scope.urgentDeadline).toBe(false);
  });

  it("o prompt PROÍBE a IA de citar preço", () => {
    expect(SYSTEM_PROMPT).toMatch(/NUNCA menciona.*pre[çc]o/i);
    expect(SYSTEM_PROMPT).toMatch(/Pre[çc]o é calculado por outro sistema/i);
  });

  it("se o modelo desobedecer e citar valor, manda para revisão manual", async () => {
    // Cinto de segurança: um LLM alucina número com naturalidade assustadora.
    // Proposta com preço alucinado é PIOR que proposta nenhuma.
    const fetchFn = vi.fn().mockResolvedValue(
      completion({
        service: "LANDING_PAGE",
        scope: {},
        interpretation: "Landing page simples, custa uns R$ 1.500 reais.",
        needsReview: false
      })
    );

    const result = await classifierFor(fetchFn).classify("Uma landing page simples pra minha loja");

    expect(result.needsReview).toBe(true);
    expect(result.interpretation).toMatch(/revisão manual/i);
    // E o valor citado NÃO vaza para lugar nenhum.
    expect(result.interpretation).not.toMatch(/1\.500/);
  });

  it("resposta fora do formato é rejeitada, não adivinhada", async () => {
    const fetchFn = vi.fn().mockResolvedValue(
      completion({ service: "SERVICO_INVENTADO", scope: {}, interpretation: "?" })
    );

    await expect(
      classifierFor(fetchFn).classify("qualquer coisa")
    ).rejects.toThrow();
  });

  it("erro HTTP propaga (o chamador cai na heurística determinística)", async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response("", { status: 500 }));

    await expect(classifierFor(fetchFn).classify("um site")).rejects.toThrow(
      /SCOPE_CLASSIFIER_HTTP_500/
    );
  });

  it("usa temperatura baixa — classificar não é escrever", async () => {
    const fetchFn = vi.fn().mockResolvedValue(
      completion({ service: "LANDING_PAGE", scope: {}, interpretation: "ok", needsReview: false })
    );

    await classifierFor(fetchFn).classify("uma landing page");

    const body = JSON.parse(String(fetchFn.mock.calls[0]?.[1]?.body));
    expect(body.temperature).toBeLessThanOrEqual(0.2);
    expect(body.response_format).toEqual({ type: "json_object" });
  });
});

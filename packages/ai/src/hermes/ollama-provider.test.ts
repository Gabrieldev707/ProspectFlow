import { describe, expect, it, vi } from "vitest";
import { HermesContextBuilder } from "./context-builder.js";
import { HermesDecisionEngine } from "./decision-engine.js";
import { HermesDraftGateway } from "./draft-gateway.js";
import { OllamaDraftProvider } from "./ollama-provider.js";

const context = new HermesContextBuilder().build({
  organizationId: "org-1",
  opportunity: { id: "opp-1", companyId: "company-1", score: 80, confidence: "HIGH", status: "NEW", recommendedService: "LANDING_PAGE" },
  company: { id: "company-1", name: "Clínica Local", whatsapp: "5511999999999" }
});
const decision = new HermesDecisionEngine().decide(context);

describe("OllamaDraftProvider", () => {
  it("generates a validated draft without requiring an API key", async () => {
    const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      expect(String(url)).toBe("http://localhost:11434/v1/chat/completions");
      expect(new Headers(init?.headers).has("Authorization")).toBe(false);
      return new Response(JSON.stringify({
        choices: [{ message: { content: JSON.stringify({ messageDraft: "Olá! Posso compartilhar uma ideia para a Clínica Local?", followUpDraft: "Olá! Podemos retomar aquela ideia rapidamente?" }) } }]
      }), { status: 200 });
    }) as typeof fetch;
    const result = await new OllamaDraftProvider({ fetchImpl }).generateDrafts(context, decision);
    expect(result).toMatchObject({ provider: "OLLAMA", fallbackUsed: false, model: "qwen2.5-coder:7b-instruct" });
  });

  it("reports health only when the configured model is installed", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ models: [{ name: "qwen2.5-coder:7b-instruct" }] }), { status: 200 })) as typeof fetch;
    expect(await new OllamaDraftProvider({ fetchImpl }).healthCheck()).toMatchObject({ healthy: true, provider: "OLLAMA" });
  });

  it("falls back after invalid output instead of blocking the CRM", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: "not-json" } }] }), { status: 200 })) as typeof fetch;
    const result = await new HermesDraftGateway(new OllamaDraftProvider({ fetchImpl })).generateDrafts(context, decision);
    expect(result).toMatchObject({ provider: "SYSTEM", fallbackUsed: true, errorCode: "AI_UNAVAILABLE_FALLBACK" });
    expect(result.messageDraft).toContain("Clínica Local");
  });

  it("rejects invented results and contacts that are absent from the context", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({
      choices: [{ message: { content: JSON.stringify({
        messageDraft: "Garantimos 40% mais pacientes. Fale com contato@inventado.com.",
        followUpDraft: "Podemos conversar?"
      }) } }]
    }), { status: 200 })) as typeof fetch;
    const result = await new HermesDraftGateway(
      new OllamaDraftProvider({ fetchImpl })
    ).generateDrafts(context, decision);
    expect(result).toMatchObject({ provider: "SYSTEM", fallbackUsed: true });
    expect(result.messageDraft).not.toMatch(/40%|inventado/);
  });
});

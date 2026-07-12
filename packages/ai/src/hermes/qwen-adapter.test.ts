import { describe, expect, it, vi } from "vitest";
import { HermesContextBuilder } from "./context-builder.js";
import { HermesDecisionEngine } from "./decision-engine.js";
import { HERMES_QWEN_SYSTEM_PROMPT, QwenAdapter } from "./qwen-adapter.js";
import { HermesDraftGateway } from "./draft-gateway.js";

const context = new HermesContextBuilder().build({
  organizationId: "org-1",
  opportunity: { id: "opp-1", companyId: "company-1", score: 88, confidence: "HIGH", status: "NEW", recommendedService: "LANDING_PAGE" },
  company: { id: "company-1", name: "Clínica Vida", whatsapp: "5511999999999" }
});
const decision = new HermesDecisionEngine().decide(context);

describe("QwenAdapter", () => {
  it("asks Qwen only for safe drafts using restricted context", async () => {
    const fetchImpl = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      expect(body.messages[0].content).toBe(HERMES_QWEN_SYSTEM_PROMPT);
      expect(body.messages[1].content).not.toContain("apiKey");
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ messageDraft: "Olá! Vi uma oportunidade de melhorar a presença digital da Clínica Vida. Posso compartilhar uma ideia?", followUpDraft: "Olá! Posso compartilhar aquela ideia em poucos minutos?" }) } }] }), { status: 200 });
    }) as typeof fetch;
    const result = await new QwenAdapter({ apiKey: "secret", fetchImpl }).generateDrafts(context, decision);
    expect(result).toMatchObject({ provider: "EXTERNAL", fallbackUsed: false, errorCode: null });
  });

  it("fails gracefully when unavailable or when output violates policy", async () => {
    const unavailable = new QwenAdapter({ apiKey: "" });
    expect(await unavailable.generateDrafts(context, decision)).toMatchObject({ provider: "SYSTEM", fallbackUsed: true, errorCode: "AI_UNAVAILABLE_FALLBACK" });

    const unsafeFetch = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ messageDraft: "Veja https://example.com por R$ 99", followUpDraft: "Retomando." }) } }] }), { status: 200 })) as typeof fetch;
    const unsafe = await new HermesDraftGateway(
      new QwenAdapter({ apiKey: "secret", fetchImpl: unsafeFetch })
    ).generateDrafts(context, decision);
    expect(unsafe.fallbackUsed).toBe(true);
    expect(unsafe.messageDraft).not.toMatch(/https?:\/\/|R\$/);
  });
});

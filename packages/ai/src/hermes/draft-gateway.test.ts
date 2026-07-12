import { describe, expect, it, vi } from "vitest";
import type { HermesDraftProvider } from "./draft-provider.js";
import { HermesContextBuilder } from "./context-builder.js";
import { HermesDecisionEngine } from "./decision-engine.js";
import { HermesDraftGateway } from "./draft-gateway.js";

const context = new HermesContextBuilder().build({
  organizationId: "org-1",
  opportunity: { id: "opp-1", companyId: "company-1", score: 70, confidence: "MEDIUM", status: "NEW", recommendedService: "CRM" },
  company: { id: "company-1", name: "Empresa Circuito", email: "oi@circuito.test" }
});
const decision = new HermesDecisionEngine().decide(context);

describe("HermesDraftGateway", () => {
  it("opens the circuit after three failures and skips the unhealthy provider", async () => {
    let now = 1_000;
    const generateDrafts = vi.fn(async () => { throw new Error("offline"); });
    const provider = {
      name: "OLLAMA",
      model: "qwen-local",
      generateDrafts,
      healthCheck: vi.fn()
    } as unknown as HermesDraftProvider;
    const gateway = new HermesDraftGateway(provider, { now: () => now, failureThreshold: 3, circuitCooldownMs: 5_000 });
    await gateway.generateDrafts(context, decision);
    await gateway.generateDrafts(context, decision);
    await gateway.generateDrafts(context, decision);
    const blocked = await gateway.generateDrafts(context, decision);
    expect(generateDrafts).toHaveBeenCalledTimes(3);
    expect(blocked.errorCode).toBe("HERMES_DRAFT_CIRCUIT_OPEN");
    expect(await gateway.healthCheck()).toMatchObject({ healthy: false, circuitOpen: true });
    now += 5_001;
    await gateway.generateDrafts(context, decision);
    expect(generateDrafts).toHaveBeenCalledTimes(4);
  });
});

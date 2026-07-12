import { describe, expect, it } from "vitest";
import { HermesContextBuilder } from "./context-builder.js";
import { HermesDecisionEngine } from "./decision-engine.js";

const builder = new HermesContextBuilder();

describe("HermesDecisionEngine", () => {
  it("prioritizes WhatsApp and derives deterministic price assumptions", () => {
    const context = builder.build({
      organizationId: "org-1",
      opportunity: { id: "opp-1", companyId: "company-1", score: 91, confidence: "HIGH", status: "NEW", recommendedService: "LANDING_PAGE", positiveReasons: ["87 avaliações positivas"] },
      company: { id: "company-1", name: "Clínica Vida", whatsapp: "5511999999999", instagramUrl: "https://instagram.com/clinicavida", email: "oi@clinica.test" }
    });
    const decision = new HermesDecisionEngine().decide(context);
    expect(decision).toMatchObject({ priority: "URGENT", recommendedAction: "CONTACT", recommendedChannel: "WHATSAPP", requiresApproval: true });
    expect(decision.suggestedPriceRange?.assumptions).toContain("Até 7 seções");
  });

  it("switches to follow-up after previous contact and to research without a channel", () => {
    const contacted = builder.build({
      organizationId: "org-1",
      opportunity: { id: "opp-2", companyId: "company-2", score: 70, confidence: "MEDIUM", status: "CONTACTED", recommendedService: "CRM" },
      company: { id: "company-2", name: "Studio Alfa", email: "oi@alfa.test" },
      crm: { previousMessages: ["Primeiro contato"] }
    });
    expect(new HermesDecisionEngine().decide(contacted).recommendedAction).toBe("FOLLOW_UP");

    const missing = builder.build({
      organizationId: "org-1",
      opportunity: { id: "opp-3", companyId: "company-3", score: 42, confidence: "LOW", status: "NEW", recommendedService: "INSTITUTIONAL_WEBSITE" },
      company: { id: "company-3", name: "Empresa sem contato" }
    });
    expect(new HermesDecisionEngine().decide(missing)).toMatchObject({ recommendedAction: "RESEARCH", recommendedChannel: "PHONE" });
  });
});

import { describe, expect, it } from "vitest";
import { HermesContextBuilder } from "./context-builder.js";

describe("HermesContextBuilder", () => {
  it("normalizes CRM and website evidence without inventing absent fields", () => {
    const context = new HermesContextBuilder().build({
      organizationId: "org-1",
      opportunity: {
        id: "opp-1",
        companyId: "company-1",
        score: 82,
        confidence: "HIGH",
        status: "NEW",
        positiveReasons: ["Boa reputação local"],
        recommendedService: "LANDING_PAGE"
      },
      company: {
        id: "company-1",
        name: "Clínica Vida",
        category: "Clínica",
        phone: null,
        whatsapp: "5511999999999"
      },
      websiteIssues: ["Sem CTA"],
      crm: { lastActivityAt: new Date("2026-07-10T12:00:00Z"), notes: ["Atendimento premium"] }
    });

    expect(context.company.phone).toBeUndefined();
    expect(context.opportunity.negativeReasons).toContain("Website: Sem CTA");
    expect(context.crm.lastActivityAt).toBe("2026-07-10T12:00:00.000Z");
  });
});

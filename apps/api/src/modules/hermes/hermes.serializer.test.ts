import { describe, expect, it } from "vitest";
import { serializeHermesApproval } from "./hermes.serializer.js";

type Company = { name: string; phone: string | null; whatsapp: string | null; email: string | null; instagramUrl: string | null };

function record(company: Partial<Company>, channel = "WHATSAPP", payload: unknown = null) {
  return {
    id: "22222222-2222-4222-8222-222222222222",
    decisionId: "33333333-3333-4333-8333-333333333333",
    opportunityId: "11111111-1111-4111-8111-111111111111",
    companyId: "44444444-4444-4444-8444-444444444444",
    actionType: "CONTACT",
    summary: "Barbearia sem site",
    riskLevel: "LOW",
    status: "PENDING",
    payload,
    createdAt: new Date("2026-07-13T12:00:00Z"),
    expiresAt: null,
    company: { name: "Barbearia do Zé", phone: null, whatsapp: null, email: null, instagramUrl: null, ...company },
    decision: {
      id: "33333333-3333-4333-8333-333333333333",
      priority: "HIGH",
      recommendedAction: "CONTACT",
      recommendedChannel: channel,
      recommendedService: "LANDING_PAGE",
      alternativeServices: [],
      suggestedPriceMin: null,
      suggestedPriceMax: null,
      priceConfidence: null,
      priceAssumptions: [],
      approachTone: "CONSULTATIVE",
      mainArgument: "Não tem site próprio",
      messageDraft: "Olá!",
      followUpDraft: null,
      risks: [],
      provider: "SYSTEM",
      model: null,
      draftFallbackUsed: false,
      draftLatencyMs: null,
      draftPromptVersion: "v1",
      draftErrorCode: null
    }
  };
}

describe("channelConfidence é derivado da empresa, não do payload", () => {
  it("lead da Receita (celular, whatsapp nulo) sai como INFERRED", () => {
    const dto = serializeHermesApproval(record({ phone: "(11) 98765-4321" }));
    expect(dto.decision.channelConfidence).toBe("INFERRED");
  });

  it("WhatsApp confirmado sai como CONFIRMED", () => {
    const dto = serializeHermesApproval(record({ whatsapp: "5511999998888" }));
    expect(dto.decision.channelConfidence).toBe("CONFIRMED");
  });

  it("canal que não é WhatsApp nunca é inferido", () => {
    const dto = serializeHermesApproval(
      record({ phone: "(11) 3333-4444" }, "PHONE")
    );
    expect(dto.decision.channelConfidence).toBe("CONFIRMED");
  });

  it("decisão ANTIGA gravada sem o campo não mente dizendo CONFIRMED", () => {
    // Este é o ponto de derivar em vez de ler do payload: as linhas já no banco
    // não têm channelConfidence, e o default do schema é CONFIRMED. Se o
    // serializer confiasse no payload, todo lead inferido já persistido apareceria
    // como confirmado — exatamente o engano que a flag existe para evitar.
    const legacyPayload = {
      decision: {
        opportunityId: "11111111-1111-4111-8111-111111111111",
        priority: "HIGH",
        recommendedAction: "CONTACT",
        recommendedChannel: "WHATSAPP",
        recommendedService: "LANDING_PAGE",
        approach: { tone: "CONSULTATIVE", mainArgument: "Sem site", cta: "Posso mostrar?" },
        messageDraft: "Olá!"
      }
    };

    const dto = serializeHermesApproval(
      record({ phone: "(11) 98765-4321" }, "WHATSAPP", legacyPayload)
    );

    expect(dto.decision.channelConfidence).toBe("INFERRED");
  });

  it("aprovação humana continua obrigatória no canal inferido", () => {
    const dto = serializeHermesApproval(record({ phone: "(11) 98765-4321" }));
    expect(dto.decision.requiresApproval).toBe(true);
  });
});

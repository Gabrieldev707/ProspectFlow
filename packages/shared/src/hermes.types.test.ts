import { describe, expect, it } from "vitest";
import { hermesContactDecisionSchema } from "./hermes.types.js";

function decision(overrides: Record<string, unknown> = {}) {
  return {
    opportunityId: "11111111-1111-4111-8111-111111111111",
    priority: "HIGH",
    recommendedAction: "CONTACT",
    recommendedChannel: "WHATSAPP",
    recommendedService: "LANDING_PAGE",
    approach: {
      tone: "CONSULTATIVE",
      mainArgument: "Sem site próprio",
      cta: "Posso te mostrar?"
    },
    messageDraft: "Olá!",
    ...overrides
  };
}

describe("aprovação humana é estrutural, não uma convenção", () => {
  it("o schema NÃO CONSEGUE representar uma decisão sem aprovação", () => {
    // requiresApproval é z.literal(true): não existe decisão auto-disparável.
    // Não é uma regra que alguém possa esquecer de checar num if — é o tipo que
    // se recusa a existir. Vale para todo canal, inclusive o WhatsApp inferido.
    expect(() =>
      hermesContactDecisionSchema.parse(decision({ requiresApproval: false }))
    ).toThrow();
  });

  it("omitir o campo cai no default seguro (true), nunca em false", () => {
    expect(hermesContactDecisionSchema.parse(decision()).requiresApproval).toBe(true);
  });
});

describe("channelConfidence", () => {
  it("o default é CONFIRMED — decisão antiga sem o campo não vira 'inferida'", () => {
    expect(hermesContactDecisionSchema.parse(decision()).channelConfidence).toBe("CONFIRMED");
  });

  it("aceita INFERRED", () => {
    expect(
      hermesContactDecisionSchema.parse(decision({ channelConfidence: "INFERRED" }))
        .channelConfidence
    ).toBe("INFERRED");
  });

  it("recusa qualquer outro valor — nada de 'MAYBE' inventado depois", () => {
    expect(() =>
      hermesContactDecisionSchema.parse(decision({ channelConfidence: "MAYBE" }))
    ).toThrow();
  });
});

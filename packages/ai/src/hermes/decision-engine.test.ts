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
    // A saída obrigatória do modelo: de onde veio o piso.
    expect(decision.suggestedPriceRange?.assumptions.join(" ")).toMatch(/Piso:.*R\$ 40\/h/);
  });

  const contextFor = (service: string) =>
    builder.build({
      organizationId: "org-1",
      opportunity: { id: "opp-4", companyId: "company-4", score: 60, confidence: "HIGH", status: "NEW", recommendedService: service },
      company: { id: "company-4", name: "Barbearia do Zé", category: "Barbearia", whatsapp: "5511988887777" }
    });

  // ---------------------------------------------------------------------------
  // O lead da Receita: telefone preenchido, whatsapp SEMPRE null.
  //
  // Nenhuma fixture antiga tinha esse formato — todas já vinham com whatsapp em
  // E.164 —, e foi por isso que o bug passou. O canal caía em "PHONE" e o Hermes
  // mandava LIGAR para a barbearia, em vez de mandar mensagem, na fonte que hoje
  // é a principal do produto.
  // ---------------------------------------------------------------------------
  const receitaLead = (phone: string) =>
    builder.build({
      organizationId: "org-1",
      opportunity: { id: "opp-9", companyId: "company-9", score: 60, confidence: "HIGH", status: "NEW", recommendedService: "LANDING_PAGE" },
      company: { id: "company-9", name: "Barbearia do Zé", category: "Barbearia", phone, whatsapp: null }
    });

  it("lead da Receita com CELULAR é abordado por WhatsApp, não por ligação", () => {
    const decision = new HermesDecisionEngine().decide(receitaLead("(11) 98765-4321"));
    expect(decision.recommendedChannel).toBe("WHATSAPP");
  });

  it("declara que o WhatsApp foi inferido — o operador não pode ser enganado", () => {
    const decision = new HermesDecisionEngine().decide(receitaLead("(11) 98765-4321"));
    expect(decision.channelConfidence).toBe("INFERRED");
    expect(decision.risks.join(" ")).toMatch(/WhatsApp inferido/i);
    // Canal fraco não dispensa aprovação — dispensa NENHUMA, aliás.
    expect(decision.requiresApproval).toBe(true);
  });

  it("lead da Receita com FIXO continua sendo ligação — fixo não tem WhatsApp", () => {
    const decision = new HermesDecisionEngine().decide(receitaLead("(11) 3333-4444"));
    expect(decision.recommendedChannel).toBe("PHONE");
    expect(decision.risks.join(" ")).not.toMatch(/WhatsApp inferido/i);
  });

  it("WhatsApp confirmado segue o fluxo normal — sem marca de inferência", () => {
    const decision = new HermesDecisionEngine().decide(contextFor("LANDING_PAGE"));
    expect(decision.recommendedChannel).toBe("WHATSAPP");
    expect(decision.channelConfidence).toBe("CONFIRMED");
    expect(decision.risks.join(" ")).not.toMatch(/WhatsApp inferido/i);
  });

  it("canal que não é WhatsApp nunca é marcado como inferido", () => {
    const decision = new HermesDecisionEngine().decide(receitaLead("(11) 3333-4444"));
    expect(decision.recommendedChannel).toBe("PHONE");
    expect(decision.channelConfidence).toBe("CONFIRMED");
  });

  it("nunca propõe abaixo do piso real do operador", () => {
    const decision = new HermesDecisionEngine().decide(contextFor("LANDING_PAGE"));
    // Piso da LP simples: 24h × R$40 + 15% = R$ 1.104 → R$ 1.100.
    expect(decision.suggestedPriceRange!.min).toBeGreaterThanOrEqual(1100);
  });

  it("horas pessimistas elevam o piso (conflito conhecido da tabela)", () => {
    const padrao = new HermesDecisionEngine().decide(contextFor("LANDING_PAGE"));
    const pessimista = new HermesDecisionEngine({ hoursBasis: "pessimistic" }).decide(
      contextFor("LANDING_PAGE")
    );
    expect(pessimista.suggestedPriceRange!.min).toBeGreaterThan(padrao.suggestedPriceRange!.min);
  });

  it("na ABORDAGEM a confiança é sempre LOW — o escopo é desconhecido", () => {
    // O Hermes escreve a mensagem fria ANTES de qualquer conversa. Não sabe se
    // o cliente tem conteúdo, quer animação ou precisa de integração. Fingir
    // precisão aqui seria mentir.
    const decision = new HermesDecisionEngine().decide(contextFor("LANDING_PAGE"));
    expect(decision.suggestedPriceRange!.confidence).toBe("LOW");
    expect(decision.suggestedPriceRange!.assumptions.join(" ")).toMatch(/a confirmar em diagn/i);
  });

  it("informa o que NÃO está incluso no valor", () => {
    const decision = new HermesDecisionEngine().decide(contextFor("LANDING_PAGE"));
    expect(decision.suggestedPriceRange!.assumptions.join(" ")).toMatch(/Copywriting/);
  });

  it("NÃO recomenda serviço que o operador não vende", () => {
    // A tabela marca CRM como "não recomendar". O motor de recomendação ainda
    // pode sugeri-lo; o Hermes precisa recusar em vez de prometer o que não
    // entrega.
    const decision = new HermesDecisionEngine().decide(contextFor("CRM"));
    expect(decision.recommendedService).not.toBe("CRM");
    expect(decision.suggestedPriceRange!.min).toBeGreaterThan(0);
  });

  it("projeto sem teto sinaliza revisão manual em vez de inventar um máximo", () => {
    const decision = new HermesDecisionEngine().decide(contextFor("E_COMMERCE"));
    expect(decision.suggestedPriceRange!.assumptions.join(" ")).toMatch(
      /revisar escopo|não fecha sozinho|manual/i
    );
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

import { describe, expect, it } from "vitest";
import { RecommendedService } from "@prospectflow/shared";
import { getScopeSuggestion } from "./scope-templates.js";

/**
 * O template por servico e igual para todo mundo, e e isso que faz a proposta
 * parecer formulario preenchido. O item que muda a conversa e o que o dono
 * reconhece como problema DELE.
 */
describe("escopo por nicho", () => {
  const base = getScopeSuggestion(RecommendedService.INSTITUTIONAL_WEBSITE);

  it("pousada recebe reserva direta — o argumento contra a comissao da plataforma", () => {
    const escopo = getScopeSuggestion(
      RecommendedService.INSTITUTIONAL_WEBSITE,
      "Hotel e pousada"
    );
    const nomes = escopo.items.map((i) => i.name);
    expect(nomes).toContain("Reserva direta por WhatsApp");
    expect(nomes).toContain("Galeria de acomodações");
    expect(escopo.items.length).toBeGreaterThan(base.items.length);
  });

  it("clinica recebe convenios — a pergunta mais repetida no atendimento", () => {
    const nomes = getScopeSuggestion(
      RecommendedService.INSTITUTIONAL_WEBSITE,
      "Odontologia"
    ).items.map((i) => i.name);
    expect(nomes).toContain("Convênios atendidos");
    expect(nomes).toContain("Corpo clínico");
  });

  it("restaurante e advocacia nao recebem o escopo um do outro", () => {
    const restaurante = getScopeSuggestion(
      RecommendedService.INSTITUTIONAL_WEBSITE,
      "Restaurante e alimentação"
    ).items.map((i) => i.name);
    const advocacia = getScopeSuggestion(
      RecommendedService.INSTITUTIONAL_WEBSITE,
      "Advocacia"
    ).items.map((i) => i.name);

    expect(restaurante).toContain("Cardápio digital");
    expect(restaurante).not.toContain("Áreas de atuação");
    expect(advocacia).toContain("Perfil dos sócios");
    expect(advocacia).not.toContain("Cardápio digital");
  });

  it("o rotulo da Receita vem de fonte externa: acento e caixa nao podem quebrar", () => {
    for (const rotulo of ["hotel e pousada", "HOTEL E POUSADA", "  Hotel e Pousada  "]) {
      const nomes = getScopeSuggestion(
        RecommendedService.INSTITUTIONAL_WEBSITE,
        rotulo
      ).items.map((i) => i.name);
      expect(nomes, rotulo).toContain("Reserva direta por WhatsApp");
    }
  });

  it("nicho desconhecido ou ausente NAO inventa item", () => {
    for (const nicho of [null, undefined, "Fabricacao de parafusos"]) {
      const escopo = getScopeSuggestion(
        RecommendedService.INSTITUTIONAL_WEBSITE,
        nicho
      );
      expect(escopo.items).toEqual(base.items);
    }
  });

  it("o escopo base vem primeiro — o pacote padrao continua sendo o padrao", () => {
    const escopo = getScopeSuggestion(
      RecommendedService.INSTITUTIONAL_WEBSITE,
      "Hotel e pousada"
    );
    expect(escopo.items.slice(0, base.items.length)).toEqual(base.items);
  });
});

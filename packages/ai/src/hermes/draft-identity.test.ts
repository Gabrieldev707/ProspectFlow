import { describe, expect, it } from "vitest";
import { parseSafeDraft } from "./draft-provider.js";

/**
 * Regressao de um caso REAL de producao: o modelo devolveu
 *
 *   "Tudo bem? Meu nome e Hermes e eu trabalho com criacao de landing pages...
 *    Atenciosamente, Hermes"
 *
 * Hermes e o motor de decisao, nao uma pessoa. Enviar isso apresentaria o
 * operador como alguem que nao existe e vazaria o nome da ferramenta interna
 * para o cliente. As guardas anteriores cobriam link, preco e contato
 * inventado — identidade inventada passava direto.
 */
const contexto = {
  company: { name: "BEBUS BAR & RESTAURANTE", city: "SOLANEA", state: "PB" }
} as never;

function draft(messageDraft: string, followUpDraft = "Retomando o contato.") {
  return JSON.stringify({ messageDraft, followUpDraft });
}

describe("guardas de identidade no rascunho", () => {
  it("rejeita o nome do sistema na mensagem", () => {
    expect(() =>
      parseSafeDraft(draft("Olá! Meu nome é Hermes e trabalho com sites."), contexto)
    ).toThrow(/SYSTEM_NAME_LEAK/);

    expect(() =>
      parseSafeDraft(draft("Olá! Posso mostrar uma ideia?", "Atenciosamente, Hermes"), contexto)
    ).toThrow(/SYSTEM_NAME_LEAK/);
  });

  it("rejeita apresentacao pessoal — quem assina e o operador, depois de aprovar", () => {
    for (const texto of [
      "Olá! Me chamo Lucas e faço sites para restaurantes.",
      "Oi, sou o responsável pela criação de sites aqui da região."
    ]) {
      expect(() => parseSafeDraft(draft(texto), contexto), texto).toThrow(
        /INVENTED_IDENTITY/
      );
    }
  });

  it("rejeita equipe que nao existe", () => {
    for (const texto of [
      "Nosso time notou que vocês não têm site.",
      "Nossa equipe pode ajudar com isso.",
      "Nossa agência trabalha com negócios locais."
    ]) {
      expect(() => parseSafeDraft(draft(texto), contexto), texto).toThrow(
        /FAKE_TEAM/
      );
    }
  });

  it("aceita a mensagem correta: sem assinatura, sem equipe, sem nome do sistema", () => {
    const ok = parseSafeDraft(
      draft(
        "Olá! Vi que a BEBUS BAR & RESTAURANTE não tem site próprio. Posso te mostrar uma ideia rápida, sem compromisso?",
        "Retomando o contato. Se não for prioridade agora, tudo bem."
      ),
      contexto
    );
    expect(ok.messageDraft).toContain("BEBUS");
  });
});

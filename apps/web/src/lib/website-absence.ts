/**
 * Quão confiável é a afirmação "esta empresa não tem site".
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * POR QUE ISTO EXISTE
 *
 * `NOT_FOUND_AFTER_SEARCH` significa apenas: o Serper rodou DUAS queries de
 * busca e nenhum candidato passou nas provas de posse. A tela chamava isso de
 * "Sem site (confirmado)".
 *
 * Em 01/08/2026 medimos: de 400 empresas com esse status — as de MAIOR score da
 * base, justamente as que seriam abordadas primeiro — **180 tinham site**. 45%
 * de falso positivo no sinal que vale +30 pontos e sustenta a tese de venda
 * inteira.
 *
 *   POUSADA DA TORRE        → pousadadatorre.com.br
 *   TEJO E TORRES ADVOCACIA → tejoetorres.com
 *   ORAL SAUDE              → clinicaoralsaude.com.br
 *
 * Abrir uma ligação com "reparei que vocês não têm site" para quem tem site
 * queima o lead na primeira frase.
 *
 * O Google Maps (Serper /places) conhece o site quando a busca não acha. Quem
 * passou pelos dois conferiu duas vezes; quem passou só pela busca tem uma
 * afirmação que erra quase metade das vezes. São coisas diferentes e a tela
 * precisa dizer qual é qual.
 * ─────────────────────────────────────────────────────────────────────────────
 */

export type WebsiteAbsenceTone = "found" | "confirmed" | "weak" | "unknown";

export interface WebsiteAbsenceLabel {
  label: string;
  tone: WebsiteAbsenceTone;
  /** Texto de apoio — o operador precisa saber se pode usar isso no pitch. */
  hint: string;
  /** `false` ⇒ confira antes de abrir a conversa com "vocês não têm site". */
  safeToPitch: boolean;
}

interface WebsiteAbsenceInput {
  websiteUrl: string | null;
  websiteStatus: string;
  /**
   * Nota do Google. É o vestígio de que a empresa passou pela consulta ao
   * Maps — o passo que contradiz a ausência quando ela é falsa.
   */
  rating: number | null;
}

export function websiteAbsence(company: WebsiteAbsenceInput): WebsiteAbsenceLabel {
  if (company.websiteUrl) {
    return {
      label: "Site encontrado",
      tone: "found",
      hint: "A empresa tem site. O argumento aqui é redesign, SEO ou conversão.",
      safeToPitch: false
    };
  }

  if (company.websiteStatus === "NOT_FOUND_AFTER_SEARCH") {
    if (company.rating !== null) {
      return {
        label: "Sem site · conferido 2×",
        tone: "confirmed",
        hint: "Busca e Google Maps concordam que não há site. Pode usar no pitch.",
        safeToPitch: true
      };
    }
    return {
      label: "Sem site · só pela busca",
      tone: "weak",
      hint:
        "Só a busca verificou, e ela erra 45% das vezes (medido em 400 empresas). " +
        "Confira no Google antes de dizer que a empresa não tem site.",
      safeToPitch: false
    };
  }

  return {
    label: "Site não verificado",
    tone: "unknown",
    hint: "Ninguém checou ainda. Ausência não verificada nunca é argumento.",
    safeToPitch: false
  };
}

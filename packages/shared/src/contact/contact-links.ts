/**
 * Construtores de link de contato — fonte única.
 *
 * Antes existiam quatro: HermesApprovalDrawer, ContactActionButtons,
 * CompaniesPage e hermes-api. Cada um com um regex próprio, e todos capazes de
 * produzir um link quebrado a partir de um telefone perfeitamente válido.
 */

import { isBrazilianMobile, toE164BR } from "./phone-br.js";

/** O que sabemos sobre a possibilidade de falar com a empresa no WhatsApp. */
export interface WhatsappTarget {
  /** Dígitos E.164, prontos para o wa.me. */
  number: string;
  /**
   * true  = alguém publicou um link de WhatsApp (evidência direta).
   * false = é um celular e celular de PME costuma ter WhatsApp — inferência.
   *
   * A distinção importa: o Hermes deve poder abordar o inferido, mas o operador
   * precisa saber que ninguém confirmou. Tratar não-confirmado como inexistente
   * era o que deixava todo lead da Receita fora do WhatsApp.
   */
  confirmed: boolean;
}

export interface ContactableCompany {
  phone?: string | null;
  whatsapp?: string | null;
  email?: string | null;
  instagramUrl?: string | null;
}

/**
 * Decide por qual número falar no WhatsApp.
 *
 * A Receita entrega telefone e nunca whatsapp — sem este fallback, a fonte
 * principal de leads jamais é abordada pelo canal principal do produto.
 */
export function resolveWhatsappTarget(
  company: ContactableCompany
): WhatsappTarget | null {
  const confirmed = toE164BR(company.whatsapp);
  if (confirmed) return { number: confirmed, confirmed: true };

  // Fixo não recebe WhatsApp: só celular vira candidato inferido.
  if (isBrazilianMobile(company.phone)) {
    return { number: toE164BR(company.phone)!, confirmed: false };
  }

  return null;
}

/** https://wa.me/5511987654321?text=... — null se o número não for válido. */
export function whatsappHref(
  raw: string | null | undefined,
  message?: string
): string | null {
  const number = toE164BR(raw);
  if (!number) return null;
  const query = message?.trim() ? `?text=${encodeURIComponent(message.trim())}` : "";
  return `https://wa.me/${number}${query}`;
}

/**
 * tel:+5511987654321 (RFC 3966).
 *
 * O código antigo interpolava o telefone cru: `tel:(11) 98765-4321`, com
 * parênteses e espaço — URI inválida que discadores Android recusam.
 */
export function telHref(raw: string | null | undefined): string | null {
  const number = toE164BR(raw);
  return number ? `tel:+${number}` : null;
}

export function mailtoHref(
  email: string | null | undefined,
  body?: string
): string | null {
  const address = email?.trim();
  if (!address) return null;
  const query = body?.trim() ? `?body=${encodeURIComponent(body.trim())}` : "";
  return `mailto:${address}${query}`;
}

/**
 * Garante o esquema na URL.
 *
 * normalizeUrl() grava "instagram.com/loja" sem protocolo. Se esse valor chegar
 * num href, o navegador o trata como caminho RELATIVO e navega para
 * /app/radar/instagram.com/loja dentro do próprio SPA.
 */
export function externalHref(raw: string | null | undefined): string | null {
  const value = raw?.trim();
  if (!value) return null;
  return /^https?:\/\//i.test(value) ? value : `https://${value}`;
}

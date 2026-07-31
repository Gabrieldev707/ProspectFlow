/**
 * Normalização de telefone brasileiro para E.164.
 *
 * Existia em duas cópias (packages/database e apps/worker/extractors) e em mais
 * quatro construtores de link espalhados pelo front, cada um com um regex
 * diferente. O resultado eram links `wa.me/11987654321` — sem o código do país,
 * que o WhatsApp rejeita. Esta é a única fonte de verdade.
 *
 * Formato E.164 brasileiro: 55 + DDD(2) + assinante(8 fixo | 9 móvel).
 *   fixo:  55 11 3333-4444  -> 551133334444  (12 dígitos)
 *   móvel: 55 11 98765-4321 -> 5511987654321 (13 dígitos)
 */

/** DDDs realmente em uso. Serve para rejeitar lixo como "0000000000". */
const VALID_AREA_CODES = new Set([
  11, 12, 13, 14, 15, 16, 17, 18, 19,
  21, 22, 24, 27, 28,
  31, 32, 33, 34, 35, 37, 38,
  41, 42, 43, 44, 45, 46, 47, 48, 49,
  51, 53, 54, 55,
  61, 62, 63, 64, 65, 66, 67, 68, 69,
  71, 73, 74, 75, 77, 79,
  81, 82, 83, 84, 85, 86, 87, 88, 89,
  91, 92, 93, 94, 95, 96, 97, 98, 99
]);

/** 0800/0300/0500/0900: não têm DDD e não recebem WhatsApp. */
const NON_GEOGRAPHIC = /^0[3589]00/;

function isValidAreaCode(digits: string): boolean {
  return VALID_AREA_CODES.has(Number(digits.slice(0, 2)));
}

/**
 * Devolve os dígitos E.164 (sem "+") ou null se o número não for um telefone
 * brasileiro válido.
 *
 * O comprimento decide antes do prefixo — e isso importa: "55999998888" tem 11
 * dígitos e é um CELULAR do DDD 55 (Santa Maria), não um número já com código
 * de país. Olhar o prefixo "55" primeiro corromperia a cidade inteira.
 */
export function toE164BR(raw: string | null | undefined): string | null {
  if (!raw) return null;

  let digits = raw.replace(/\D/g, "");
  if (!digits) return null;

  // Não-geográfico nunca vira contato de prospecção.
  if (NON_GEOGRAPHIC.test(digits)) return null;

  // Prefixo internacional discado ("00 55 ...").
  if (digits.startsWith("00")) digits = digits.slice(2);

  // Prefixo de tronco nacional ("0" + DDD + número).
  if (digits.length >= 11 && digits.startsWith("0")) digits = digits.slice(1);

  // Já vem com código do país.
  if (digits.length === 13 && digits.startsWith("55")) {
    const national = digits.slice(2);
    return isValidAreaCode(national) && /^9\d{8}$/.test(national.slice(2))
      ? digits
      : null;
  }
  if (digits.length === 12 && digits.startsWith("55")) {
    const national = digits.slice(2);
    return isValidAreaCode(national) && /^[2-5]\d{7}$/.test(national.slice(2))
      ? digits
      : null;
  }

  // Formato nacional: DDD + assinante.
  if (digits.length === 11) {
    return isValidAreaCode(digits) && /^9\d{8}$/.test(digits.slice(2))
      ? `55${digits}`
      : null;
  }
  if (digits.length === 10) {
    if (!isValidAreaCode(digits)) return null;
    const subscriber = digits.slice(2);

    // Fixo: 8 dígitos começando em 2-5.
    if (/^[2-5]\d{7}$/.test(subscriber)) return `55${digits}`;

    // CELULAR NO FORMATO ANTIGO — o que destrava a base da Receita.
    //
    // Antes de 2016 o celular tinha 8 dígitos e começava em 6, 7, 8 ou 9. A
    // ANATEL acrescentou o nono dígito (um "9" na frente do assinante) e os
    // cadastros feitos antes disso NUNCA foram atualizados: a Receita está
    // cheia de "(83) 9356-2061".
    //
    // Sem esta regra o número era descartado como invalido — nem celular, nem
    // fixo — e o lead caía para e-mail, o pior canal para PME do interior.
    // Medido na base: leads com telefone de celular apareciam com canal EMAIL.
    //
    // A conversão é INFERÊNCIA, não confirmação: é a regra oficial de migração,
    // mas a linha pode ter mudado de dono. Quem consome recebe
    // `confirmed: false` em `resolveWhatsappTarget` e revisa antes de enviar.
    if (/^[6-9]\d{7}$/.test(subscriber)) return `55${digits.slice(0, 2)}9${subscriber}`;

    return null;
  }

  return null;
}

/**
 * Celular brasileiro: 9 dígitos de assinante começando em 9.
 *
 * É esta função que destrava a Receita: ela entrega telefone mas nunca confirma
 * WhatsApp, e um celular de PME no Brasil é WhatsApp na prática.
 */
export function isBrazilianMobile(raw: string | null | undefined): boolean {
  const e164 = toE164BR(raw);
  return e164 !== null && e164.length === 13;
}

/** Exibição amigável: +55 (11) 98765-4321. Devolve o original se não normalizar. */
export function formatPhoneBR(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const e164 = toE164BR(raw);
  if (!e164) return raw.trim() || null;

  const area = e164.slice(2, 4);
  const subscriber = e164.slice(4);
  const middle = subscriber.slice(0, subscriber.length - 4);
  const last = subscriber.slice(-4);
  return `+55 (${area}) ${middle}-${last}`;
}

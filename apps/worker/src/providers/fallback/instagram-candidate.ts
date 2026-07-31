/**
 * Extração do PERFIL de Instagram a partir de resultados de busca do Google.
 *
 * NÃO fazemos scraping do Instagram: `instagram.com/{perfil}` responde com
 * login wall para requisições não autenticadas, e raspar exigiria uma sessão
 * logada — justamente a conta usada para abordar os leads. O que usamos é o
 * ÍNDICE DO GOOGLE (via Serper), que já devolve:
 *
 *   - a URL do perfil  → vira canal de contato (Hermes já suporta DM)
 *   - o snippet da bio → costuma conter telefone, linktree, "agende pelo WhatsApp"
 *
 * O perfil é o ativo: uma empresa sem telefone mas com Instagram deixa de ser
 * lead morto e passa a ser abordável.
 */

/** Segmentos que não são perfis (posts, reels, páginas institucionais da Meta). */
const RESERVED_HANDLES = new Set([
  "p",
  "reel",
  "reels",
  "explore",
  "stories",
  "tv",
  "accounts",
  "directory",
  "about",
  "developer",
  "legal",
  "privacy",
  "terms",
  "help",
  "web",
  "direct",
  "challenge"
]);

const PROFILE_PATTERN =
  /^https?:\/\/(?:www\.)?instagram\.com\/([A-Za-z0-9._]{1,30})\/?$/i;

export interface InstagramProfile {
  handle: string;
  profileUrl: string;
}

/**
 * Aceita apenas URLs de perfil canônicas. Query string é descartada (o Google
 * costuma anexar `?hl=pt-br`), mas caminhos como `/p/{id}` são rejeitados —
 * um post não é um canal de contato.
 */
export function parseInstagramProfile(rawUrl: string): InstagramProfile | null {
  let withoutQuery: string;
  try {
    const parsed = new URL(rawUrl);
    withoutQuery = `${parsed.origin}${parsed.pathname}`;
  } catch {
    return null;
  }

  const match = PROFILE_PATTERN.exec(withoutQuery);
  if (!match) return null;

  const handle = match[1]!.toLowerCase();
  if (RESERVED_HANDLES.has(handle)) return null;
  // Handles só de pontos/underscores não existem.
  if (!/[a-z0-9]/.test(handle)) return null;

  return { handle, profileUrl: `https://www.instagram.com/${handle}` };
}

/**
 * A bio costuma vir no snippet depois de um separador de métricas
 * ("1,234 Followers · 56 Following · ..."). Guardamos o snippet inteiro:
 * o Hermes é quem decide o que é útil, e truncar aqui perderia telefone.
 */
export function extractBioSnippet(snippet: string): string | null {
  const trimmed = snippet.trim();
  return trimmed.length > 0 ? trimmed : null;
}

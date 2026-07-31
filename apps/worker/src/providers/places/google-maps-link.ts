/**
 * Deep-link para a ficha da empresa no Google Maps.
 *
 * Isto NÃO é scraping: monta-se a URL pública de busca do Maps a partir de
 * dados que já temos (nome + endereço). Serve para verificação humana — o
 * operador abre, confere e, se quiser, registra o contato manualmente como
 * EvidenceSource.MANUAL.
 *
 * Providers que já entregam a URL oficial (Google Places → `googleMapsUri`)
 * têm precedência: só preenchemos quando o campo vem vazio.
 */

const MAPS_SEARCH_ENDPOINT = "https://www.google.com/maps/search/?api=1&query=";

interface GoogleMapsLinkParts {
  name: string;
  addressLine?: string | null;
  district?: string | null;
  city?: string | null;
  state?: string | null;
}

/**
 * Monta a query mais específica possível sem repetir termos: nome + endereço.
 * Quanto mais preciso o texto, maior a chance de o Maps abrir direto na ficha
 * da empresa em vez de uma lista de resultados.
 */
export function buildGoogleMapsSearchUrl(parts: GoogleMapsLinkParts): string | null {
  const name = parts.name?.trim();
  if (!name) return null;

  const seen = new Set<string>();
  const terms = [name, parts.addressLine, parts.district, parts.city, parts.state]
    .map((term) => term?.trim())
    .filter((term): term is string => Boolean(term))
    .filter((term) => {
      const key = term.toLocaleLowerCase("pt-BR");
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

  return `${MAPS_SEARCH_ENDPOINT}${encodeURIComponent(terms.join(", "))}`;
}

/**
 * Preserva a URL oficial do provider quando existir; caso contrário, deriva.
 */
export function resolveGoogleMapsUrl(
  providerUrl: string | null | undefined,
  parts: GoogleMapsLinkParts
): string | null {
  return providerUrl?.trim() || buildGoogleMapsSearchUrl(parts);
}

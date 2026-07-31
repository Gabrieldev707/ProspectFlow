/**
 * Enriquecimento pelo endpoint /places do Serper (dados do Google Maps).
 *
 * POR QUE ISSO EXISTE
 *
 * O `/search` (índice orgânico) resolve "achar o site", mas não devolve porte.
 * A Receita, por sua vez, dá contato e CNAE oficiais — e nenhum sinal de
 * movimento. O resultado era um Radar em que TODO lead valia o mesmo: sem
 * `rating` nem `reviewsCount`, o scoring não consegue separar a clínica cheia
 * do CNPJ que só existe no papel.
 *
 * O `/places` fecha essa lacuna: devolve nota, quantidade de avaliações e o
 * `website` que o Google associa ao estabelecimento.
 *
 * O SEGUNDO PROBLEMA, MAIS GRAVE
 *
 * Uma auditoria de 12 leads marcados como `NOT_FOUND_AFTER_SEARCH` encontrou
 * sites reais em pelo menos 3 deles (ex.: `almeidaadvs.com.br` para "ALMEIDA
 * ADVOGADOS" — o domínio abrevia o nome e não passou na prova de posse por
 * similaridade). Abordar essa empresa dizendo "vi que vocês não têm site"
 * queima o lead na primeira frase.
 *
 * Por isso este módulo também serve de CONTRAPROVA: quando o Google associa um
 * site de verdade ao estabelecimento, a ausência deixa de estar confirmada.
 *
 * CUIDADO QUE O CÓDIGO PRECISA TER: o campo `website` do Google frequentemente
 * aponta para Instagram/Facebook/Linktree. Isso NÃO é um site — é justamente o
 * perfil de quem só tem rede social, o melhor lead da base. Tratar como site
 * descartaria bons leads; tratar como site próprio produziria pitch falso.
 * As duas coisas são erradas, e por isso são separadas aqui.
 */

import { isKnownDirectoryDomain } from "./directory-heuristic.js";

const SERPER_PLACES_URL = "https://google.serper.dev/places";

export interface SerperPlaceRaw {
  title?: string;
  address?: string;
  website?: string;
  phoneNumber?: string;
  rating?: number;
  ratingCount?: number;
  category?: string;
}

export interface PlacesEnrichment {
  /** Nome do estabelecimento como o Google conhece. */
  title: string | null;
  rating: number | null;
  reviewsCount: number | null;
  /** Site institucional de verdade (já descartadas as redes sociais). */
  websiteUrl: string | null;
  /** Perfil social que o Google devolveu no lugar do site. */
  socialUrl: string | null;
  phone: string | null;
  /**
   * `true` quando o Google associa um SITE REAL ao estabelecimento. Nesse caso
   * a ausência de site NÃO pode continuar marcada como verificada.
   */
  contradictsVerifiedAbsence: boolean;
}

/**
 * O `website` do Google não é site próprio quando aponta para rede social,
 * diretório ou perfil hospedado na plataforma de um terceiro.
 *
 * Reusa a lista do `directory-heuristic`, que já é a fonte de verdade do
 * projeto — manter uma segunda lista aqui garantiria que uma delas ficasse
 * desatualizada.
 */
export function isSocialUrl(url: string): boolean {
  try {
    return isKnownDirectoryDomain(new URL(url).hostname);
  } catch {
    return false;
  }
}

/**
 * Converte a resposta bruta do /places no que o pipeline consome.
 *
 * Rating 0 é descartado: o Google devolve 0 tanto para "sem avaliação" quanto
 * para nota zero, e tratar ausência como nota péssima puniria o lead por um
 * dado que não existe.
 */
export function toPlacesEnrichment(place: SerperPlaceRaw | null | undefined): PlacesEnrichment | null {
  if (!place) return null;

  const rawWebsite = typeof place.website === "string" ? place.website.trim() : "";
  const social = rawWebsite && isSocialUrl(rawWebsite) ? rawWebsite : null;
  const website = rawWebsite && !social ? rawWebsite : null;

  const rating =
    typeof place.rating === "number" && place.rating > 0 ? place.rating : null;
  const reviewsCount =
    typeof place.ratingCount === "number" && place.ratingCount > 0
      ? place.ratingCount
      : null;

  return {
    title: place.title?.trim() || null,
    rating,
    reviewsCount,
    websiteUrl: website,
    socialUrl: social,
    phone: place.phoneNumber?.trim() || null,
    contradictsVerifiedAbsence: website !== null
  };
}

export interface SerperPlacesOptions {
  apiKey: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

export class SerperPlacesEnricher {
  private readonly apiKey: string;
  private readonly timeoutMs: number;
  private readonly fetchFn: typeof fetch;

  constructor(options: SerperPlacesOptions) {
    this.apiKey = options.apiKey;
    this.timeoutMs = options.timeoutMs ?? 15_000;
    this.fetchFn = options.fetchFn ?? fetch;
  }

  /**
   * Consulta o Google Maps pelo nome + cidade. Uma consulta por empresa: cada
   * chamada consome crédito pago, então não há tentativa múltipla de variações.
   */
  async enrich(
    name: string,
    city: string | null,
    state: string | null
  ): Promise<PlacesEnrichment | null> {
    const query = [name, city, state].filter(Boolean).join(" ");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetchFn(SERPER_PLACES_URL, {
        method: "POST",
        signal: controller.signal,
        headers: { "X-API-KEY": this.apiKey, "Content-Type": "application/json" },
        body: JSON.stringify({ q: query, gl: "br", hl: "pt-br" })
      });
      if (!response.ok) return null;
      const payload = (await response.json()) as { places?: SerperPlaceRaw[] };
      return toPlacesEnrichment(payload.places?.[0]);
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
}

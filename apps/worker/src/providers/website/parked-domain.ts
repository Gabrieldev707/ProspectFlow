/**
 * Detecção de domínio parkeado / site "em construção".
 *
 * Comercialmente este é o lead mais quente que existe: a empresa JÁ PAGOU pelo
 * domínio, já entendeu que precisa de presença digital — e não tem site. Não é
 * preciso convencê-la do problema, só entregar a solução.
 *
 * É diferente de "não tem site" (NOT_FOUND_AFTER_SEARCH) e de "site ruim":
 * aqui existe um site, ele responde 200, mas não tem conteúdo de negócio.
 */

/** Marcas de páginas de estacionamento de registradores e construtores. */
const PARKING_MARKERS: RegExp[] = [
  /\bdom[íi]nio\s+(?:est[áa]\s+)?(?:registrado|estacionado|dispon[íi]vel)\b/i,
  /\bem\s+constru[çc][ãa]o\b/i,
  /\bsite\s+em\s+breve\b/i,
  /\bem\s+breve\b/i,
  /\bcoming\s+soon\b/i,
  /\bunder\s+construction\b/i,
  /\bthis\s+domain\s+is\s+(?:for\s+sale|parked)\b/i,
  /\bdomain\s+(?:for\s+sale|parked|is\s+available)\b/i,
  /\bbuy\s+this\s+domain\b/i,
  /\bdefault\s+web\s+site\s+page\b/i,
  /\bwelcome\s+to\s+nginx\b/i,
  /\bapache2?\s+(?:ubuntu\s+)?default\s+page\b/i,
  /\bfuturo\s+site\s+de\b/i,
  /\bsite\s+em\s+manuten[çc][ãa]o\b/i,
  /\baguarde[,.]?\s+em\s+breve\b/i
];

/** Registradores/parqueadores conhecidos aparecendo no HTML. */
const PARKING_VENDORS: RegExp[] = [
  /sedoparking/i,
  /bodis\.com/i,
  /parkingcrew/i,
  /afternic/i,
  /dan\.com/i,
  /hugedomains/i,
  /registro\.br[^<]{0,40}dom[íi]nio/i
];

export interface ParkedDomainVerdict {
  isParked: boolean;
  reason: string | null;
}

/**
 * Um site real de empresa tem conteúdo. Combinamos três sinais:
 *   1. frase típica de parking / "em construção"
 *   2. HTML de parqueador conhecido
 *   3. página praticamente sem texto e sem links internos (casca vazia)
 */
export function detectParkedDomain(input: {
  html: string;
  visibleText: string;
  internalLinkCount: number;
}): ParkedDomainVerdict {
  const text = input.visibleText.trim();

  for (const marker of PARKING_MARKERS) {
    if (marker.test(text)) {
      return { isParked: true, reason: "Página de domínio parkeado ou site em construção" };
    }
  }

  for (const vendor of PARKING_VENDORS) {
    if (vendor.test(input.html)) {
      return { isParked: true, reason: "Domínio estacionado em serviço de parking" };
    }
  }

  // Casca vazia: quase nenhum texto e nenhuma navegação. Um site institucional
  // real, por pior que seja, tem mais que isso.
  if (text.length < 120 && input.internalLinkCount === 0) {
    return { isParked: true, reason: "Página sem conteúdo de negócio (casca vazia)" };
  }

  return { isParked: false, reason: null };
}

/**
 * Ano de copyright no rodapé — proxy de "quando esse site foi mexido pela
 * última vez". Vira argumento direto: "seu site é de 2016".
 */
export function detectSiteYear(visibleText: string): number | null {
  const currentYear = new Date().getFullYear();
  const years: number[] = [];

  // Pega TODOS os anos na janela logo após o marcador de copyright. Capturar
  // só o primeiro erraria em intervalos como "© 2014-2019" (o site foi mexido
  // em 2019, não em 2014). A janela para na primeira letra, para não varrer o
  // resto do rodapé.
  for (const marker of visibleText.matchAll(/(?:©|&copy;|copyright)([^a-z]{0,30})/gi)) {
    for (const found of (marker[1] ?? "").matchAll(/\d{4}/g)) {
      const year = Number(found[0]);
      if (year >= 1995 && year <= currentYear) years.push(year);
    }
  }

  return years.length > 0 ? Math.max(...years) : null;
}

/** Site parado há muito tempo é argumento de venda. */
export function isStaleSite(year: number | null, staleAfterYears = 3): boolean {
  if (year === null) return false;
  return new Date().getFullYear() - year >= staleAfterYears;
}

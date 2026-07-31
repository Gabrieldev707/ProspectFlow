/**
 * Detecção de agregadores/diretórios.
 *
 * Uma lista fixa de domínios NUNCA cobre o long tail brasileiro (ruasdobrasil,
 * apontador, econodata, cnpj.biz, hotfrog, cylex, guias regionais...). Por isso
 * combinamos duas camadas:
 *
 *   1. Lista de domínios conhecidos (rápida, precisa).
 *   2. Heurística estrutural: uma página que LISTA empresas não é o site
 *      institucional de UMA empresa.
 *
 * Isto é crítico: um diretório que exiba o telefone correto da empresa somava
 * pontos suficientes para ser ACEITO como "site oficial" — foi assim que um
 * site de listagem de ruas virou o website de uma clínica.
 */

const DIRECTORY_DOMAINS = [
  // Redes e marketplaces
  "facebook.com",
  "instagram.com",
  "linkedin.com",
  "youtube.com",
  "twitter.com",
  "x.com",
  "tiktok.com",
  "ifood.com.br",
  "foursquare.com",
  "yelp.com",
  "tripadvisor.com",
  "tripadvisor.com.br",
  // Diretórios / guias / agregadores de CNPJ
  "doctoralia.com.br",
  "guiamais.com.br",
  "solutudo.com.br",
  "telelistas.net",
  "apontador.com.br",
  "ruasdobrasil.com.br",
  // Mesmo diretório, outro domínio — o long tail muda de casa, a lista precisa
  // acompanhar (encontrado em produção como ruas-brasil.openalfa.com).
  "openalfa.com",
  "econodata.com.br",
  "cnpj.biz",
  "cnpja.com",
  "casadosdados.com.br",
  "empresascnpj.com",
  "consultacnpj.com",
  "hotfrog.com.br",
  "cylex.com.br",
  "kekanto.com.br",
  "guiafacil.com",
  "encontraempresas.com.br",
  "informecadastro.com.br",
  "boaconsulta.com",
  "gupy.io",
  "reclameaqui.com.br",
  // Perfis em plataforma de terceiro. Parecem site (domínio próprio no
  // subdomínio, conteúdo da empresa), mas a empresa NÃO tem site — ela tem
  // uma página dentro do produto de outra pessoa. Tratar como site descarta
  // exatamente o lead que queremos: quem depende de plataforma alheia.
  "jusbrasil.com.br",
  "imedicina.com.br",
  "odontologia.net.br",
  "meudoutor.com",
  "agendarconsulta.com",
  "clinicorp.com",
  "simpleodonto.com.br",
  "linktr.ee",
  "linktree.com",
  "beacons.ai",
  "bio.link",
  "wa.me",
  "api.whatsapp.com",
  "negocio.site",
  "business.site",
  "wixsite.com",
  "blogspot.com",
  "wordpress.com",
  // Mapas / navegação (não são o site da empresa)
  "google.com",
  "waze.com",
  "bing.com"
];

/** Caminhos típicos de página de listagem, não de site institucional. */
const DIRECTORY_PATH_PATTERNS: RegExp[] = [
  /\/empresas?\//i,
  /\/estabelecimentos?\//i,
  /\/cnpj\//i,
  /\/guia\//i,
  /\/listas?\//i,
  /\/telefones?\//i,
  /\/enderecos?\//i,
  /\/locais?\//i,
  /\/categoria\//i,
  /\/busca\//i,
  /\/perto-de\//i
];

/** Títulos que denunciam página de diretório. */
const DIRECTORY_TITLE_PATTERNS: RegExp[] = [
  /telefone\s+e\s+endere[çc]o/i,
  /endere[çc]o\s+e\s+telefone/i,
  /\blista\s+de\b/i,
  /\bguia\s+comercial\b/i,
  /\bencontre\b.*\b(perto|pr[óo]xim)/i,
  /\bas\s+melhores\b.*\bem\b/i,
  /\bcnpj\b.*\bconsulta\b/i,
  /\bconsulta\b.*\bcnpj\b/i
];

const PHONE_PATTERN = /(?:\+?55\s*)?\(?\d{2}\)?\s*\d{4,5}[-\s]?\d{4}/g;

export interface DirectoryVerdict {
  isDirectory: boolean;
  reason: string | null;
}

export function isKnownDirectoryDomain(hostname: string): boolean {
  const normalized = hostname.replace(/^www\./, "").toLowerCase();
  return DIRECTORY_DOMAINS.some(
    (domain) => normalized === domain || normalized.endsWith(`.${domain}`)
  );
}

/**
 * Combina lista conhecida + heurística estrutural.
 *
 * O sinal mais forte da heurística é a densidade de telefones: uma página que
 * exibe 3+ telefones distintos está listando várias empresas, não sendo o site
 * de uma só.
 */
export function looksLikeDirectory(input: {
  url: string;
  title: string;
  snippet: string;
}): DirectoryVerdict {
  let hostname: string;
  let pathname: string;
  try {
    const parsed = new URL(input.url);
    hostname = parsed.hostname;
    pathname = parsed.pathname;
  } catch {
    return { isDirectory: false, reason: null };
  }

  if (isKnownDirectoryDomain(hostname)) {
    return { isDirectory: true, reason: "Domínio de diretório ou rede social conhecido" };
  }

  if (DIRECTORY_PATH_PATTERNS.some((pattern) => pattern.test(pathname))) {
    return { isDirectory: true, reason: "URL com padrão de página de listagem" };
  }

  if (DIRECTORY_TITLE_PATTERNS.some((pattern) => pattern.test(input.title))) {
    return { isDirectory: true, reason: "Título com padrão de diretório" };
  }

  const phones = new Set(
    (input.snippet.match(PHONE_PATTERN) ?? []).map((phone) => phone.replace(/\D/g, ""))
  );
  if (phones.size >= 3) {
    return {
      isDirectory: true,
      reason: "Página lista múltiplos telefones (agregador de empresas)"
    };
  }

  return { isDirectory: false, reason: null };
}

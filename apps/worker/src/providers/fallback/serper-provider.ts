import {
  type CandidateMatchResult,
  type SearchCompanyParams,
  type SearchFallbackProvider
} from "@prospectflow/shared";
import { looksLikeDirectory } from "./directory-heuristic.js";
import { extractBioSnippet, parseInstagramProfile } from "./instagram-candidate.js";

const SERPER_URL = "https://google.serper.dev/search";

const BRAZILIAN_STATES = new Set([
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT",
  "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO",
  "RR", "SC", "SP", "SE", "TO"
]);

interface SerperOrganicResult {
  link?: string;
  title?: string;
  snippet?: string;
}

interface SerperResponse {
  organic?: SerperOrganicResult[];
}

export interface SerperSearchProviderOptions {
  apiKey: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

function normalizedText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function compact(value: string): string {
  return normalizedText(value).replace(/\s+/g, "");
}

export function levenshtein(left: string, right: string): number {
  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
    const current = [leftIndex];
    for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
      const substitution =
        previous[rightIndex - 1]! +
        (left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1);
      current[rightIndex] = Math.min(
        current[rightIndex - 1]! + 1,
        previous[rightIndex]! + 1,
        substitution
      );
    }
    previous.splice(0, previous.length, ...current);
  }
  return previous[right.length] ?? left.length;
}

export function textSimilarity(left: string, right: string): number {
  const a = compact(left);
  const b = compact(right);
  if (!a && !b) return 1;
  const length = Math.max(a.length, b.length);
  return length === 0 ? 0 : 1 - levenshtein(a, b) / length;
}

function digits(value: string): string {
  return value.replace(/\D/g, "");
}

/**
 * ÚNICA prova de posse aceita a partir de um resultado de busca.
 *
 * Telefone e bairro corretos NÃO provam posse: um diretório também os exibe.
 * O que amarra um site a uma empresa é o domínio derivar do nome dela.
 *
 * Aceitamos duas formas, porque domínios frequentemente encurtam o nome:
 *   - similaridade alta   ("clinicasorriso"  ~ "Clínica Sorriso")
 *   - prefixo/contenção   ("sorriafacil"     ⊂ "Sorria Fácil Implantes Odontológicos")
 */
function domainProvesOwnership(domainName: string, companyName: string): boolean {
  const domain = compact(domainName);
  const name = compact(companyName);
  if (!domain || !name) return false;
  if (textSimilarity(domain, name) >= 0.75) return true;
  // Curto demais (ex.: "abc") casaria por acaso dentro de qualquer nome.
  if (domain.length >= 6 && (name.includes(domain) || domain.includes(name))) return true;
  return false;
}

/**
 * Pontua um candidato a WEBSITE institucional.
 *
 * Regra central — PROVA DE POSSE: um diretório também exibe o telefone correto
 * da empresa. Portanto telefone no snippet NÃO prova que o site é dela. Só há
 * duas provas aceitáveis:
 *
 *   a) o domínio é compatível com o nome comercial, ou
 *   b) o telefone bate E o título corresponde ao nome (não é uma listagem).
 *
 * Sem prova de posse, o melhor status possível é REVIEW_REQUIRED — nunca
 * ACCEPTED. Dado falso com cara de verdade é pior que dado ausente: o Web
 * Analyzer analisaria o site errado e o Hermes montaria o pitch em cima de
 * mentira.
 */
export function scoreSerperCandidate(
  result: Required<SerperOrganicResult>,
  params: SearchCompanyParams
): CandidateMatchResult {
  const strongAnchors: string[] = [];
  const weakSignals: string[] = [];
  const conflicts: string[] = [];
  const reasons: string[] = [];
  let matchScore = 0;

  const combined = `${result.title} ${result.snippet}`;
  const normalizedCombined = normalizedText(combined);
  const url = new URL(result.link);
  const normalizedDomain = url.hostname.toLowerCase().replace(/^www\./, "");

  const directory = looksLikeDirectory({
    url: result.link,
    title: result.title,
    snippet: result.snippet
  });

  // --- Prova de posse: domínio compatível com o nome comercial -------------
  const domainName = normalizedDomain.split(".")[0] ?? normalizedDomain;
  const domainMatch = domainProvesOwnership(domainName, params.name);
  if (domainMatch) {
    matchScore += 40;
    strongAnchors.push("domain");
    reasons.push("Domínio compatível com o nome comercial");
  }

  // --- Telefone: sinal forte, mas NÃO é prova de posse sozinho -------------
  const knownPhone = params.phone ? digits(params.phone) : "";
  const visiblePhones = combined.match(/(?:\+?55\s*)?\(?\d{2}\)?\s*\d{4,5}[-\s]?\d{4}/g) ?? [];
  const phoneMatch = Boolean(
    knownPhone && visiblePhones.some((phone) => digits(phone).endsWith(knownPhone.slice(-11)))
  );
  if (phoneMatch) {
    matchScore += 35;
    strongAnchors.push("phone");
    reasons.push("Telefone correspondente no resultado");
  } else if (knownPhone && visiblePhones.length > 0) {
    matchScore -= 50;
    conflicts.push("phone");
    reasons.push("Telefone divergente");
  }

  const titleMatch = textSimilarity(result.title, params.name) >= 0.55;
  if (titleMatch) {
    matchScore += 15;
    weakSignals.push("business_name");
  }

  if (normalizedCombined.includes(normalizedText(params.city))) {
    matchScore += 10;
    weakSignals.push("city");
  }

  // Bairro REBAIXADO: era âncora forte (+35). Toda página de diretório cita o
  // bairro — com telefone certo isso somava 90 e virava "site oficial".
  if (params.district && normalizedCombined.includes(normalizedText(params.district))) {
    matchScore += 10;
    weakSignals.push("district");
  }

  const stateMentions = combined.match(/\b[A-Z]{2}\b/g) ?? [];
  const conflictingState = stateMentions.find(
    (state) => BRAZILIAN_STATES.has(state) && params.state && state !== params.state.toUpperCase()
  );
  if (conflictingState) {
    matchScore -= 60;
    conflicts.push("state");
    reasons.push(`Estado divergente (${conflictingState})`);
  }

  if (directory.isDirectory) {
    conflicts.push("directory");
    reasons.push(directory.reason ?? "Resultado aponta para diretório ou agregador");
  }

  matchScore = Math.max(0, Math.min(100, matchScore));

  // Só o domínio prova posse. Telefone + título batendo num domínio de
  // terceiro (site de grupo, portal, parceiro) é o caso clássico do falso
  // positivo: o Web Analyzer analisaria o site errado e o Hermes venderia em
  // cima dele. Sem prova, no máximo REVIEW_REQUIRED — o humano confirma.
  const ownershipProven = domainMatch;

  // Diretório é rejeitado de forma dura, por mais que pontue.
  const status: CandidateMatchResult["status"] = directory.isDirectory
    ? "REJECTED"
    : matchScore >= 70 && ownershipProven
      ? "ACCEPTED"
      : matchScore >= 45
        ? "REVIEW_REQUIRED"
        : "REJECTED";

  if (!directory.isDirectory && !ownershipProven && matchScore >= 70) {
    reasons.push("Sem prova de posse do domínio — enviado para revisão manual");
  }

  return {
    kind: "WEBSITE",
    candidateUrl: url.href,
    normalizedDomain,
    title: result.title,
    snippet: result.snippet,
    matchScore,
    strongAnchors,
    weakSignals,
    conflicts,
    status,
    reasons
  };
}

/**
 * Pontua um candidato a PERFIL DE INSTAGRAM.
 *
 * O perfil é um canal de contato, não uma afirmação sobre o site da empresa —
 * o risco de errar é menor (o operador confere antes de mandar DM). Ainda
 * assim exigimos correspondência de nome: handle ou nome de exibição.
 */
export function scoreInstagramCandidate(
  result: Required<SerperOrganicResult>,
  params: SearchCompanyParams
): CandidateMatchResult | null {
  const profile = parseInstagramProfile(result.link);
  if (!profile) return null;

  const strongAnchors: string[] = [];
  const weakSignals: string[] = [];
  const reasons: string[] = [];
  let matchScore = 0;

  const normalizedCombined = normalizedText(`${result.title} ${result.snippet}`);

  if (textSimilarity(profile.handle, params.name) >= 0.6) {
    matchScore += 45;
    strongAnchors.push("handle");
    reasons.push("@ do perfil compatível com o nome comercial");
  }
  if (textSimilarity(result.title, params.name) >= 0.55) {
    matchScore += 30;
    strongAnchors.push("profile_name");
    reasons.push("Nome do perfil compatível com o nome comercial");
  }
  if (normalizedCombined.includes(normalizedText(params.city))) {
    matchScore += 10;
    weakSignals.push("city");
  }
  if (params.district && normalizedCombined.includes(normalizedText(params.district))) {
    matchScore += 10;
    weakSignals.push("district");
  }

  matchScore = Math.max(0, Math.min(100, matchScore));

  const status: CandidateMatchResult["status"] =
    matchScore >= 60 && strongAnchors.length > 0
      ? "ACCEPTED"
      : matchScore >= 30
        ? "REVIEW_REQUIRED"
        : "REJECTED";

  return {
    kind: "INSTAGRAM",
    candidateUrl: profile.profileUrl,
    normalizedDomain: "instagram.com",
    title: result.title,
    snippet: result.snippet,
    bioSnippet: extractBioSnippet(result.snippet),
    matchScore,
    strongAnchors,
    weakSignals,
    conflicts: [],
    status,
    reasons
  };
}

export class SerperSearchProvider implements SearchFallbackProvider {
  readonly name = "serper";
  private readonly timeoutMs: number;
  private readonly fetchFn: typeof fetch;

  constructor(private readonly options: SerperSearchProviderOptions) {
    if (!options.apiKey) throw new Error("SerperSearchProvider requires SERPER_API_KEY");
    this.timeoutMs = options.timeoutMs ?? 10_000;
    this.fetchFn = options.fetchFn ?? fetch;
  }

  async search(params: SearchCompanyParams): Promise<CandidateMatchResult[]> {
    const queries = [
      `"${params.name}" "${params.city}" site`,
      `"${params.name}" "${params.city}" instagram`
    ].slice(0, Math.max(1, Math.min(params.maxQueries ?? 2, 2)));

    const results: CandidateMatchResult[] = [];

    for (const query of queries) {
      const response = await this.request(query);
      for (const organic of response.organic ?? []) {
        if (!organic.link || !organic.title) continue;
        const normalized = {
          link: organic.link,
          title: organic.title,
          snippet: organic.snippet ?? ""
        };
        try {
          // Um link do Instagram é candidato a PERFIL, nunca a website.
          const instagram = scoreInstagramCandidate(normalized, params);
          results.push(instagram ?? scoreSerperCandidate(normalized, params));
        } catch {
          // URLs malformadas são ignoradas.
        }
      }

      // Se o site oficial já foi PROVADO, o próprio site nos dará o Instagram
      // com confiança maior (extractor do website). Não gastamos a 2ª query.
      // Sem site provado, o perfil vale ouro: é o que mantém o lead abordável.
      if (results.some((item) => item.kind === "WEBSITE" && item.status === "ACCEPTED")) {
        break;
      }
    }

    return results.sort((left, right) => right.matchScore - left.matchScore);
  }

  private async request(query: string): Promise<SerperResponse> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetchFn(SERPER_URL, {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          "X-API-KEY": this.options.apiKey
        },
        body: JSON.stringify({ q: query, gl: "br", hl: "pt-br", num: 10 })
      });
      if (!response.ok) {
        throw new Error(`Serper request failed (${response.status})`);
      }
      return (await response.json()) as SerperResponse;
    } finally {
      clearTimeout(timer);
    }
  }
}

import {
  type CandidateMatchResult,
  type SearchCompanyParams,
  type SearchFallbackProvider
} from "@prospectflow/shared";

const SERPER_URL = "https://google.serper.dev/search";
const DIRECTORY_DOMAINS = [
  "doctoralia.com.br",
  "facebook.com",
  "guiamais.com.br",
  "ifood.com.br",
  "instagram.com",
  "solutudo.com.br",
  "telelistas.net"
];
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
    .replace(/[\u0300-\u036f]/g, "")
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

function directoryDomain(hostname: string): boolean {
  const normalized = hostname.replace(/^www\./, "").toLowerCase();
  return DIRECTORY_DOMAINS.some(
    (domain) => normalized === domain || normalized.endsWith(`.${domain}`)
  );
}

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

  const knownPhone = params.phone ? digits(params.phone) : "";
  const visiblePhones = combined.match(/(?:\+?55\s*)?\(?\d{2}\)?\s*\d{4,5}[-\s]?\d{4}/g) ?? [];
  if (knownPhone && visiblePhones.some((phone) => digits(phone).endsWith(knownPhone.slice(-11)))) {
    matchScore += 45;
    strongAnchors.push("phone");
    reasons.push("Telefone correspondente no resultado");
  } else if (knownPhone && visiblePhones.length > 0) {
    matchScore -= 50;
    conflicts.push("phone");
    reasons.push("Telefone divergente");
  }

  if (params.district && normalizedCombined.includes(normalizedText(params.district))) {
    matchScore += 35;
    strongAnchors.push("district");
    reasons.push("Bairro correspondente");
  }

  const domainName = normalizedDomain.split(".")[0] ?? normalizedDomain;
  if (textSimilarity(domainName, params.name) >= 0.75) {
    matchScore += 30;
    strongAnchors.push("domain");
    reasons.push("Domínio compatível com o nome comercial");
  }

  if (textSimilarity(result.title, params.name) >= 0.55) {
    matchScore += 15;
    weakSignals.push("business_name");
  }
  if (normalizedCombined.includes(normalizedText(params.city))) {
    matchScore += 10;
    weakSignals.push("city");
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

  if (directoryDomain(normalizedDomain)) {
    matchScore -= 40;
    conflicts.push("directory_domain");
    reasons.push("Resultado aponta para diretório ou marketplace");
  }

  matchScore = Math.max(0, Math.min(100, matchScore));
  const status =
    matchScore >= 70 && strongAnchors.length > 0
      ? "ACCEPTED"
      : matchScore >= 50
        ? "REVIEW_REQUIRED"
        : "REJECTED";

  return {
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
        try {
          results.push(
            scoreSerperCandidate(
              {
                link: organic.link,
                title: organic.title,
                snippet: organic.snippet ?? ""
              },
              params
            )
          );
        } catch {
          // Malformed result URLs are ignored.
        }
      }
      if (results.some((candidate) => candidate.status === "ACCEPTED")) break;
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

import {
  ConfidenceLevel,
  EvidenceSource,
  toE164BR,
  type CompanyEvidenceCandidate,
  type EvidenceField,
  type ExtractionMethod
} from "@prospectflow/shared";

/**
 * Segunda cópia removida — agora delega ao normalizador canônico, que valida DDD
 * e rejeita 0800 em vez de fabricar "5508001234567".
 *
 * String vazia quando o número não é válido: os chamadores já fazem `if (normalized)`
 * antes de emitir a evidência, então lixo simplesmente não vira candidato.
 */
export function normalizePhone(value: string): string {
  return toE164BR(value) ?? "";
}

export function normalizeUrl(value: string, baseUrl?: URL): string {
  const url = baseUrl ? new URL(value, baseUrl) : new URL(value);
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  const path = url.pathname.replace(/\/+$/, "");
  return `${host}${path === "/" ? "" : path}`.toLowerCase();
}

export function candidate(input: {
  field: EvidenceField;
  value: string;
  normalizedValue: string;
  sourceUrl: string;
  extractionMethod: ExtractionMethod;
  confidence?: "LOW" | "MEDIUM" | "HIGH";
}): CompanyEvidenceCandidate {
  return {
    ...input,
    source: EvidenceSource.COMPANY_WEBSITE,
    confidence: input.confidence ?? ConfidenceLevel.HIGH
  };
}

export function dedupeCandidates(
  candidates: CompanyEvidenceCandidate[]
): CompanyEvidenceCandidate[] {
  const seen = new Set<string>();
  return candidates.filter((item) => {
    const key = `${item.field}:${item.normalizedValue}:${item.extractionMethod}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

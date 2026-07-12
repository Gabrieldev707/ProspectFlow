import {
  ConfidenceLevel,
  EvidenceSource,
  type CompanyEvidenceCandidate,
  type EvidenceField,
  type ExtractionMethod
} from "@prospectflow/shared";

export function normalizePhone(value: string): string {
  let digits = value.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.length === 10 || digits.length === 11) digits = `55${digits}`;
  return digits;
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

import { type CheerioAPI } from "cheerio";
import {
  ConfidenceLevel,
  EvidenceField,
  ExtractionMethod,
  type CompanyEvidenceCandidate
} from "@prospectflow/shared";
import { candidate } from "./utils.js";

const BLOCKED_EMAIL_DOMAINS = ["sentry.io", "wix.com", "example.com"];

function isValidCnpj(value: string): boolean {
  const digits = value.replace(/\D/g, "");
  if (digits.length !== 14 || /^(\d)\1+$/.test(digits)) return false;
  const digit = (length: number): number => {
    let factor = length - 7;
    let sum = 0;
    for (let index = 0; index < length; index += 1) {
      sum += Number(digits[index]) * factor;
      factor = factor === 2 ? 9 : factor - 1;
    }
    const remainder = sum % 11;
    return remainder < 2 ? 0 : 11 - remainder;
  };
  return digit(12) === Number(digits[12]) && digit(13) === Number(digits[13]);
}

export function extractVisibleText(
  $: CheerioAPI,
  pageUrl: URL
): CompanyEvidenceCandidate[] {
  const body = $("body").clone();
  body.find("script, style, noscript, template").remove();
  const text = body.text().replace(/\s+/g, " ");
  const results: CompanyEvidenceCandidate[] = [];

  const emails = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) ?? [];
  for (const email of emails) {
    const normalized = email.toLowerCase();
    if (
      /\.(png|jpe?g|gif|webp|svg)$/i.test(normalized) ||
      BLOCKED_EMAIL_DOMAINS.some((domain) => normalized.endsWith(`@${domain}`))
    ) {
      continue;
    }
    results.push(
      candidate({
        field: EvidenceField.EMAIL,
        value: email,
        normalizedValue: normalized,
        sourceUrl: pageUrl.href,
        extractionMethod: ExtractionMethod.VISIBLE_TEXT,
        confidence: ConfidenceLevel.MEDIUM
      })
    );
  }

  const cnpjs = text.match(/\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g) ?? [];
  for (const cnpj of cnpjs.filter(isValidCnpj)) {
    results.push(
      candidate({
        field: EvidenceField.CNPJ,
        value: cnpj,
        normalizedValue: cnpj.replace(/\D/g, ""),
        sourceUrl: pageUrl.href,
        extractionMethod: ExtractionMethod.VISIBLE_TEXT,
        confidence: ConfidenceLevel.MEDIUM
      })
    );
  }

  return results;
}

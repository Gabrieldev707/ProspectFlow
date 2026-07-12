import { type CheerioAPI } from "cheerio";
import {
  EvidenceField,
  ExtractionMethod,
  type CompanyEvidenceCandidate
} from "@prospectflow/shared";
import { candidate, normalizePhone, normalizeUrl } from "./utils.js";

const BUSINESS_TYPES = new Set([
  "Organization",
  "LocalBusiness",
  "MedicalOrganization",
  "ProfessionalService"
]);

function objectsFromJson(value: unknown): Record<string, unknown>[] {
  if (Array.isArray(value)) return value.flatMap(objectsFromJson);
  if (!value || typeof value !== "object") return [];
  const object = value as Record<string, unknown>;
  const nested = object["@graph"] ? objectsFromJson(object["@graph"]) : [];
  return [object, ...nested];
}

function isBusinessObject(value: Record<string, unknown>): boolean {
  const type = value["@type"];
  const types = Array.isArray(type) ? type : [type];
  return types.some((item) => typeof item === "string" && BUSINESS_TYPES.has(item));
}

function addressValue(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (!value || typeof value !== "object") return null;
  const address = value as Record<string, unknown>;
  const parts = [
    address.streetAddress,
    address.addressLocality,
    address.addressRegion,
    address.postalCode
  ].filter((item): item is string => typeof item === "string" && Boolean(item.trim()));
  return parts.length > 0 ? parts.join(", ") : null;
}

export function extractJsonLd(
  $: CheerioAPI,
  pageUrl: URL
): CompanyEvidenceCandidate[] {
  const results: CompanyEvidenceCandidate[] = [];

  $('script[type="application/ld+json"]').each((_, element) => {
    const raw = $(element).text().trim();
    if (!raw) return;

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return;
    }

    for (const object of objectsFromJson(parsed).filter(isBusinessObject)) {
      const phone = object.telephone;
      if (typeof phone === "string" && normalizePhone(phone)) {
        results.push(
          candidate({
            field: EvidenceField.PHONE,
            value: phone.trim(),
            normalizedValue: normalizePhone(phone),
            sourceUrl: pageUrl.href,
            extractionMethod: ExtractionMethod.JSON_LD
          })
        );
      }

      const email = object.email;
      if (typeof email === "string" && email.includes("@")) {
        results.push(
          candidate({
            field: EvidenceField.EMAIL,
            value: email.trim(),
            normalizedValue: email.trim().toLowerCase(),
            sourceUrl: pageUrl.href,
            extractionMethod: ExtractionMethod.JSON_LD
          })
        );
      }

      const website = object.url;
      if (typeof website === "string") {
        try {
          results.push(
            candidate({
              field: EvidenceField.WEBSITE,
              value: new URL(website, pageUrl).href,
              normalizedValue: normalizeUrl(website, pageUrl),
              sourceUrl: pageUrl.href,
              extractionMethod: ExtractionMethod.JSON_LD
            })
          );
        } catch {
          // Invalid structured URL is ignored without failing the page.
        }
      }

      const address = addressValue(object.address);
      if (address) {
        results.push(
          candidate({
            field: EvidenceField.ADDRESS,
            value: address,
            normalizedValue: address.toLowerCase().replace(/\s+/g, " "),
            sourceUrl: pageUrl.href,
            extractionMethod: ExtractionMethod.JSON_LD
          })
        );
      }

      const sameAs = Array.isArray(object.sameAs) ? object.sameAs : [object.sameAs];
      for (const link of sameAs) {
        if (typeof link !== "string" || !/instagram\.com\//i.test(link)) continue;
        try {
          results.push(
            candidate({
              field: EvidenceField.INSTAGRAM,
              value: new URL(link, pageUrl).href,
              normalizedValue: normalizeUrl(link, pageUrl),
              sourceUrl: pageUrl.href,
              extractionMethod: ExtractionMethod.JSON_LD
            })
          );
        } catch {
          // Invalid sameAs entry is ignored.
        }
      }
    }
  });

  return results;
}

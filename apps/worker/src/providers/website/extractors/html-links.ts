import { type CheerioAPI } from "cheerio";
import {
  EvidenceField,
  ExtractionMethod,
  type CompanyEvidenceCandidate
} from "@prospectflow/shared";
import { candidate, normalizePhone, normalizeUrl } from "./utils.js";

function whatsappNumber(url: URL): string {
  if (url.hostname === "wa.me") return normalizePhone(url.pathname);
  return normalizePhone(url.searchParams.get("phone") ?? "");
}

export function extractHtmlLinks(
  $: CheerioAPI,
  pageUrl: URL
): CompanyEvidenceCandidate[] {
  const results: CompanyEvidenceCandidate[] = [];

  $("a[href]").each((_, element) => {
    const href = $(element).attr("href")?.trim();
    if (!href) return;

    if (/^mailto:/i.test(href)) {
      const email = href.slice(href.indexOf(":") + 1).split("?")[0]?.trim();
      if (email?.includes("@")) {
        results.push(
          candidate({
            field: EvidenceField.EMAIL,
            value: email,
            normalizedValue: email.toLowerCase(),
            sourceUrl: pageUrl.href,
            extractionMethod: ExtractionMethod.HTML_LINK
          })
        );
      }
      return;
    }

    if (/^tel:/i.test(href)) {
      const phone = href.slice(href.indexOf(":") + 1).split("?")[0] ?? "";
      const normalized = normalizePhone(phone);
      if (normalized) {
        results.push(
          candidate({
            field: EvidenceField.PHONE,
            value: phone.trim(),
            normalizedValue: normalized,
            sourceUrl: pageUrl.href,
            extractionMethod: ExtractionMethod.HTML_LINK
          })
        );
      }
      return;
    }

    let resolved: URL;
    try {
      resolved = new URL(href, pageUrl);
    } catch {
      return;
    }

    if (
      resolved.hostname === "wa.me" ||
      /(^|\.)whatsapp\.com$/i.test(resolved.hostname)
    ) {
      const normalized = whatsappNumber(resolved);
      if (normalized) {
        results.push(
          candidate({
            field: EvidenceField.WHATSAPP,
            value: normalized,
            normalizedValue: normalized,
            sourceUrl: pageUrl.href,
            extractionMethod: ExtractionMethod.HTML_LINK
          })
        );
      }
      return;
    }

    if (/(^|\.)instagram\.com$/i.test(resolved.hostname)) {
      results.push(
        candidate({
          field: EvidenceField.INSTAGRAM,
          value: resolved.href,
          normalizedValue: normalizeUrl(resolved.href),
          sourceUrl: pageUrl.href,
          extractionMethod: ExtractionMethod.HTML_LINK
        })
      );
    }
  });

  return results;
}

const INTERNAL_PAGE_TERMS = [
  "contato",
  "contact",
  "fale-conosco",
  "fale conosco",
  "sobre",
  "about",
  "atendimento"
];

export function extractInternalPageUrls(
  $: CheerioAPI,
  pageUrl: URL,
  limit = 2
): URL[] {
  const selected = new Map<string, URL>();
  $("a[href]").each((_, element) => {
    if (selected.size >= limit) return;
    const href = $(element).attr("href")?.trim();
    const label = `${$(element).text()} ${href ?? ""}`.toLowerCase();
    if (!href || !INTERNAL_PAGE_TERMS.some((term) => label.includes(term))) return;

    try {
      const url = new URL(href, pageUrl);
      if (
        (url.protocol === "http:" || url.protocol === "https:") &&
        url.hostname === pageUrl.hostname
      ) {
        url.hash = "";
        selected.set(url.href, url);
      }
    } catch {
      // Invalid internal links are ignored.
    }
  });
  return [...selected.values()].slice(0, limit);
}

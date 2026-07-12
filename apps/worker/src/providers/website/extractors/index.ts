import * as cheerio from "cheerio";
import {
  EvidenceField,
  ExtractionMethod,
  type CompanyEvidenceCandidate
} from "@prospectflow/shared";
import { extractHtmlLinks, extractInternalPageUrls } from "./html-links.js";
import { extractJsonLd } from "./json-ld.js";
import { extractVisibleText } from "./regex-fallback.js";
import { candidate, dedupeCandidates, normalizeUrl } from "./utils.js";

export function extractEvidenceFromHtml(
  html: string,
  pageUrl: URL
): CompanyEvidenceCandidate[] {
  const $ = cheerio.load(html);
  const candidates = [
    ...extractJsonLd($, pageUrl),
    ...extractHtmlLinks($, pageUrl),
    ...extractVisibleText($, pageUrl)
  ];

  const canonical =
    $('link[rel="canonical"]').attr("href") ??
    $('meta[property="og:url"]').attr("content");
  if (canonical) {
    try {
      const resolved = new URL(canonical, pageUrl);
      candidates.push(
        candidate({
          field: EvidenceField.WEBSITE,
          value: resolved.href,
          normalizedValue: normalizeUrl(resolved.href),
          sourceUrl: pageUrl.href,
          extractionMethod: ExtractionMethod.HTML_LINK
        })
      );
    } catch {
      // Invalid canonical metadata is ignored.
    }
  }

  return dedupeCandidates(candidates);
}

export function internalPageUrls(html: string, pageUrl: URL, limit = 2): URL[] {
  return extractInternalPageUrls(cheerio.load(html), pageUrl, limit);
}

export { dedupeCandidates } from "./utils.js";

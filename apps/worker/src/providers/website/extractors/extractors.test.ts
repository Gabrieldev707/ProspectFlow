import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EvidenceField, ExtractionMethod } from "@prospectflow/shared";
import {
  extractEvidenceFromHtml,
  internalPageUrls
} from "./index.js";
import {
  HttpWebsiteAnalyzer,
  isJsRenderRequired
} from "../website-analyzer.js";

const richHtml = readFileSync(
  new URL("../../../../test/fixtures/website-rich.html", import.meta.url),
  "utf8"
);
const spaHtml = readFileSync(
  new URL("../../../../test/fixtures/website-spa.html", import.meta.url),
  "utf8"
);
const pageUrl = new URL("https://clinicareal.com.br/");

describe("website evidence extractors", () => {
  it("extracts literal channels across JSON-LD, links and visible text", () => {
    const candidates = extractEvidenceFromHtml(richHtml, pageUrl);

    expect(candidates).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          field: EvidenceField.PHONE,
          normalizedValue: "551133334444",
          extractionMethod: ExtractionMethod.JSON_LD
        }),
        expect.objectContaining({
          field: EvidenceField.WHATSAPP,
          normalizedValue: "5511999998888",
          extractionMethod: ExtractionMethod.HTML_LINK
        }),
        expect.objectContaining({
          field: EvidenceField.EMAIL,
          normalizedValue: "comercial@clinicareal.com.br"
        }),
        expect.objectContaining({ field: EvidenceField.INSTAGRAM }),
        expect.objectContaining({
          field: EvidenceField.CNPJ,
          normalizedValue: "04252011000110"
        }),
        expect.objectContaining({ field: EvidenceField.WEBSITE }),
        expect.objectContaining({ field: EvidenceField.ADDRESS })
      ])
    );
  });

  it("selects no more than two same-host internal pages", () => {
    const urls = internalPageUrls(richHtml, pageUrl, 2);

    expect(urls).toHaveLength(2);
    expect(urls.every((url) => url.hostname === pageUrl.hostname)).toBe(true);
    expect(urls.map((url) => url.pathname)).toEqual(["/contato", "/sobre"]);
  });

  it("detects an empty client-rendered SPA", () => {
    expect(isJsRenderRequired(spaHtml)).toBe(true);
    expect(isJsRenderRequired(richHtml)).toBe(false);
  });

  it("blocks private targets before opening an HTTP socket", async () => {
    const analyzer = new HttpWebsiteAnalyzer({
      timeoutMs: 100,
      maxResponseBytes: 100_000
    });

    const result = await analyzer.analyze("http://127.0.0.1:3000/private");

    expect(result.status).toBe("FAILED");
    expect(result.issues.join(" ")).toMatch(/privado|bloqueado/i);
  });
});

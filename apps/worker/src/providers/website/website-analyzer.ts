import * as cheerio from "cheerio";
import { Agent } from "undici";
import {
  type CompanyEvidenceCandidate,
  type WebsiteAnalysisResult,
  type WebsiteAnalyzer
} from "@prospectflow/shared";
import {
  UnsafeUrlError,
  assertPublicHost,
  safeLookup,
  sanitizeUrl
} from "./url-security.js";
import {
  dedupeCandidates,
  extractEvidenceFromHtml,
  internalPageUrls
} from "./extractors/index.js";
import { detectParkedDomain, detectSiteYear, isStaleSite } from "./parked-domain.js";

export interface HttpWebsiteAnalyzerOptions {
  timeoutMs: number;
  maxResponseBytes: number;
  maxRedirects?: number;
}

const CTA_KEYWORDS = [
  "contato", "fale conosco", "orçamento", "orcamento", "agendar", "agende",
  "solicite", "comprar", "compre", "peça", "peca", "reserve", "whatsapp",
  "ligue", "saiba mais", "começar", "comecar", "cadastre", "assine",
  "experimente", "get started", "contact"
];

const OUTDATED_SIGNALS = [
  "<frameset", "<marquee", "<blink", "cellpadding=", "bgcolor=",
  "<font ", "microsoft frontpage", "dreamweaver"
];

const DIRECTORY_HOSTS = [
  "doctoralia.com.br",
  "facebook.com",
  "guiamais.com.br",
  "ifood.com.br",
  "solutudo.com.br",
  "telelistas.net"
];

function isDirectoryHost(hostname: string): boolean {
  const normalized = hostname.toLowerCase().replace(/^www\./, "");
  return DIRECTORY_HOSTS.some(
    (blocked) => normalized === blocked || normalized.endsWith(`.${blocked}`)
  );
}

export function isJsRenderRequired(html: string): boolean {
  const $ = cheerio.load(html);
  const visibleText = $("body").text().replace(/\s+/g, " ").trim();
  return (
    html.trim().length < 500 ||
    /please enable javascript|javascript is required/i.test(visibleText) ||
    (/<(div|main)[^>]+id=["'](root|app)["'][^>]*>\s*<\/\1>/i.test(html) &&
      visibleText.length < 80)
  );
}

/**
 * HTTP + HTML heuristics analyzer (spec section 8.4). SSRF-guarded:
 * every hop (initial URL and each redirect) is validated against
 * private/reserved address ranges before the request is made.
 */
export class HttpWebsiteAnalyzer implements WebsiteAnalyzer {
  private readonly timeoutMs: number;
  private readonly maxResponseBytes: number;
  private readonly maxRedirects: number;
  /**
   * Agent with a validating DNS lookup: the same resolution used for the
   * socket is checked against private ranges, so a rebinding host cannot
   * pass assertPublicHost and then resolve to an internal IP at connect time.
   */
  private readonly dispatcher: Agent;

  constructor(options: HttpWebsiteAnalyzerOptions) {
    this.timeoutMs = options.timeoutMs;
    this.maxResponseBytes = options.maxResponseBytes;
    this.maxRedirects = options.maxRedirects ?? 3;
    this.dispatcher = new Agent({
      connect: { lookup: safeLookup as never }
    });
  }

  async analyze(rawUrl: string): Promise<WebsiteAnalysisResult> {
    let url: URL;
    try {
      url = sanitizeUrl(rawUrl);
    } catch (error) {
      return this.failedResult(rawUrl, error instanceof Error ? error.message : "URL inválida");
    }

    const startedAt = Date.now();
    let response: Response;
    let finalUrl = url;

    try {
      const fetched = await this.fetchWithRedirects(url);
      response = fetched.response;
      finalUrl = fetched.finalUrl;
    } catch (error) {
      if (error instanceof UnsafeUrlError) {
        return this.failedResult(url.href, error.message);
      }
      return this.unreachableResult(url.href, Date.now() - startedAt);
    }

    const responseTimeMs = Date.now() - startedAt;

    if (!response.ok) {
      return {
        ...this.unreachableResult(finalUrl.href, responseTimeMs),
        httpStatus: response.status,
        hasSsl: finalUrl.protocol === "https:"
      };
    }

    if (isDirectoryHost(finalUrl.hostname)) {
      void response.body?.cancel().catch(() => undefined);
      return this.failedResult(
        finalUrl.href,
        "Redirecionamento para diretório ou marketplace não confiável"
      );
    }

    let html: string;
    try {
      html = await this.readBody(response);
    } catch {
      return this.unreachableResult(finalUrl.href, responseTimeMs);
    }

    const result = this.analyzeHtml(finalUrl, response.status, responseTimeMs, html);

    if (result.status === "JS_RENDER_REQUIRED") return result;

    const [hasRobotsTxt, hasSitemap, internalCandidates] = await Promise.all([
      this.probeResource(finalUrl, "/robots.txt"),
      this.probeResource(finalUrl, "/sitemap.xml"),
      this.probeInternalPages(finalUrl, html)
    ]);

    const evidenceCandidates = dedupeCandidates([
      ...result.evidenceCandidates,
      ...internalCandidates
    ]);
    const hasWhatsapp =
      result.hasWhatsapp || evidenceCandidates.some((item) => item.field === "WHATSAPP");
    const hasInstagramLink =
      result.hasInstagramLink ||
      evidenceCandidates.some((item) => item.field === "INSTAGRAM");

    return {
      ...result,
      hasRobotsTxt,
      hasSitemap,
      hasWhatsapp,
      hasInstagramLink,
      evidenceCandidates
    };
  }

  private async probeInternalPages(baseUrl: URL, html: string) {
    const candidates: CompanyEvidenceCandidate[] = [];
    for (const target of internalPageUrls(html, baseUrl, 2)) {
      try {
        const fetched = await this.fetchWithRedirects(target);
        if (
          !fetched.response.ok ||
          fetched.finalUrl.hostname !== baseUrl.hostname ||
          isDirectoryHost(fetched.finalUrl.hostname)
        ) {
          void fetched.response.body?.cancel().catch(() => undefined);
          continue;
        }
        const internalHtml = await this.readBody(fetched.response);
        candidates.push(
          ...extractEvidenceFromHtml(internalHtml, fetched.finalUrl)
        );
      } catch {
        // An optional internal page must never fail the home-page analysis.
      }
    }
    return candidates;
  }

  /** HEAD request for auxiliary resources (robots.txt / sitemap.xml). */
  private async probeResource(baseUrl: URL, path: string): Promise<boolean> {
    try {
      const target = new URL(path, baseUrl.origin);
      await assertPublicHost(target);

      const controller = new AbortController();
      const timer = setTimeout(
        () => controller.abort(),
        Math.min(this.timeoutMs, 5000)
      );
      try {
        // Node's fetch accepts undici's `dispatcher`; @types/node bundles an
        // older undici-types, so the cast must go through unknown.
        const response = await fetch(target, {
          method: "HEAD",
          redirect: "manual",
          signal: controller.signal,
          dispatcher: this.dispatcher,
          headers: {
            "User-Agent":
              "Mozilla/5.0 (compatible; ProspectFlowBot/0.1; +https://prospectflow.dev)"
          }
        } as unknown as RequestInit);
        void response.body?.cancel().catch(() => undefined);
        return response.status >= 200 && response.status < 300;
      } finally {
        clearTimeout(timer);
      }
    } catch {
      return false;
    }
  }

  private async fetchWithRedirects(
    url: URL
  ): Promise<{ response: Response; finalUrl: URL }> {
    let currentUrl = url;

    for (let hop = 0; hop <= this.maxRedirects; hop++) {
      await assertPublicHost(currentUrl);

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);

      let response: Response;
      try {
        response = await fetch(currentUrl, {
          redirect: "manual",
          signal: controller.signal,
          dispatcher: this.dispatcher,
          headers: {
            "User-Agent":
              "Mozilla/5.0 (compatible; ProspectFlowBot/0.1; +https://prospectflow.dev)",
            Accept: "text/html,application/xhtml+xml"
          }
        } as unknown as RequestInit);
      } finally {
        clearTimeout(timer);
      }

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        if (!location) {
          return { response, finalUrl: currentUrl };
        }
        response.body?.cancel().catch(() => undefined);
        currentUrl = sanitizeUrl(new URL(location, currentUrl).href);
        continue;
      }

      return { response, finalUrl: currentUrl };
    }

    throw new UnsafeUrlError("Número máximo de redirecionamentos excedido");
  }

  private async readBody(response: Response): Promise<string> {
    if (!response.body) return "";

    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;

    // The header timeout was cleared once the response arrived; a slow-drip
    // body must not hang the queue, so reading gets its own deadline.
    const timer = setTimeout(() => {
      void reader.cancel().catch(() => undefined);
    }, this.timeoutMs);

    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > this.maxResponseBytes) {
          await reader.cancel();
          break;
        }
        chunks.push(value);
      }
    } finally {
      clearTimeout(timer);
    }

    const merged = new Uint8Array(Math.min(total, this.maxResponseBytes));
    let offset = 0;
    for (const chunk of chunks) {
      const slice = chunk.subarray(0, merged.length - offset);
      merged.set(slice, offset);
      offset += slice.byteLength;
      if (offset >= merged.length) break;
    }

    return new TextDecoder("utf-8", { fatal: false }).decode(merged);
  }

  private analyzeHtml(
    url: URL,
    httpStatus: number,
    responseTimeMs: number,
    html: string
  ): WebsiteAnalysisResult {
    if (isJsRenderRequired(html)) {
      return {
        ...emptyResult(url.href),
        status: "JS_RENDER_REQUIRED",
        httpStatus,
        hasSsl: url.protocol === "https:",
        responseTimeMs,
        issues: ["Site requer renderização JavaScript para análise"]
      };
    }

    const $ = cheerio.load(html);
    const htmlLower = html.toLowerCase();

    const title = $("title").first().text().trim() || null;
    const metaDescription =
      $('meta[name="description"]').attr("content")?.trim() || null;

    const hasViewport = $('meta[name="viewport"]').length > 0;
    const hasResponsiveSignals =
      hasViewport ||
      htmlLower.includes("@media") ||
      htmlLower.includes("bootstrap") ||
      htmlLower.includes("tailwind");

    const hasWhatsapp =
      htmlLower.includes("wa.me/") ||
      htmlLower.includes("api.whatsapp.com") ||
      htmlLower.includes("whatsapp://");

    const hasContactForm = $("form").length > 0;

    const hasGoogleMaps =
      htmlLower.includes("google.com/maps") || htmlLower.includes("maps.googleapis.com");

    const hasAnalytics =
      htmlLower.includes("googletagmanager.com") ||
      htmlLower.includes("google-analytics.com") ||
      htmlLower.includes("gtag(") ||
      htmlLower.includes("fbq(") ||
      htmlLower.includes("clarity.ms") ||
      htmlLower.includes("hotjar");

    const hasInstagramLink = htmlLower.includes("instagram.com/");
    const hasFacebookLink = htmlLower.includes("facebook.com/");
    const hasLinkedinLink = htmlLower.includes("linkedin.com/");

    const hasSchemaOrg =
      $('script[type="application/ld+json"]').length > 0 ||
      $("[itemscope]").length > 0;

    const isWordpress =
      htmlLower.includes("wp-content") ||
      htmlLower.includes("wp-includes") ||
      $('meta[name="generator"][content*="WordPress"]').length > 0;

    const linksAndButtonsText = $("a, button, input[type=submit]")
      .map((_, element) => $(element).text().toLowerCase() + ($(element).attr("href") ?? ""))
      .get()
      .join(" ");
    const hasCta =
      CTA_KEYWORDS.some((keyword) => linksAndButtonsText.includes(keyword)) ||
      linksAndButtonsText.includes("tel:") ||
      hasWhatsapp;

    const outdatedHits = OUTDATED_SIGNALS.filter((signal) =>
      htmlLower.includes(signal)
    );
    const isOutdated =
      outdatedHits.length > 0 || (!hasViewport && !hasResponsiveSignals);

    const hasSsl = url.protocol === "https:";
    const isVerySlow = responseTimeMs > 4000;

    // Scores 0..100 -----------------------------------------------------

    const mobileScore = clampScore(
      (hasViewport ? 60 : 0) + (hasResponsiveSignals ? 40 : 0)
    );

    const seoScore = clampScore(
      (title ? 25 : 0) +
        (metaDescription ? 25 : 0) +
        ($("h1").length > 0 ? 15 : 0) +
        (hasSchemaOrg ? 15 : 0) +
        (hasSsl ? 20 : 0)
    );

    const performanceScore = clampScore(
      100 -
        Math.min(70, Math.floor(responseTimeMs / 100)) -
        (html.length > 1_500_000 ? 20 : 0)
    );

    const conversionScore = clampScore(
      (hasCta ? 40 : 0) +
        (hasWhatsapp ? 25 : 0) +
        (hasContactForm ? 25 : 0) +
        (hasGoogleMaps ? 10 : 0)
    );

    const technologyScore = clampScore(
      (hasAnalytics ? 40 : 0) +
        (hasSchemaOrg ? 20 : 0) +
        (hasSsl ? 20 : 0) +
        (isOutdated ? 0 : 20)
    );

    // Issues ------------------------------------------------------------

    const visibleText = $("body").text().replace(/\s+/g, " ").trim();
    const internalLinkCount = $("a[href]")
      .filter((_, element) => {
        const href = $(element).attr("href")?.trim() ?? "";
        return href.length > 0 && !/^(#|mailto:|tel:|javascript:)/i.test(href);
      })
      .length;

    const parked = detectParkedDomain({ html, visibleText, internalLinkCount });
    const siteYear = detectSiteYear(visibleText);
    const stale = isStaleSite(siteYear);

    const issues: string[] = [];
    // Domínio parkeado é o lead mais quente: a empresa já pagou pelo domínio e
    // continua sem site. Vai primeiro para virar o argumento principal.
    if (parked.isParked) {
      issues.push(parked.reason ?? "Domínio sem site publicado");
    }
    if (stale && siteYear !== null) {
      issues.push(`Site sem atualização aparente desde ${siteYear}`);
    }
    if (!hasSsl) issues.push("Site sem certificado SSL");
    if (!hasViewport) issues.push("Site sem meta viewport (não otimizado para celular)");
    if (!hasResponsiveSignals) issues.push("Sem sinais de layout responsivo");
    if (isOutdated) issues.push("Site com aparência ou tecnologia desatualizada");
    if (isVerySlow) issues.push("Tempo de resposta muito alto");
    if (!title) issues.push("Página sem título");
    if (!metaDescription) issues.push("Página sem meta description");
    if (!hasCta) issues.push("Nenhuma chamada para ação identificada");
    if (!hasWhatsapp && !hasContactForm)
      issues.push("Sem WhatsApp e sem formulário de contato");
    if (!hasAnalytics) issues.push("Sem ferramenta de analytics instalada");

    const technologies: string[] = [];
    if (isWordpress) technologies.push("WordPress");
    if (htmlLower.includes("react")) technologies.push("React");
    if (htmlLower.includes("bootstrap")) technologies.push("Bootstrap");
    if (htmlLower.includes("tailwind")) technologies.push("Tailwind CSS");
    if (hasAnalytics) technologies.push("Analytics");
    if (htmlLower.includes("wix.com")) technologies.push("Wix");
    if (htmlLower.includes("shopify")) technologies.push("Shopify");

    const evidenceCandidates = extractEvidenceFromHtml(html, url);

    return {
      url: url.href,
      status: "COMPLETED",
      httpStatus,
      hasSsl,
      responseTimeMs,
      title,
      metaDescription,
      hasViewport,
      hasResponsiveSignals,
      hasWhatsapp,
      hasContactForm,
      hasGoogleMaps,
      hasAnalytics,
      hasInstagramLink,
      hasFacebookLink,
      hasLinkedinLink,
      hasSchemaOrg,
      hasRobotsTxt: false,
      hasSitemap: false,
      hasCta,
      isWordpress,
      isOutdated,
      mobileScore,
      seoScore,
      performanceScore,
      conversionScore,
      technologyScore,
      issues,
      technologies,
      evidenceCandidates
    };
  }

  private unreachableResult(url: string, responseTimeMs: number): WebsiteAnalysisResult {
    return {
      ...emptyResult(url),
      status: "UNREACHABLE",
      responseTimeMs,
      issues: ["Site fora do ar ou inacessível"]
    };
  }

  private failedResult(url: string, reason: string): WebsiteAnalysisResult {
    return {
      ...emptyResult(url),
      status: "FAILED",
      issues: [reason]
    };
  }
}

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function emptyResult(url: string): WebsiteAnalysisResult {
  return {
    url,
    status: "FAILED",
    httpStatus: null,
    hasSsl: false,
    responseTimeMs: null,
    title: null,
    metaDescription: null,
    hasViewport: false,
    hasResponsiveSignals: false,
    hasWhatsapp: false,
    hasContactForm: false,
    hasGoogleMaps: false,
    hasAnalytics: false,
    hasInstagramLink: false,
    hasFacebookLink: false,
    hasLinkedinLink: false,
    hasSchemaOrg: false,
    hasRobotsTxt: false,
    hasSitemap: false,
    hasCta: false,
    isWordpress: false,
    isOutdated: false,
    mobileScore: 0,
    seoScore: 0,
    performanceScore: 0,
    conversionScore: 0,
    technologyScore: 0,
    issues: [],
    technologies: [],
    evidenceCandidates: []
  };
}

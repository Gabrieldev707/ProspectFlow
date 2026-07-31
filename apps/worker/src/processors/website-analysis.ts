import { type Job } from "bullmq";
import {
  CreditService,
  EvidenceEngineService,
  InsufficientCreditsDbError,
  getPrisma
} from "@prospectflow/database";
import { loadEnv } from "@prospectflow/config";
import {
  CREDIT_COSTS,
  ConfidenceLevel,
  EvidenceField,
  EvidenceSource,
  EvidenceStatus,
  ExtractionMethod,
  type WebsiteAnalysisJobData,
  type WebsiteAnalysisResult
} from "@prospectflow/shared";
import { logger } from "../lib/logger.js";
import { getRedisConnection } from "../lib/redis.js";
import { SerperBudgetGuard } from "../providers/fallback/serper-budget.js";
import { SerperSearchProvider } from "../providers/fallback/serper-provider.js";
import { HttpWebsiteAnalyzer } from "../providers/website/website-analyzer.js";
import { enqueueScoring, enqueueWebsiteAnalysis } from "../queues.js";

let analyzer: HttpWebsiteAnalyzer | null = null;

function getAnalyzer(): HttpWebsiteAnalyzer {
  if (!analyzer) {
    const env = loadEnv();
    analyzer = new HttpWebsiteAnalyzer({
      timeoutMs: env.WEBSITE_ANALYSIS_TIMEOUT_MS,
      maxResponseBytes: env.MAX_WEBSITE_RESPONSE_BYTES
    });
  }
  return analyzer;
}

/**
 * Stage 3: analyze the company website (1 credit when a site exists).
 * A provider omitting a website is UNKNOWN, never proof that none exists.
 */
export async function processWebsiteAnalysis(
  job: Job<WebsiteAnalysisJobData>
): Promise<void> {
  const prisma = getPrisma();
  const {
    companyId,
    organizationId,
    searchId,
    runToken,
    fallbackAttempted
  } = job.data;

  if (searchId) {
    const search = await prisma.search.findUnique({
      where: { id: searchId },
      select: { status: true }
    });
    if (search?.status === "CANCELLED") {
      logger.info({ searchId, companyId }, "website: search cancelled, skipping");
      return;
    }
  }

  const company = await prisma.company.findFirst({
    where: { id: companyId, organizationId }
  });
  if (!company) {
    logger.warn({ companyId }, "website: company not found, skipping");
    return;
  }

  if (!company.websiteUrl) {
    const env = loadEnv();
    let fallbackPerformed = Boolean(fallbackAttempted);

    if (!fallbackAttempted && env.SERPER_API_KEY) {
      try {
        const budget = new SerperBudgetGuard(
          getRedisConnection(),
          86_400,
          env.SERPER_DAILY_LIMIT
        );
        const decision = await budget.reserve(company.id, 2);
        if (decision.allowed) {
          fallbackPerformed = true;
          const provider = new SerperSearchProvider({
            apiKey: env.SERPER_API_KEY,
            timeoutMs: env.SERPER_REQUEST_TIMEOUT_MS
          });
          const matches = await provider.search({
            name: company.name,
            city: company.city ?? "",
            state: company.state,
            district: company.district,
            phone: company.phone,
            maxQueries: 2
          });
          const evidenceEngine = new EvidenceEngineService(prisma);

          for (const match of matches) {
            const initialStatus =
              match.status === "REVIEW_REQUIRED"
                ? EvidenceStatus.REVIEW_REQUIRED
                : match.status === "REJECTED"
                  ? EvidenceStatus.REJECTED
                  : EvidenceStatus.CANDIDATE;
            const isInstagram = match.kind === "INSTAGRAM";
            // Um perfil de rede social é evidência de canal de contato, nunca
            // do site institucional. Confiança máxima é MEDIUM: veio do índice
            // do Google, não do site da própria empresa.
            const confidence = isInstagram
              ? match.status === "ACCEPTED"
                ? ConfidenceLevel.MEDIUM
                : ConfidenceLevel.LOW
              : match.status === "ACCEPTED"
                ? ConfidenceLevel.HIGH
                : match.status === "REVIEW_REQUIRED"
                  ? ConfidenceLevel.MEDIUM
                  : ConfidenceLevel.LOW;
            await evidenceEngine.registerEvidence({
              organizationId,
              companyId,
              searchId,
              runId: runToken,
              initialStatus,
              candidate: {
                field: isInstagram ? EvidenceField.INSTAGRAM : EvidenceField.WEBSITE,
                value: match.candidateUrl,
                normalizedValue: isInstagram ? "" : match.normalizedDomain,
                source: EvidenceSource.SERPER,
                sourceUrl: match.candidateUrl,
                extractionMethod: ExtractionMethod.SEARCH_RESULT,
                confidence,
                matchScore: match.matchScore
              }
            });
          }

          const refreshed = await prisma.company.findUnique({
            where: { id: company.id },
            select: { websiteUrl: true }
          });
          if (refreshed?.websiteUrl) {
            await enqueueWebsiteAnalysis({
              companyId,
              organizationId,
              searchId,
              runToken,
              fallbackAttempted: true
            });
            return;
          }
        } else if (decision.reason === "COMPANY_ALREADY_SPENT") {
          // Esta empresa já foi pesquisada: a ausência continua verificada, só
          // não vale gastar de novo.
          fallbackPerformed = true;
          logger.info({ companyId }, "website: Serper já consultado para esta empresa");
        } else {
          // Orçamento do dia acabou e NINGUÉM pesquisou esta empresa. Marcar
          // "sem site" aqui seria afirmar uma ausência que não foi verificada —
          // o pior argumento de venda possível. Fica UNKNOWN e volta amanhã.
          fallbackPerformed = false;
          logger.warn(
            { companyId },
            "website: orçamento diário do Serper esgotado — status permanece UNKNOWN"
          );
        }
      } catch (error) {
        logger.warn(
          { err: error, companyId },
          "website: Serper fallback failed, preserving UNKNOWN status"
        );
        fallbackPerformed = false;
      }
    }

    const analyzedAt = new Date();
    await prisma.$transaction([
      prisma.websiteAnalysis.create({
        data: {
          companyId: company.id,
          url: null,
          status: "PENDING",
          analyzedAt
        }
      }),
      prisma.company.update({
        where: { id: company.id },
        data: {
          lastAnalyzedAt: analyzedAt,
          websiteStatus: fallbackPerformed ? "NOT_FOUND_AFTER_SEARCH" : "UNKNOWN",
          enrichmentStatus: fallbackPerformed ? "COMPLETE" : "PARTIAL"
        }
      })
    ]);
    await enqueueScoring({ companyId, organizationId, searchId, runToken });
    return;
  }

  const credits = new CreditService(prisma);
  let analyzed = false;
  let charged = false;
  try {
    await credits.consume({
      organizationId,
      amount: CREDIT_COSTS.WEBSITE_ANALYSIS,
      description: `Análise de site: ${company.name}`,
      referenceType: "COMPANY",
      referenceId: company.id,
      idempotencyKey: runToken ? `website_${company.id}_${runToken}` : undefined
    });
    charged = true;

    const result: WebsiteAnalysisResult = await getAnalyzer().analyze(
      company.websiteUrl
    );

    const evidenceEngine = new EvidenceEngineService(prisma);
    for (const candidate of result.evidenceCandidates) {
      await evidenceEngine.registerEvidence({
        organizationId,
        companyId,
        searchId,
        runId: runToken,
        candidate
      });
    }

    const analyzedAt = new Date();
    await prisma.$transaction([
      prisma.websiteAnalysis.create({
        data: {
        companyId: company.id,
        url: result.url,
        status: result.status,
        httpStatus: result.httpStatus,
        hasSsl: result.hasSsl,
        responseTimeMs: result.responseTimeMs,
        title: result.title,
        metaDescription: result.metaDescription,
        hasViewport: result.hasViewport,
        hasResponsiveSignals: result.hasResponsiveSignals,
        hasWhatsapp: result.hasWhatsapp,
        hasContactForm: result.hasContactForm,
        hasGoogleMaps: result.hasGoogleMaps,
        hasAnalytics: result.hasAnalytics,
        hasInstagramLink: result.hasInstagramLink,
        hasFacebookLink: result.hasFacebookLink,
        hasLinkedinLink: result.hasLinkedinLink,
        hasSchemaOrg: result.hasSchemaOrg,
        hasRobotsTxt: result.hasRobotsTxt,
        hasSitemap: result.hasSitemap,
        hasCta: result.hasCta,
        isWordpress: result.isWordpress,
        isOutdated: result.isOutdated,
        mobileScore: result.mobileScore,
        seoScore: result.seoScore,
        performanceScore: result.performanceScore,
        conversionScore: result.conversionScore,
        technologyScore: result.technologyScore,
        issuesJson: result.issues,
        technologiesJson: result.technologies,
          analyzedAt
        }
      }),
      prisma.company.update({
        where: { id: company.id },
        data: {
          lastAnalyzedAt: analyzedAt,
          websiteStatus:
            result.status === "COMPLETED"
              ? "FOUND"
              : result.status === "JS_RENDER_REQUIRED"
                ? "JS_RENDER_REQUIRED"
                : "INACCESSIBLE",
          enrichmentStatus: "COMPLETE"
        }
      })
    ]);
    analyzed = true;
  } catch (error) {
    if (error instanceof InsufficientCreditsDbError) {
      logger.warn(
        { companyId, organizationId },
        "website: insufficient credits, skipping analysis"
      );
    } else {
      logger.error({ err: error, companyId }, "website analysis failed, continuing");
      if (charged) {
        await credits
          .add({
            organizationId,
            amount: CREDIT_COSTS.WEBSITE_ANALYSIS,
            description: `Estorno — análise de site falhou: ${company.name}`,
            type: "REFUND",
            referenceType: "COMPANY",
            referenceId: company.id
          })
          .catch(() => undefined);
      }
    }
  }

  if (!analyzed) {
    // Ensure at least one record exists so scoring has a deterministic input.
    await prisma.websiteAnalysis.create({
      data: {
        companyId: company.id,
        url: company.websiteUrl,
        status: "PENDING",
        analyzedAt: null
      }
    });
    await prisma.company.updateMany({
      where: { id: companyId, organizationId },
      data: { enrichmentStatus: "PARTIAL" }
    });
  }

  await enqueueScoring({ companyId, organizationId, searchId, runToken });
}

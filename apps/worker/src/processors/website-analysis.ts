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
  type WebsiteAnalysisJobData,
  type WebsiteAnalysisResult
} from "@prospectflow/shared";
import { logger } from "../lib/logger.js";
import { HttpWebsiteAnalyzer } from "../providers/website/website-analyzer.js";
import { enqueueScoring } from "../queues.js";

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
  const { companyId, organizationId, searchId, runToken } = job.data;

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
          websiteStatus: "UNKNOWN",
          enrichmentStatus: "PARTIAL"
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

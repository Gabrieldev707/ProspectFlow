import { type Job } from "bullmq";
import {
  getPrisma,
  type Prisma,
  type WebsiteAnalysis
} from "@prospectflow/database";
import {
  BusinessStatus,
  WebsitePresence,
  WebsiteStatus,
  type WebsitePresence as WebsitePresenceValue,
  capabilitiesForProvider,
  opportunityScoringService,
  serviceRecommendationEngine,
  type OpportunityScoringJobData,
  type ScoringInput,
  type ScoringWebsiteInput
} from "@prospectflow/shared";
import { logger } from "../lib/logger.js";
import { enqueueFinalization } from "../queues.js";

function toBusinessStatus(value: string | null): BusinessStatus | null {
  if (
    value === BusinessStatus.OPERATIONAL ||
    value === BusinessStatus.CLOSED_TEMPORARILY ||
    value === BusinessStatus.CLOSED_PERMANENTLY
  ) {
    return value;
  }
  return null;
}

/**
 * Traduz o que sabemos sobre o site da empresa para o sinal que o scoring usa.
 *
 * Ausência só vale como sinal quando ALGUÉM FOI VERIFICAR. O provider não
 * devolver URL continua sendo UNKNOWN — nunca é prova de ausência. Mas
 * `NOT_FOUND_AFTER_SEARCH` é gravado pelo Serper depois de rodar as queries e
 * nenhum candidato passar nas provas de posse: isso É a verificação ativa, e é
 * a própria tese de venda ("essa empresa não tem site").
 */
export function resolveWebsitePresence(
  websiteUrl: string | null,
  websiteStatus: string | null
): WebsitePresenceValue {
  if (websiteUrl) return WebsitePresence.PRESENT;
  if (websiteStatus === WebsiteStatus.NOT_FOUND_AFTER_SEARCH) {
    return WebsitePresence.VERIFIED_ABSENT;
  }
  return WebsitePresence.UNKNOWN;
}

function buildWebsiteInput(
  websiteUrl: string | null,
  analysis: WebsiteAnalysis | null
): ScoringWebsiteInput | null {
  if (!websiteUrl) {
    return null;
  }

  if (!analysis || analysis.status === "PENDING") {
    // Analysis unavailable: neutral input (adds no signals either way).
    return {
      analysisAvailable: false,
      isDown: false,
      hasSsl: websiteUrl.startsWith("https"),
      isResponsive: true,
      isOutdated: false,
      isVerySlow: false,
      hasCta: true,
      hasWhatsappOrForm: true,
      seoScore: 50,
      performanceScore: 50
    };
  }

  if (analysis.status === "UNREACHABLE" || analysis.status === "FAILED") {
    return {
      analysisAvailable: true,
      isDown: true,
      hasSsl: false,
      isResponsive: false,
      isOutdated: false,
      isVerySlow: false,
      hasCta: false,
      hasWhatsappOrForm: false,
      seoScore: 0,
      performanceScore: 0
    };
  }

  return {
    analysisAvailable: true,
    isDown: false,
    hasSsl: analysis.hasSsl ?? false,
    isResponsive: analysis.hasResponsiveSignals ?? false,
    isOutdated: analysis.isOutdated ?? false,
    isVerySlow: (analysis.responseTimeMs ?? 0) > 4000,
    hasCta: analysis.hasCta ?? false,
    hasWhatsappOrForm: (analysis.hasWhatsapp ?? false) || (analysis.hasContactForm ?? false),
    seoScore: analysis.seoScore ?? 50,
    performanceScore: analysis.performanceScore ?? 50
  };
}

/**
 * Stage 4: compute the Opportunity Score and the recommended service,
 * then upsert the Opportunity (spec sections 10 and 11). Also drives
 * search progress and triggers finalization.
 */
export async function processOpportunityScoring(
  job: Job<OpportunityScoringJobData>
): Promise<void> {
  const prisma = getPrisma();
  const { companyId, organizationId, searchId, runToken } = job.data;

  if (searchId) {
    const search = await prisma.search.findUnique({
      where: { id: searchId },
      select: { status: true }
    });
    if (search?.status === "CANCELLED") {
      logger.info({ searchId, companyId }, "scoring: search cancelled, skipping");
      return;
    }
  }

  const company = await prisma.company.findFirst({
    where: { id: companyId, organizationId },
    include: {
      websiteAnalyses: { orderBy: { createdAt: "desc" }, take: 1 },
      externalMappings: {
        orderBy: { firstSeenAt: "asc" },
        select: { provider: true },
        take: 1
      }
    }
  });

  if (!company) {
    logger.warn({ companyId }, "scoring: company not found, skipping");
    return;
  }

  const latestAnalysis = company.websiteAnalyses[0] ?? null;
  const websiteInput = buildWebsiteInput(company.websiteUrl, latestAnalysis);

  const websitePresence = resolveWebsitePresence(
    company.websiteUrl,
    company.websiteStatus
  );

  const scoringInput: ScoringInput = {
    business: {
      rating: company.rating,
      reviewsCount: company.reviewsCount,
      businessStatus: toBusinessStatus(company.businessStatus),
      hasPhone: Boolean(company.phone),
      // NÃO troque por resolveWhatsappTarget(company).
      //
      // Aqui, hasWhatsapp significa WhatsApp CONFIRMADO — é assim que ele entra
      // no proxyValidated do scoring e libera bônus de validação do negócio. O
      // WhatsApp inferido de celular existe para ABORDAR o lead, não para
      // inflá-lo: usar o resolvedor aqui daria bônus a toda a base da Receita de
      // graça e o ranking perderia o sentido. Coberto por teste de regressão em
      // opportunity-scoring.test.ts.
      hasWhatsapp: Boolean(company.whatsapp),
      hasInstagram: Boolean(company.instagramUrl),
      hasEmail: Boolean(company.email),
      hasFullAddress: Boolean(company.addressLine && company.city),
      isNationalFranchise: false
    },
    websitePresence,
    website: websiteInput,
    // The record must not be penalized for fields its source never offers
    // (Geoapify/OSM has no ratings or review counts).
    capabilities: capabilitiesForProvider(
      company.externalMappings[0]?.provider ?? company.externalProvider
    )
  };

  const scoring = opportunityScoringService.score(scoringInput);

  const recommendation = serviceRecommendationEngine.recommend({
    category: company.category,
    subCategory: company.subCategory,
    niche: company.category,
    name: company.name,
    reviewsCount: company.reviewsCount,
    hasWebsite: Boolean(company.websiteUrl),
    websiteIsDown: websiteInput?.isDown ?? false,
    websiteIsOutdated: websiteInput?.isOutdated ?? false,
    websiteSeoScore: websiteInput ? websiteInput.seoScore : null,
    hasInstagram: Boolean(company.instagramUrl)
  });

  const summary =
    scoring.reasons.length > 0
      ? scoring.reasons.slice(0, 3).join(". ")
      : recommendation.reasons[0] ?? "Levantamento necessário";

  await prisma.opportunity.upsert({
    where: {
      organizationId_companyId: { organizationId, companyId: company.id }
    },
    create: {
      organizationId,
      companyId: company.id,
      score: scoring.score,
      priority: scoring.priority,
      recommendedService: recommendation.primaryService,
      estimatedTicketMin: recommendation.estimatedTicketMin || null,
      estimatedTicketMax: recommendation.estimatedTicketMax || null,
      summary,
      reasonsJson: scoring.reasons,
      risksJson: scoring.risks,
      scoreBreakdownJson: scoring.breakdown as unknown as Prisma.InputJsonValue,
      scorePositivePoints: scoring.positivePoints,
      scoreNegativePoints: scoring.negativePoints,
      scoreConfidence: scoring.confidence,
      scoreConfidenceReason: scoring.confidenceReason,
      scoreMissingDataJson: scoring.missingInformation,
      recommendationAlternativesJson: recommendation.alternatives,
      recommendationConfidence: recommendation.confidence,
      recommendationReasonsJson: recommendation.reasons,
      recommendationMissingDataJson: recommendation.missingInformation,
      status: "NEW"
    },
    update: {
      score: scoring.score,
      priority: scoring.priority,
      recommendedService: recommendation.primaryService,
      estimatedTicketMin: recommendation.estimatedTicketMin || null,
      estimatedTicketMax: recommendation.estimatedTicketMax || null,
      summary,
      reasonsJson: scoring.reasons,
      risksJson: scoring.risks,
      scoreBreakdownJson: scoring.breakdown as unknown as Prisma.InputJsonValue,
      scorePositivePoints: scoring.positivePoints,
      scoreNegativePoints: scoring.negativePoints,
      scoreConfidence: scoring.confidence,
      scoreConfidenceReason: scoring.confidenceReason,
      scoreMissingDataJson: scoring.missingInformation,
      recommendationAlternativesJson: recommendation.alternatives,
      recommendationConfidence: recommendation.confidence,
      recommendationReasonsJson: recommendation.reasons,
      recommendationMissingDataJson: recommendation.missingInformation
      // status and favorite are user-owned after creation — never reset.
    }
  });

  if (searchId) {
    // Derive progress from persisted opportunities instead of a blind
    // increment: the upsert above is idempotent, so a retried job cannot
    // double-count and trigger finalization before all companies are done.
    const processed = await prisma.opportunity.count({
      where: {
        organizationId,
        company: { searches: { some: { searchId } } }
      }
    });

    const search = await prisma.search.update({
      where: { id: searchId },
      data: { processedCompanies: processed }
    });

    if (search.totalCompanies > 0 && processed >= search.totalCompanies) {
      // Deduped by runToken-derived jobId — safe to call from every job
      // that crosses the threshold.
      await enqueueFinalization({ searchId, organizationId, runToken });
    }
  }
}

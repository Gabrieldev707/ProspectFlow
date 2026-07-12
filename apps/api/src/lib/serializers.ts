import {
  type AIAnalysis,
  type CRMActivity,
  type Company,
  type CreditTransaction,
  type Opportunity,
  type Search,
  type User,
  type WebsiteAnalysis
} from "@prospectflow/database";
import {
  type AIAnalysisDTO,
  type ActivityType,
  type ConfidenceLevel,
  type CRMActivityDTO,
  type CompanyDTO,
  type CreditTransactionDTO,
  type CreditTransactionType,
  type OpportunityDTO,
  type OpportunityPriority,
  type OpportunityStatus,
  type RecommendedService,
  type SearchDTO,
  type SearchDataSource,
  type SearchStatus,
  type ScoreBreakdownItem,
  type UserDTO,
  type WebsiteAnalysisDTO,
  type WebsiteAnalysisStatus
} from "@prospectflow/shared";

function toStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function toRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function toScoreBreakdown(value: unknown): ScoreBreakdownItem[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is ScoreBreakdownItem => {
    if (typeof item !== "object" || item === null) return false;
    const entry = item as Record<string, unknown>;
    return (
      typeof entry.code === "string" &&
      typeof entry.label === "string" &&
      typeof entry.category === "string" &&
      typeof entry.value === "number" &&
      typeof entry.reason === "string"
    );
  });
}

function toObjectionArray(value: unknown): { objection: string; answer: string }[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is { objection: string; answer: string } =>
      typeof item === "object" &&
      item !== null &&
      typeof (item as Record<string, unknown>).objection === "string" &&
      typeof (item as Record<string, unknown>).answer === "string"
  );
}

export function serializeUser(user: User): UserDTO {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    avatarUrl: user.avatarUrl,
    createdAt: user.createdAt.toISOString()
  };
}

export function serializeSearch(search: Search): SearchDTO {
  return {
    id: search.id,
    name: search.name,
    country: search.country,
    state: search.state,
    city: search.city,
    district: search.district,
    latitude: search.latitude,
    longitude: search.longitude,
    radiusKm: search.radiusKm,
    niche: search.niche,
    keywords: search.keywords,
    status: search.status as SearchStatus,
    totalCompanies: search.totalCompanies,
    processedCompanies: search.processedCompanies,
    dataSource: search.dataSource as SearchDataSource,
    providerName: search.providerName,
    isDemoData: search.isDemoData,
    collectedAt: search.collectedAt ? search.collectedAt.toISOString() : null,
    errorCode: search.errorCode,
    errorMessage: search.errorMessage,
    createdAt: search.createdAt.toISOString(),
    updatedAt: search.updatedAt.toISOString()
  };
}

export function serializeCompany(company: Company): CompanyDTO {
  return {
    id: company.id,
    name: company.name,
    description: company.description,
    category: company.category,
    subCategory: company.subCategory,
    phone: company.phone,
    whatsapp: company.whatsapp,
    email: company.email,
    cnpj: company.cnpj,
    websiteUrl: company.websiteUrl,
    instagramUrl: company.instagramUrl,
    facebookUrl: company.facebookUrl,
    linkedinUrl: company.linkedinUrl,
    googleMapsUrl: company.googleMapsUrl,
    addressLine: company.addressLine,
    district: company.district,
    city: company.city,
    state: company.state,
    country: company.country,
    postalCode: company.postalCode,
    latitude: company.latitude,
    longitude: company.longitude,
    rating: company.rating,
    reviewsCount: company.reviewsCount,
    priceLevel: company.priceLevel,
    businessStatus: company.businessStatus,
    websiteStatus: company.websiteStatus,
    enrichmentStatus: company.enrichmentStatus,
    enrichedAt: company.enrichedAt ? company.enrichedAt.toISOString() : null,
    lastAnalyzedAt: company.lastAnalyzedAt
      ? company.lastAnalyzedAt.toISOString()
      : null,
    createdAt: company.createdAt.toISOString()
  };
}

export function serializeWebsiteAnalysis(analysis: WebsiteAnalysis): WebsiteAnalysisDTO {
  return {
    id: analysis.id,
    url: analysis.url,
    status: analysis.status as WebsiteAnalysisStatus,
    httpStatus: analysis.httpStatus,
    hasSsl: analysis.hasSsl,
    responseTimeMs: analysis.responseTimeMs,
    title: analysis.title,
    metaDescription: analysis.metaDescription,
    hasViewport: analysis.hasViewport,
    hasResponsiveSignals: analysis.hasResponsiveSignals,
    hasWhatsapp: analysis.hasWhatsapp,
    hasContactForm: analysis.hasContactForm,
    hasGoogleMaps: analysis.hasGoogleMaps,
    hasAnalytics: analysis.hasAnalytics,
    hasInstagramLink: analysis.hasInstagramLink,
    hasFacebookLink: analysis.hasFacebookLink,
    hasLinkedinLink: analysis.hasLinkedinLink,
    hasSchemaOrg: analysis.hasSchemaOrg,
    hasRobotsTxt: analysis.hasRobotsTxt,
    hasSitemap: analysis.hasSitemap,
    hasCta: analysis.hasCta,
    isWordpress: analysis.isWordpress,
    isOutdated: analysis.isOutdated,
    mobileScore: analysis.mobileScore,
    seoScore: analysis.seoScore,
    performanceScore: analysis.performanceScore,
    conversionScore: analysis.conversionScore,
    technologyScore: analysis.technologyScore,
    issues: toStringArray(analysis.issuesJson),
    technologies: toStringArray(analysis.technologiesJson),
    analyzedAt: analysis.analyzedAt ? analysis.analyzedAt.toISOString() : null
  };
}

export function serializeOpportunity(
  opportunity: Opportunity & { company: Company }
): OpportunityDTO {
  return {
    id: opportunity.id,
    companyId: opportunity.companyId,
    score: opportunity.score,
    priority: opportunity.priority as OpportunityPriority,
    recommendedService: opportunity.recommendedService as RecommendedService,
    estimatedTicketMin: opportunity.estimatedTicketMin,
    estimatedTicketMax: opportunity.estimatedTicketMax,
    summary: opportunity.summary,
    reasons: toStringArray(opportunity.reasonsJson),
    risks: toStringArray(opportunity.risksJson),
    scoreBreakdown: toScoreBreakdown(opportunity.scoreBreakdownJson),
    scorePositivePoints: opportunity.scorePositivePoints,
    scoreNegativePoints: opportunity.scoreNegativePoints,
    scoreConfidence: opportunity.scoreConfidence as ConfidenceLevel,
    scoreConfidenceReason: opportunity.scoreConfidenceReason,
    scoreMissingInformation: toStringArray(opportunity.scoreMissingDataJson),
    recommendationAlternatives: toStringArray(
      opportunity.recommendationAlternativesJson
    ) as RecommendedService[],
    recommendationConfidence: opportunity.recommendationConfidence as ConfidenceLevel,
    recommendationReasons: toStringArray(opportunity.recommendationReasonsJson),
    recommendationMissingInformation: toStringArray(
      opportunity.recommendationMissingDataJson
    ),
    status: opportunity.status as OpportunityStatus,
    favorite: opportunity.favorite,
    lostReason: opportunity.lostReason,
    lastActivityAt: opportunity.lastActivityAt
      ? opportunity.lastActivityAt.toISOString()
      : null,
    lastContactAt: opportunity.lastContactAt
      ? opportunity.lastContactAt.toISOString()
      : null,
    createdAt: opportunity.createdAt.toISOString(),
    updatedAt: opportunity.updatedAt.toISOString(),
    company: serializeCompany(opportunity.company)
  };
}

export function serializeAIAnalysis(analysis: AIAnalysis): AIAnalysisDTO {
  return {
    id: analysis.id,
    provider: analysis.provider,
    model: analysis.model,
    companySummary: analysis.companySummary,
    commercialDiagnosis: analysis.commercialDiagnosis,
    recommendedApproach: analysis.recommendedApproach,
    salesArguments: toStringArray(analysis.salesArgumentsJson),
    objections: toObjectionArray(analysis.objectionsJson),
    generatedMessage: analysis.generatedMessage,
    generatedFollowUp: analysis.generatedFollowUp,
    proposalSummary: analysis.proposalSummary,
    createdAt: analysis.createdAt.toISOString()
  };
}

export function serializeActivity(
  activity: CRMActivity & { user?: { name: string } | null }
): CRMActivityDTO {
  return {
    id: activity.id,
    opportunityId: activity.opportunityId,
    userId: activity.userId,
    userName: activity.user?.name ?? null,
    type: activity.type as ActivityType,
    title: activity.title,
    description: activity.description,
    metadata: toRecord(activity.metadataJson),
    scheduledAt: activity.scheduledAt ? activity.scheduledAt.toISOString() : null,
    completedAt: activity.completedAt ? activity.completedAt.toISOString() : null,
    createdAt: activity.createdAt.toISOString()
  };
}

export function serializeCreditTransaction(tx: CreditTransaction): CreditTransactionDTO {
  return {
    id: tx.id,
    type: tx.type as CreditTransactionType,
    amount: tx.amount,
    description: tx.description,
    referenceType: tx.referenceType,
    referenceId: tx.referenceId,
    createdAt: tx.createdAt.toISOString()
  };
}

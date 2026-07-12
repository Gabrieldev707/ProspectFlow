import {
  type BusinessStatus,
  type JobStatus,
  type MessageChannel,
  type MessageTone,
  type RecommendedService
} from "./enums.js";
import { type CompanyEvidenceCandidate } from "./data-engine/interfaces.js";

// ---------------------------------------------------------------------------
// Places provider contract (spec section 18)
// ---------------------------------------------------------------------------

export interface SearchCompaniesInput {
  country: string;
  state: string;
  city: string;
  district?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  radiusKm: number;
  niche: string;
  keywords: string[];
  maxResults: number;
}

export interface ExternalCompany {
  provider: string;
  externalId: string;
  name: string;
  category: string | null;
  subCategory: string | null;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  websiteUrl: string | null;
  instagramUrl: string | null;
  facebookUrl: string | null;
  linkedinUrl: string | null;
  googleMapsUrl: string | null;
  addressLine: string | null;
  district: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  postalCode: string | null;
  latitude: number | null;
  longitude: number | null;
  rating: number | null;
  reviewsCount: number | null;
  priceLevel: number | null;
  businessStatus: BusinessStatus | null;
}

export interface ExternalCompanyDetails extends ExternalCompany {
  description: string | null;
  openingHours: string[] | null;
}

export interface PlacesProvider {
  readonly name: string;
  searchCompanies(input: SearchCompaniesInput): Promise<ExternalCompany[]>;
  getCompanyDetails(externalId: string): Promise<ExternalCompanyDetails | null>;
}

/**
 * What each provider is able to supply. The scoring engine uses this to
 * avoid penalizing a record for fields the provider simply does not offer
 * (e.g., OSM-based sources have no ratings at all).
 */
export interface PlacesProviderCapabilities {
  ratings: boolean;
  reviewsCount: boolean;
  reliableBusinessStatus: boolean;
  website: boolean;
  phone: boolean;
  openingHours: boolean;
}

/** Request/cost accounting for paid providers (spec section 7). */
export interface PlacesProviderMetrics {
  searchRequestCount: number;
  detailsRequestCount: number;
  /** Rough USD estimate — for internal cost visibility only. */
  estimatedCost: number;
}

export interface MeteredPlacesProvider extends PlacesProvider {
  getMetrics(): PlacesProviderMetrics;
}

export function isMeteredPlacesProvider(
  provider: PlacesProvider
): provider is MeteredPlacesProvider {
  return typeof (provider as MeteredPlacesProvider).getMetrics === "function";
}

// ---------------------------------------------------------------------------
// Website analyzer contract (spec sections 8.4 and 18)
// ---------------------------------------------------------------------------

export interface WebsiteAnalysisResult {
  url: string;
  status: "COMPLETED" | "UNREACHABLE" | "FAILED" | "JS_RENDER_REQUIRED";
  httpStatus: number | null;
  hasSsl: boolean;
  responseTimeMs: number | null;
  title: string | null;
  metaDescription: string | null;
  hasViewport: boolean;
  hasResponsiveSignals: boolean;
  hasWhatsapp: boolean;
  hasContactForm: boolean;
  hasGoogleMaps: boolean;
  hasAnalytics: boolean;
  hasInstagramLink: boolean;
  hasFacebookLink: boolean;
  hasLinkedinLink: boolean;
  hasSchemaOrg: boolean;
  hasRobotsTxt: boolean;
  hasSitemap: boolean;
  hasCta: boolean;
  isWordpress: boolean;
  isOutdated: boolean;
  mobileScore: number;
  seoScore: number;
  performanceScore: number;
  conversionScore: number;
  technologyScore: number;
  issues: string[];
  technologies: string[];
  evidenceCandidates: CompanyEvidenceCandidate[];
}

export interface WebsiteAnalyzer {
  analyze(url: string): Promise<WebsiteAnalysisResult>;
}

// ---------------------------------------------------------------------------
// AI provider contract (spec sections 8.6, 18, 19, 20)
// ---------------------------------------------------------------------------

export interface AICompanyContext {
  name: string;
  category: string | null;
  city: string | null;
  state: string | null;
  rating: number | null;
  reviewsCount: number | null;
  websiteUrl: string | null;
  instagramUrl: string | null;
  phone: string | null;
  email: string | null;
}

export interface AIOpportunityContext {
  score: number;
  recommendedService: RecommendedService;
  reasons: string[];
  websiteIssues: string[];
}

export interface CompanyAnalysisInput {
  company: AICompanyContext;
  opportunity: AIOpportunityContext;
}

export interface CompanyAnalysisOutput {
  companySummary: string;
  commercialDiagnosis: string;
  recommendedApproach: string;
  salesArguments: string[];
  objections: { objection: string; answer: string }[];
  proposalSummary: string;
}

export interface OutreachMessageInput {
  company: AICompanyContext;
  opportunity: AIOpportunityContext;
  channel: MessageChannel;
  tone: MessageTone;
  senderName?: string | null;
}

export interface OutreachMessageOutput {
  subject: string;
  message: string;
  channel: MessageChannel;
  tone: MessageTone;
  cta: string;
}

export interface FollowUpInput {
  company: AICompanyContext;
  opportunity: AIOpportunityContext;
  channel: MessageChannel;
  previousMessage: string | null;
}

export interface FollowUpOutput {
  message: string;
  channel: MessageChannel;
}

export interface AIUsage {
  tokensInput: number;
  tokensOutput: number;
  costEstimate: number;
}

export interface AIResult<T> {
  data: T;
  provider: string;
  model: string;
  usage: AIUsage;
}

export interface AIProvider {
  readonly name: string;
  readonly model: string;
  generateCompanyAnalysis(
    input: CompanyAnalysisInput
  ): Promise<AIResult<CompanyAnalysisOutput>>;
  generateOutreachMessage(
    input: OutreachMessageInput
  ): Promise<AIResult<OutreachMessageOutput>>;
  generateFollowUp(input: FollowUpInput): Promise<AIResult<FollowUpOutput>>;
}

// ---------------------------------------------------------------------------
// Job payloads (spec section 17)
// ---------------------------------------------------------------------------

export interface CompanyDiscoveryJobData {
  searchId: string;
  organizationId: string;
}

/**
 * runToken identifies one execution of a search (derived from startedAt).
 * It makes per-company job ids deterministic WITHIN a run — a retried
 * discovery job re-adds the same ids and BullMQ dedupes them — while a
 * user-triggered re-run gets fresh ids and processes again.
 */
export interface CompanyEnrichmentJobData {
  searchId: string;
  companyId: string;
  organizationId: string;
  runToken?: string;
}

export interface WebsiteAnalysisJobData {
  companyId: string;
  organizationId: string;
  searchId?: string;
  runToken?: string;
  fallbackAttempted?: boolean;
}

export interface OpportunityScoringJobData {
  companyId: string;
  organizationId: string;
  searchId?: string;
  runToken?: string;
}

export interface AIAnalysisJobData {
  opportunityId: string;
  organizationId: string;
  kind: "DIAGNOSIS" | "MESSAGE" | "FOLLOW_UP";
  channel?: MessageChannel;
  tone?: MessageTone;
}

export interface SearchFinalizationJobData {
  searchId: string;
  organizationId: string;
  runToken?: string;
}

export interface MarketRadarScanJobData {
  organizationId: string;
  userId: string;
  country: string;
  state: string;
  city: string;
  district?: string | null;
  radiusKm: number;
  categories: string[];
  sampleSize: number;
  runToken: string;
  deepEnrichmentTopCategories?: number;
}

export interface MarketRadarJobStatusDTO {
  jobId: string;
  status: JobStatus;
  progress: number;
  errorMessage: string | null;
  startedAt: string | null;
  finishedAt: string | null;
}

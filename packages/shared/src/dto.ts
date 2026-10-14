import {
  type ActivityType,
  type ConfidenceLevel,
  type CreditTransactionType,
  type EnrichmentStatus,
  type EvidenceField,
  type EvidenceStatus,
  type MessageChannel,
  type MessageTone,
  type OpportunityPriority,
  type OpportunityStatus,
  type OrgRole,
  type PlanType,
  type ProposalItemType,
  type ProposalStatus,
  type RecommendedService,
  type SearchDataSource,
  type SearchStatus,
  type WebsiteAnalysisStatus,
  type WebsiteStatus
} from "./enums.js";
import type { ScoreBreakdownItem } from "./scoring/opportunity-scoring.js";

/**
 * API response DTOs consumed by the web app.
 * Dates are serialized as ISO strings over the wire.
 */

export interface UserDTO {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  createdAt: string;
}

export interface OrganizationDTO {
  id: string;
  name: string;
  slug: string;
  plan: PlanType;
  credits: number;
  role: OrgRole;
}

export interface AuthResponseDTO {
  user: UserDTO;
  organization: OrganizationDTO;
  accessToken: string;
  refreshToken: string;
}

export interface SearchDTO {
  id: string;
  name: string;
  country: string;
  state: string;
  city: string;
  district: string | null;
  latitude: number | null;
  longitude: number | null;
  radiusKm: number;
  niche: string;
  keywords: string[];
  status: SearchStatus;
  totalCompanies: number;
  processedCompanies: number;
  dataSource: SearchDataSource;
  providerName: string;
  isDemoData: boolean;
  collectedAt: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CompanyDTO {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  subCategory: string | null;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  cnpj: string | null;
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
  businessStatus: string | null;
  websiteStatus: WebsiteStatus;
  enrichmentStatus: EnrichmentStatus;
  enrichedAt: string | null;
  lastAnalyzedAt: string | null;
  createdAt: string;
}

export type RadarRunStatus = "PENDING" | "RUNNING" | "COMPLETED" | "FAILED";

export interface RadarRunCompaniesDTO {
  runToken: string;
  status: RadarRunStatus;
  searches: Array<{
    id: string;
    category: string;
    status: SearchStatus;
    totalCompanies: number;
    processedCompanies: number;
  }>;
  items: Array<{
    company: CompanyDTO;
    radarCategory: string;
  }>;
}

export interface RadarCleanupDTO {
  deletedSearches: number;
  deletedDemoSearches: number;
  deletedMarketOpportunities: number;
  deletedCompanies: number;
  preservedSharedCompanies: number;
}

export interface CompanyEvidenceDTO {
  id: string;
  companyId: string;
  searchId: string | null;
  field: EvidenceField;
  value: string;
  normalizedValue: string;
  source: string;
  sourceUrl: string | null;
  extractionMethod: string;
  confidence: ConfidenceLevel;
  matchScore: number | null;
  status: EvidenceStatus;
  occurrences: number;
  firstSeenAt: string;
  lastSeenAt: string;
  acceptedAt: string | null;
  rejectedAt: string | null;
  rejectionReason: string | null;
}

export interface MarketOpportunityDTO {
  id: string;
  city: string;
  category: string;
  companiesFound: number;
  companiesWithContact: number;
  companiesWithWhatsapp: number;
  companiesWithPhone: number;
  companiesWithInstagram: number;
  websitesFound: number;
  websitesNotFoundAfterSearch: number;
  websitesUnknown: number;
  websitesInaccessible: number;
  websitesJsRenderRequired: number;
  weakWebsites: number;
  contactCoverage: number;
  confirmedDigitalGap: number;
  marketDensity: number;
  opportunityScore: number;
  confidenceScore: number;
  confidenceLevel: ConfidenceLevel;
  sampleSize: number;
  calculatedAt: string;
}

export interface ContactDTO {
  id: string;
  name: string;
  role: string | null;
  email: string | null;
  phone: string | null;
  linkedinUrl: string | null;
  instagramUrl: string | null;
  isPrimary: boolean;
  source: string | null;
}

export interface WebsiteAnalysisDTO {
  id: string;
  url: string | null;
  status: WebsiteAnalysisStatus;
  httpStatus: number | null;
  hasSsl: boolean | null;
  responseTimeMs: number | null;
  title: string | null;
  metaDescription: string | null;
  hasViewport: boolean | null;
  hasResponsiveSignals: boolean | null;
  hasWhatsapp: boolean | null;
  hasContactForm: boolean | null;
  hasGoogleMaps: boolean | null;
  hasAnalytics: boolean | null;
  hasInstagramLink: boolean | null;
  hasFacebookLink: boolean | null;
  hasLinkedinLink: boolean | null;
  hasSchemaOrg: boolean | null;
  hasRobotsTxt: boolean | null;
  hasSitemap: boolean | null;
  hasCta: boolean | null;
  isWordpress: boolean | null;
  isOutdated: boolean | null;
  mobileScore: number | null;
  seoScore: number | null;
  performanceScore: number | null;
  conversionScore: number | null;
  technologyScore: number | null;
  issues: string[];
  technologies: string[];
  analyzedAt: string | null;
}

export interface OpportunityDTO {
  id: string;
  companyId: string;
  score: number;
  priority: OpportunityPriority;
  recommendedService: RecommendedService;
  estimatedTicketMin: number | null;
  estimatedTicketMax: number | null;
  summary: string | null;
  reasons: string[];
  risks: string[];
  scoreBreakdown: ScoreBreakdownItem[];
  scorePositivePoints: number;
  scoreNegativePoints: number;
  scoreConfidence: ConfidenceLevel;
  scoreConfidenceReason: string | null;
  scoreMissingInformation: string[];
  recommendationAlternatives: RecommendedService[];
  recommendationConfidence: ConfidenceLevel;
  recommendationReasons: string[];
  recommendationMissingInformation: string[];
  status: OpportunityStatus;
  favorite: boolean;
  lostReason: string | null;
  lastActivityAt: string | null;
  lastContactAt: string | null;
  createdAt: string;
  updatedAt: string;
  company: CompanyDTO;
}

export interface AIAnalysisDTO {
  id: string;
  provider: string;
  model: string;
  companySummary: string | null;
  commercialDiagnosis: string | null;
  recommendedApproach: string | null;
  salesArguments: string[];
  objections: { objection: string; answer: string }[];
  generatedMessage: string | null;
  generatedFollowUp: string | null;
  proposalSummary: string | null;
  createdAt: string;
}

export interface GeneratedMessageDTO {
  subject: string;
  message: string;
  channel: MessageChannel;
  tone: MessageTone;
  cta: string;
}

export interface CRMActivityDTO {
  id: string;
  opportunityId: string;
  userId: string | null;
  userName: string | null;
  type: ActivityType;
  title: string;
  description: string | null;
  metadata: Record<string, unknown> | null;
  scheduledAt: string | null;
  completedAt: string | null;
  createdAt: string;
}

export interface CRMBoardColumnDTO {
  status: OpportunityStatus;
  total: number;
  opportunities: OpportunityDTO[];
}

export interface OpportunityTransitionOptionDTO {
  status: OpportunityStatus;
  label: string;
  requiresConfirmation: boolean;
}

export interface OpportunityDetailDTO {
  opportunity: OpportunityDTO;
  websiteAnalysis: WebsiteAnalysisDTO | null;
  aiAnalyses: AIAnalysisDTO[];
}

export interface CompanyDetailDTO {
  company: CompanyDTO;
  websiteAnalysis: WebsiteAnalysisDTO | null;
  opportunity: OpportunityDTO | null;
  aiAnalyses: AIAnalysisDTO[];
  contacts: ContactDTO[];
}

export interface DashboardRecentActivityDTO extends CRMActivityDTO {
  companyName: string;
}

export interface CreditTransactionDTO {
  id: string;
  type: CreditTransactionType;
  amount: number;
  description: string;
  referenceType: string | null;
  referenceId: string | null;
  createdAt: string;
}

export interface CreditsSummaryDTO {
  credits: number;
  plan: PlanType;
}

export interface DashboardSummaryDTO {
  totalOpportunities: number;
  newOpportunities: number;
  contactReady: number;
  veryHighOpportunities: number;
  companiesWithoutWebsite: number;
  contacted: number;
  replied: number;
  meetings: number;
  proposals: number;
  won: number;
  lost: number;
  responseRate: number | null;
  meetingRate: number | null;
  closingRate: number | null;
  totalProposalValue: number;
  wonValue: number;
  opportunitiesWithoutContact: number;
  overdueFollowUps: number;
  averageScore: number;
}

export interface DashboardFunnelStageDTO {
  status: OpportunityStatus;
  count: number;
}

export interface DashboardServiceSliceDTO {
  service: RecommendedService;
  count: number;
}

export interface DashboardCitySliceDTO {
  city: string;
  count: number;
}

export interface ProposalItemDTO {
  id: string;
  type: ProposalItemType;
  name: string;
  description: string | null;
  quantity: number;
  unitPrice: number;
  total: number;
  included: boolean;
  position: number;
}

export interface ProposalTimelineItemDTO {
  id: string;
  phase: string;
  description: string | null;
  estimatedDays: number | null;
  position: number;
}

export interface ProposalEventDTO {
  id: string;
  type: string;
  fromStatus: ProposalStatus | null;
  toStatus: ProposalStatus | null;
  description: string | null;
  userName: string | null;
  createdAt: string;
}

export interface ProposalDTO {
  id: string;
  number: string;
  title: string;
  status: ProposalStatus;
  companyId: string;
  companyName: string;
  opportunityId: string | null;
  recommendedService: RecommendedService;
  selectedService: RecommendedService;
  currency: string;
  subtotal: number;
  discountValue: number;
  total: number;
  upfrontPercentage: number | null;
  installmentCount: number | null;
  installmentValue: number | null;
  maintenanceValue: number | null;
  deliveryDays: number | null;
  validUntil: string | null;
  executiveSummary: string | null;
  diagnosis: string | null;
  recommendedSolution: string | null;
  assumptions: string[];
  exclusions: string[];
  nextSteps: string[];
  terms: string | null;
  internalNotes: string | null;
  contentGeneratedAt: string | null;
  sentAt: string | null;
  acceptedAt: string | null;
  rejectedAt: string | null;
  createdAt: string;
  updatedAt: string;
  items: ProposalItemDTO[];
  timeline: ProposalTimelineItemDTO[];
  events: ProposalEventDTO[];
}

export interface ProposalListItemDTO {
  id: string;
  number: string;
  title: string;
  companyId: string;
  companyName: string;
  selectedService: RecommendedService;
  total: number;
  status: ProposalStatus;
  validUntil: string | null;
  createdAt: string;
}

export interface ScopeSuggestionDTO {
  service: RecommendedService;
  preliminary: boolean;
  warning: string | null;
  items: {
    type: ProposalItemType;
    name: string;
    description: string | null;
  }[];
  timeline: {
    phase: string;
    description: string | null;
    estimatedDays: number | null;
  }[];
}

export interface NicheInsightDTO {
  niche: string;
  totalCompanies: number;
  companiesWithoutWebsite: number;
  companiesWithWeakWebsite: number;
  highOpportunityCount: number;
  veryHighOpportunityCount: number;
  averageScore: number;
  contactableCompanies: number;
  searchCount: number;
  lastAnalyzedAt: string | null;
  /** (high + veryHigh) / totalCompanies, 0..1 */
  opportunityRate: number;
  /** totalCompanies < NICHE_INSIGHTS_MIN_SAMPLE — show "Dados iniciais". */
  smallSample: boolean;
}

export interface NicheSuggestionDTO {
  niche: string;
  insight: NicheInsightDTO | null;
}

export interface PaginatedDTO<T> {
  items: T[];
  page: number;
  perPage: number;
  total: number;
  totalPages: number;
}

// Contagens do conjunto INTEIRO que casa com os filtros — não só a página
// visível. Os cards de resumo de Oportunidades precisam disso: contar só os 20
// itens da página dá sempre "20 de 20" porque a lista vem ordenada por score.
export interface OpportunityListAggregates {
  hotCount: number;
  noWebsiteCount: number;
  favoriteCount: number;
}

export interface OpportunityListDTO extends PaginatedDTO<OpportunityDTO> {
  aggregates: OpportunityListAggregates;
}

export interface ApiErrorDTO {
  statusCode: number;
  error: string;
  message: string;
  requestId?: string;
}

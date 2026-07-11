import {
  type ActivityType,
  type CreditTransactionType,
  type MessageChannel,
  type MessageTone,
  type OpportunityPriority,
  type OpportunityStatus,
  type OrgRole,
  type PlanType,
  type RecommendedService,
  type SearchStatus,
  type WebsiteAnalysisStatus
} from "./enums.js";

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
  createdAt: string;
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
  status: OpportunityStatus;
  favorite: boolean;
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
  scheduledAt: string | null;
  completedAt: string | null;
  createdAt: string;
}

export interface CRMBoardColumnDTO {
  status: OpportunityStatus;
  total: number;
  opportunities: OpportunityDTO[];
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
  veryHighOpportunities: number;
  companiesWithoutWebsite: number;
  contacted: number;
  replied: number;
  meetings: number;
  proposals: number;
  won: number;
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

export interface PaginatedDTO<T> {
  items: T[];
  page: number;
  perPage: number;
  total: number;
  totalPages: number;
}

export interface ApiErrorDTO {
  statusCode: number;
  error: string;
  message: string;
  requestId?: string;
}
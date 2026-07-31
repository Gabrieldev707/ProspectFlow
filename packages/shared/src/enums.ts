/**
 * Domain enums shared between api, worker and web.
 * Kept independent from Prisma so the frontend never imports the database client.
 */

export const SearchStatus = {
  DRAFT: "DRAFT",
  QUEUED: "QUEUED",
  RUNNING: "RUNNING",
  COMPLETED: "COMPLETED",
  FAILED: "FAILED",
  CANCELLED: "CANCELLED"
} as const;
export type SearchStatus = (typeof SearchStatus)[keyof typeof SearchStatus];

export const OpportunityPriority = {
  LOW: "LOW",
  MEDIUM: "MEDIUM",
  HIGH: "HIGH",
  VERY_HIGH: "VERY_HIGH"
} as const;
export type OpportunityPriority =
  (typeof OpportunityPriority)[keyof typeof OpportunityPriority];

export const ConfidenceLevel = {
  LOW: "LOW",
  MEDIUM: "MEDIUM",
  HIGH: "HIGH"
} as const;
export type ConfidenceLevel =
  (typeof ConfidenceLevel)[keyof typeof ConfidenceLevel];

export const EvidenceField = {
  WEBSITE: "WEBSITE",
  PHONE: "PHONE",
  WHATSAPP: "WHATSAPP",
  EMAIL: "EMAIL",
  INSTAGRAM: "INSTAGRAM",
  CNPJ: "CNPJ",
  ADDRESS: "ADDRESS",
  BUSINESS_NAME: "BUSINESS_NAME"
} as const;
export type EvidenceField = (typeof EvidenceField)[keyof typeof EvidenceField];

export const EvidenceSource = {
  GEOAPIFY: "GEOAPIFY",
  GOOGLE_PLACES: "GOOGLE_PLACES",
  COMPANY_WEBSITE: "COMPANY_WEBSITE",
  SERPER: "SERPER",
  CNPJ_REGISTRY: "CNPJ_REGISTRY",
  MANUAL: "MANUAL"
} as const;
export type EvidenceSource =
  (typeof EvidenceSource)[keyof typeof EvidenceSource];

export const ExtractionMethod = {
  API: "API",
  JSON_LD: "JSON_LD",
  HTML_LINK: "HTML_LINK",
  VISIBLE_TEXT: "VISIBLE_TEXT",
  SEARCH_RESULT: "SEARCH_RESULT",
  MANUAL_INPUT: "MANUAL_INPUT"
} as const;
export type ExtractionMethod =
  (typeof ExtractionMethod)[keyof typeof ExtractionMethod];

export const EvidenceStatus = {
  CANDIDATE: "CANDIDATE",
  ACCEPTED: "ACCEPTED",
  REJECTED: "REJECTED",
  REVIEW_REQUIRED: "REVIEW_REQUIRED",
  SUPERSEDED: "SUPERSEDED"
} as const;
export type EvidenceStatus =
  (typeof EvidenceStatus)[keyof typeof EvidenceStatus];

export const RecommendedService = {
  LANDING_PAGE: "LANDING_PAGE",
  INSTITUTIONAL_WEBSITE: "INSTITUTIONAL_WEBSITE",
  E_COMMERCE: "E_COMMERCE",
  CATALOG: "CATALOG",
  BOOKING_SYSTEM: "BOOKING_SYSTEM",
  CRM: "CRM",
  CUSTOM_SYSTEM: "CUSTOM_SYSTEM",
  REAL_ESTATE_SYSTEM: "REAL_ESTATE_SYSTEM",
  CLINIC_SYSTEM: "CLINIC_SYSTEM",
  AUTOMATION: "AUTOMATION",
  SEO: "SEO",
  WEBSITE_REDESIGN: "WEBSITE_REDESIGN",
  SOCIAL_MEDIA_PAGE: "SOCIAL_MEDIA_PAGE",
  UNKNOWN: "UNKNOWN"
} as const;
export type RecommendedService =
  (typeof RecommendedService)[keyof typeof RecommendedService];

export const OpportunityStatus = {
  NEW: "NEW",
  REVIEWED: "REVIEWED",
  CONTACT_READY: "CONTACT_READY",
  CONTACTED: "CONTACTED",
  REPLIED: "REPLIED",
  MEETING: "MEETING",
  PROPOSAL: "PROPOSAL",
  WON: "WON",
  LOST: "LOST",
  ARCHIVED: "ARCHIVED"
} as const;
export type OpportunityStatus =
  (typeof OpportunityStatus)[keyof typeof OpportunityStatus];

export const ActivityType = {
  NOTE: "NOTE",
  CALL: "CALL",
  WHATSAPP: "WHATSAPP",
  EMAIL: "EMAIL",
  INSTAGRAM: "INSTAGRAM",
  LINKEDIN: "LINKEDIN",
  MEETING: "MEETING",
  FOLLOW_UP: "FOLLOW_UP",
  STATUS_CHANGE: "STATUS_CHANGE",
  PROPOSAL: "PROPOSAL",
  SYSTEM: "SYSTEM"
} as const;
export type ActivityType = (typeof ActivityType)[keyof typeof ActivityType];

export const CreditTransactionType = {
  CREDIT: "CREDIT",
  DEBIT: "DEBIT",
  REFUND: "REFUND"
} as const;
export type CreditTransactionType =
  (typeof CreditTransactionType)[keyof typeof CreditTransactionType];

export const OrgRole = {
  OWNER: "OWNER",
  MEMBER: "MEMBER"
} as const;
export type OrgRole = (typeof OrgRole)[keyof typeof OrgRole];

export const PlanType = {
  FREE: "FREE",
  STARTER: "STARTER",
  PRO: "PRO"
} as const;
export type PlanType = (typeof PlanType)[keyof typeof PlanType];

export const JobStatus = {
  PENDING: "PENDING",
  RUNNING: "RUNNING",
  COMPLETED: "COMPLETED",
  FAILED: "FAILED"
} as const;
export type JobStatus = (typeof JobStatus)[keyof typeof JobStatus];

export const WebsiteAnalysisStatus = {
  PENDING: "PENDING",
  COMPLETED: "COMPLETED",
  UNREACHABLE: "UNREACHABLE",
  FAILED: "FAILED",
  NO_WEBSITE: "NO_WEBSITE",
  JS_RENDER_REQUIRED: "JS_RENDER_REQUIRED"
} as const;
export type WebsiteAnalysisStatus =
  (typeof WebsiteAnalysisStatus)[keyof typeof WebsiteAnalysisStatus];

export const SearchDataSource = {
  GOOGLE_PLACES: "GOOGLE_PLACES",
  GEOAPIFY: "GEOAPIFY",
  /** Censo oficial da Receita Federal (Dados Abertos do CNPJ). */
  RECEITA_FEDERAL: "RECEITA_FEDERAL",
  MOCK: "MOCK",
  IMPORTED: "IMPORTED"
} as const;
export type SearchDataSource = (typeof SearchDataSource)[keyof typeof SearchDataSource];

/**
 * Explicit website knowledge states. A provider not returning a URL is
 * NEVER proof that the business has no website — that is UNKNOWN.
 * VERIFIED_ABSENT is reserved for a dedicated verification step that
 * actively searches for a site and finds no reliable result.
 */
export const WebsitePresence = {
  PRESENT: "PRESENT",
  UNKNOWN: "UNKNOWN",
  VERIFIED_ABSENT: "VERIFIED_ABSENT"
} as const;
export type WebsitePresence = (typeof WebsitePresence)[keyof typeof WebsitePresence];

export const WebsiteStatus = {
  FOUND: "FOUND",
  UNKNOWN: "UNKNOWN",
  NOT_FOUND_AFTER_SEARCH: "NOT_FOUND_AFTER_SEARCH",
  INACCESSIBLE: "INACCESSIBLE",
  JS_RENDER_REQUIRED: "JS_RENDER_REQUIRED"
} as const;
export type WebsiteStatus = (typeof WebsiteStatus)[keyof typeof WebsiteStatus];

export const EnrichmentStatus = {
  PENDING: "PENDING",
  PARTIAL: "PARTIAL",
  COMPLETE: "COMPLETE",
  REVIEW_REQUIRED: "REVIEW_REQUIRED",
  FAILED: "FAILED"
} as const;
export type EnrichmentStatus =
  (typeof EnrichmentStatus)[keyof typeof EnrichmentStatus];

export const BusinessStatus = {
  OPERATIONAL: "OPERATIONAL",
  CLOSED_TEMPORARILY: "CLOSED_TEMPORARILY",
  CLOSED_PERMANENTLY: "CLOSED_PERMANENTLY"
} as const;
export type BusinessStatus = (typeof BusinessStatus)[keyof typeof BusinessStatus];

export const ProposalStatus = {
  DRAFT: "DRAFT",
  READY: "READY",
  SENT: "SENT",
  VIEWED: "VIEWED",
  NEGOTIATING: "NEGOTIATING",
  ACCEPTED: "ACCEPTED",
  REJECTED: "REJECTED",
  EXPIRED: "EXPIRED",
  CANCELLED: "CANCELLED"
} as const;
export type ProposalStatus = (typeof ProposalStatus)[keyof typeof ProposalStatus];

export const ProposalItemType = {
  SERVICE: "SERVICE",
  OPTIONAL: "OPTIONAL",
  MAINTENANCE: "MAINTENANCE",
  HOSTING: "HOSTING",
  DOMAIN: "DOMAIN",
  DISCOUNT: "DISCOUNT",
  OTHER: "OTHER"
} as const;
export type ProposalItemType = (typeof ProposalItemType)[keyof typeof ProposalItemType];

export const MessageChannel = {
  WHATSAPP: "WHATSAPP",
  EMAIL: "EMAIL",
  INSTAGRAM: "INSTAGRAM",
  LINKEDIN: "LINKEDIN"
} as const;
export type MessageChannel = (typeof MessageChannel)[keyof typeof MessageChannel];

export const MessageTone = {
  PROFESSIONAL: "PROFESSIONAL",
  FRIENDLY: "FRIENDLY",
  DIRECT: "DIRECT"
} as const;
export type MessageTone = (typeof MessageTone)[keyof typeof MessageTone];

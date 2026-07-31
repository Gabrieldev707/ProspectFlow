import {
  type ConfidenceLevel,
  type EvidenceField,
  type EvidenceSource,
  type ExtractionMethod
} from "../enums.js";

export interface DiscoveryParams {
  organizationId: string;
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

export interface CompanyCandidate {
  provider: "geoapify" | "google" | string;
  externalId: string;
  name: string;
  category: string | null;
  subCategory: string | null;
  addressLine: string | null;
  district: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  postalCode: string | null;
  latitude: number | null;
  longitude: number | null;
  rawContactSignals: {
    phone?: string | null;
    websiteUrl?: string | null;
    email?: string | null;
  };
  metadata?: Record<string, unknown>;
}

export interface DiscoveryProvider {
  readonly name: string;
  discover(params: DiscoveryParams): Promise<CompanyCandidate[]>;
}

export interface CompanyDetails {
  externalId: string;
  description?: string | null;
  openingHours?: string[] | null;
  phone?: string | null;
  websiteUrl?: string | null;
  email?: string | null;
  instagramUrl?: string | null;
  rating?: number | null;
  reviewsCount?: number | null;
}

export interface CompanyDetailsProvider {
  readonly name: string;
  getDetails(externalId: string): Promise<CompanyDetails | null>;
}

export interface SearchCompanyParams {
  name: string;
  city: string;
  state?: string | null;
  district?: string | null;
  phone?: string | null;
  maxQueries?: number;
}

/**
 * Um resultado de busca pode ser o site institucional da empresa ou o perfil
 * dela numa rede social. São evidências de campos diferentes (WEBSITE vs
 * INSTAGRAM) e não podem ser tratadas como a mesma coisa.
 */
export type CandidateKind = "WEBSITE" | "INSTAGRAM";

export interface CandidateMatchResult {
  kind: CandidateKind;
  candidateUrl: string;
  normalizedDomain: string;
  title: string;
  snippet: string;
  /** Para INSTAGRAM: bio do perfil vinda do índice do Google (nunca de scraping). */
  bioSnippet?: string | null;
  matchScore: number;
  strongAnchors: string[];
  weakSignals: string[];
  conflicts: string[];
  status: "ACCEPTED" | "REVIEW_REQUIRED" | "REJECTED";
  reasons: string[];
}

export interface SearchFallbackProvider {
  readonly name: string;
  search(params: SearchCompanyParams): Promise<CandidateMatchResult[]>;
}

export interface CompanyEvidenceCandidate {
  field: EvidenceField;
  value: string;
  normalizedValue: string;
  source: EvidenceSource;
  sourceUrl?: string | null;
  extractionMethod: ExtractionMethod;
  confidence: ConfidenceLevel;
  matchScore?: number | null;
}

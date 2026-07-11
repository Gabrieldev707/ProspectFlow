import { OpportunityStatus } from "./enums.js";

/** BullMQ queue names. Single source of truth for api (producers) and worker (consumers). */
export const QUEUES = {
  COMPANY_DISCOVERY: "company-discovery",
  COMPANY_ENRICHMENT: "company-enrichment",
  WEBSITE_ANALYSIS: "website-analysis",
  OPPORTUNITY_SCORING: "opportunity-scoring",
  AI_ANALYSIS: "ai-analysis",
  SEARCH_FINALIZATION: "search-finalization"
} as const;
export type QueueName = (typeof QUEUES)[keyof typeof QUEUES];

/** Internal credit costs per operation (spec section 21). */
export const CREDIT_COSTS = {
  SEARCH_CREATE: 1,
  COMPANY_DISCOVERED: 0,
  COMPANY_ENRICHMENT: 1,
  WEBSITE_ANALYSIS: 1,
  AI_DIAGNOSIS: 3,
  AI_MESSAGE: 1,
  AI_FOLLOW_UP: 1
} as const;
export type CreditCostKey = keyof typeof CREDIT_COSTS;

/** Score ranges mapped to priority (spec section 10). */
export const PRIORITY_THRESHOLDS = {
  MEDIUM: 30,
  HIGH: 55,
  VERY_HIGH: 75
} as const;

export const SEED_CREDITS = 10_000;

export const JOB_DEFAULTS = {
  MAX_ATTEMPTS: 3,
  BACKOFF_DELAY_MS: 3_000
} as const;

export const API_PREFIX = "/api/v1";

/** Ordered funnel stages — shared by the CRM board, the dashboard funnel and the UI. */
export const FUNNEL_STATUS_ORDER: OpportunityStatus[] = [
  OpportunityStatus.NEW,
  OpportunityStatus.REVIEWED,
  OpportunityStatus.CONTACT_READY,
  OpportunityStatus.CONTACTED,
  OpportunityStatus.REPLIED,
  OpportunityStatus.MEETING,
  OpportunityStatus.PROPOSAL,
  OpportunityStatus.WON,
  OpportunityStatus.LOST
];

/** Human labels (pt-BR) — single source for API activity titles and web UI. */
export const OPPORTUNITY_STATUS_LABELS: Record<OpportunityStatus, string> = {
  NEW: "Nova",
  REVIEWED: "Analisada",
  CONTACT_READY: "Pronta para contato",
  CONTACTED: "Contatada",
  REPLIED: "Respondeu",
  MEETING: "Reunião",
  PROPOSAL: "Proposta",
  WON: "Ganha",
  LOST: "Perdida",
  ARCHIVED: "Arquivada"
};

/** Shown in the UI next to outreach features (spec section 23). */
export const RESPONSIBLE_USE_NOTICE =
  "Use os dados de forma responsável, respeitando a LGPD, os termos das plataformas e as regras de comunicação comercial aplicáveis.";

/** Stable error codes persisted on Search.errorCode — never include secrets. */
export const SEARCH_ERROR_CODES = {
  PLACES_NOT_CONFIGURED: "PLACES_NOT_CONFIGURED",
  PLACES_REQUEST_FAILED: "PLACES_REQUEST_FAILED",
  UNKNOWN: "UNKNOWN"
} as const;
export type SearchErrorCode =
  (typeof SEARCH_ERROR_CODES)[keyof typeof SEARCH_ERROR_CODES];

export const PLACES_NOT_CONFIGURED_MESSAGE =
  "A pesquisa com dados reais não está configurada. Adicione uma chave válida do Google Places no backend.";

/** Static niche chips shown under the niche field ("Sugestões de segmentos"). */
export const NICHE_SUGGESTIONS: string[] = [
  "Clínicas odontológicas",
  "Clínicas de estética",
  "Imobiliárias",
  "Advocacia",
  "Restaurantes",
  "Academias",
  "Salões de beleza",
  "Lojas de móveis",
  "Lojas de iluminação",
  "Contabilidades",
  "Escolas particulares",
  "Fisioterapia",
  "Arquitetura",
  "Energia solar"
];

/** Below this sample size, insights are flagged as preliminary. */
export const NICHE_INSIGHTS_MIN_SAMPLE = 20;
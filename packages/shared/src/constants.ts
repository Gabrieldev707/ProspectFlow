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

/** Shown in the UI next to outreach features (spec section 23). */
export const RESPONSIBLE_USE_NOTICE =
  "Use os dados de forma responsável, respeitando a LGPD, os termos das plataformas e as regras de comunicação comercial aplicáveis.";
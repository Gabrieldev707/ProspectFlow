import { OpportunityStatus, type ConfidenceLevel } from "./enums.js";
import { type PlacesProviderCapabilities } from "./types.js";

/** BullMQ queue names. Single source of truth for api (producers) and worker (consumers). */
export const QUEUES = {
  COMPANY_DISCOVERY: "company-discovery",
  COMPANY_ENRICHMENT: "company-enrichment",
  WEBSITE_ANALYSIS: "website-analysis",
  OPPORTUNITY_SCORING: "opportunity-scoring",
  AI_ANALYSIS: "ai-analysis",
  SEARCH_FINALIZATION: "search-finalization",
  MARKET_RADAR_SCAN: "market-radar-scan"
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
  AI_FOLLOW_UP: 1,
  MARKET_RADAR_SCAN: 1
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

export const CONFIDENCE_LABELS: Record<ConfidenceLevel, string> = {
  LOW: "Baixa",
  MEDIUM: "Média",
  HIGH: "Alta"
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
  "A pesquisa com dados reais não está configurada. Configure a chave do provedor de busca (GEOAPIFY_API_KEY ou GOOGLE_PLACES_API_KEY) no backend.";

/**
 * Capabilities per provider, keyed by Company.externalProvider. The scoring
 * engine consults this so a record is never penalized for a field its
 * provider cannot supply (OSM/Geoapify has no ratings or review counts).
 */
export const DEFAULT_PROVIDER_CAPABILITIES: PlacesProviderCapabilities = {
  ratings: true,
  reviewsCount: true,
  reliableBusinessStatus: true,
  website: true,
  phone: true,
  openingHours: true
};

export const PROVIDER_CAPABILITIES: Record<string, PlacesProviderCapabilities> = {
  google: DEFAULT_PROVIDER_CAPABILITIES,
  mock: DEFAULT_PROVIDER_CAPABILITIES,
  geoapify: {
    ratings: false,
    reviewsCount: false,
    reliableBusinessStatus: false,
    website: true,
    phone: true,
    openingHours: true
  },
  /**
   * A Receita faltava aqui, e a omissão custava caro.
   *
   * Sem entrada, `capabilitiesForProvider("receita")` caía no padrão, que
   * declara `ratings: true` — o motor passava a acreditar que a Receita
   * fornece nota. Duas consequências:
   *
   *   1. a ausência de nota virava lacuna de dado, derrubando a confiança;
   *   2. o bônus "negócio validado sem site" (25 pontos) exige
   *      `!capabilities.ratings` como alternativa à reputação. Com `true`,
   *      essa porta ficava trancada e NENHUM lead da Receita conseguia os 25.
   *
   * Efeito medido: o teto do score parava em 47, a régua de prioridade alta
   * pede 55, e 1.859 oportunidades ficavam empilhadas em MEDIUM. O painel
   * prometia priorizar e devolvia uma lista plana.
   *
   * `situacaoCadastral` é o dado mais confiável que existe sobre a empresa
   * estar viva — daí `reliableBusinessStatus: true`, diferente do OSM.
   */
  receita: {
    ratings: false,
    reviewsCount: false,
    reliableBusinessStatus: true,
    website: false,
    phone: true,
    openingHours: false
  }
};

export function capabilitiesForProvider(
  provider: string | null | undefined
): PlacesProviderCapabilities {
  return PROVIDER_CAPABILITIES[provider ?? ""] ?? DEFAULT_PROVIDER_CAPABILITIES;
}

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

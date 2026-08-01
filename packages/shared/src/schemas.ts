import { z } from "zod";
import {
  ActivityType,
  BusinessStatus,
  ConfidenceLevel,
  CreditTransactionType,
  MessageChannel,
  MessageTone,
  OpportunityPriority,
  OpportunityStatus,
  ProposalItemType,
  ProposalStatus,
  RecommendedService,
  SearchDataSource,
  SearchStatus
} from "./enums.js";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const enumValues = <T extends Record<string, string>>(obj: T) =>
  Object.values(obj) as [T[keyof T], ...T[keyof T][]];

/**
 * Querystrings arrive as strings; an EMPTY string must mean "absent",
 * never 0 (z.coerce.number() alone turns "" into 0).
 */
const emptyToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const queryInt = (schema: z.ZodTypeAny) => z.preprocess(emptyToUndefined, schema);
const queryNumber = (schema: z.ZodTypeAny) => z.preprocess(emptyToUndefined, schema);
const optionalQueryString = (max: number) =>
  z.preprocess(emptyToUndefined, z.string().trim().max(max).optional());
const optionalQueryDate = z.preprocess(
  emptyToUndefined,
  z.coerce.date().optional()
);

export const paginationSchema = z.object({
  page: queryInt(z.coerce.number().int().min(1).default(1)),
  perPage: queryInt(z.coerce.number().int().min(1).max(100).default(20))
});
export type PaginationInput = z.infer<typeof paginationSchema>;

const optionalBoolean = z.preprocess(
  emptyToUndefined,
  z
    .union([z.boolean(), z.enum(["true", "false"])])
    .transform((value) => (typeof value === "boolean" ? value : value === "true"))
    .optional()
);

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

export const registerSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email().max(254),
  password: z.string().min(8).max(128),
  organizationName: z.string().min(2).max(120)
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1)
});
export type LoginInput = z.infer<typeof loginSchema>;

export const refreshSchema = z.object({
  refreshToken: z.string().min(10)
});
export type RefreshInput = z.infer<typeof refreshSchema>;

// ---------------------------------------------------------------------------
// Searches
// ---------------------------------------------------------------------------

export const createSearchSchema = z.object({
  name: z.string().min(2).max(160),
  country: z.string().min(2).max(80).default("Brasil"),
  // Estado opcional: obrigar cidade E estado é atrito, e o município quase
  // sempre resolve a UF sozinho. Quando houver homônimo em estados diferentes
  // ("Bonito" existe em MS, PE e PA), a busca devolve vazio e o estado passa a
  // ser necessário — melhor do que escolher um por conta própria.
  state: z.string().max(80).optional().default(""),
  city: z.string().min(2).max(120),
  district: z.string().max(120).optional().nullable(),
  latitude: z.number().min(-90).max(90).optional().nullable(),
  longitude: z.number().min(-180).max(180).optional().nullable(),
  radiusKm: z.number().min(1).max(100).default(10),
  niche: z.string().min(2).max(160),
  keywords: z.array(z.string().min(1).max(60)).max(20).default([]),
  // Google Places Text Search caps at ~60 results per query.
  maxResults: z.number().int().min(1).max(60).default(60)
});
export type CreateSearchInput = z.infer<typeof createSearchSchema>;

export const listSearchesQuerySchema = paginationSchema.extend({
  status: z.enum(enumValues(SearchStatus)).optional()
});
export type ListSearchesQuery = z.infer<typeof listSearchesQuerySchema>;

// ---------------------------------------------------------------------------
// Companies
// ---------------------------------------------------------------------------

export const listCompaniesQuerySchema = paginationSchema.extend({
  search: optionalQueryString(160),
  name: optionalQueryString(160),
  city: optionalQueryString(120),
  district: optionalQueryString(120),
  state: optionalQueryString(80),
  category: optionalQueryString(160),
  subCategory: optionalQueryString(160),
  hasPhone: optionalBoolean,
  hasWhatsapp: optionalBoolean,
  hasWebsite: optionalBoolean,
  hasInstagram: optionalBoolean,
  minRating: queryNumber(z.coerce.number().min(0).max(5).optional()),
  minReviews: queryInt(z.coerce.number().int().min(0).optional()),
  source: optionalQueryString(80),
  dataSource: z.preprocess(
    emptyToUndefined,
    z.enum(enumValues(SearchDataSource)).optional()
  ),
  businessStatus: z.preprocess(
    emptyToUndefined,
    z.enum(enumValues(BusinessStatus)).optional()
  ),
  analyzed: optionalBoolean,
  collectedFrom: optionalQueryDate,
  collectedTo: optionalQueryDate,
  searchId: optionalQueryString(120),
  sortBy: z.preprocess(
    emptyToUndefined,
    z.enum(["createdAt", "name", "rating", "reviewsCount"]).default("createdAt")
  ),
  sortOrder: z.preprocess(
    emptyToUndefined,
    z.enum(["asc", "desc"]).default("desc")
  )
});
export type ListCompaniesQuery = z.infer<typeof listCompaniesQuerySchema>;

// ---------------------------------------------------------------------------
// Opportunities
// ---------------------------------------------------------------------------

export const listOpportunitiesQuerySchema = paginationSchema.extend({
  search: optionalQueryString(160),
  city: optionalQueryString(120),
  district: optionalQueryString(120),
  state: optionalQueryString(80),
  niche: optionalQueryString(160),
  category: optionalQueryString(160),
  minScore: queryInt(z.coerce.number().int().min(0).max(100).optional()),
  maxScore: queryInt(z.coerce.number().int().min(0).max(100).optional()),
  priority: z.preprocess(emptyToUndefined, z.enum(enumValues(OpportunityPriority)).optional()),
  confidence: z.preprocess(emptyToUndefined, z.enum(enumValues(ConfidenceLevel)).optional()),
  status: z.preprocess(emptyToUndefined, z.enum(enumValues(OpportunityStatus)).optional()),
  recommendedService: z.preprocess(emptyToUndefined, z.enum(enumValues(RecommendedService)).optional()),
  hasWebsite: optionalBoolean,
  withoutWebsite: optionalBoolean,
  weakWebsite: optionalBoolean,
  websiteDown: optionalBoolean,
  hasPhone: optionalBoolean,
  hasWhatsapp: optionalBoolean,
  hasInstagram: optionalBoolean,
  hasEmail: optionalBoolean,
  favorite: optionalBoolean,
  minReviews: queryInt(z.coerce.number().int().min(0).optional()),
  lastActivityFrom: optionalQueryDate,
  lastActivityTo: optionalQueryDate,
  noContactDays: queryInt(z.coerce.number().int().min(1).max(3650).optional()),
  searchId: optionalQueryString(120),
  sortBy: z.preprocess(
    emptyToUndefined,
    z
      .enum(["score", "createdAt", "name", "reviewsCount", "rating", "lastActivity", "inactivity"])
      .default("score")
  ),
  sortOrder: z.preprocess(
    emptyToUndefined,
    z.enum(["asc", "desc"]).default("desc")
  )
}).superRefine((value, context) => {
  if (
    value.minScore !== undefined &&
    value.maxScore !== undefined &&
    value.minScore > value.maxScore
  ) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["maxScore"],
      message: "maxScore deve ser maior ou igual a minScore"
    });
  }
});
export type ListOpportunitiesQuery = z.infer<typeof listOpportunitiesQuerySchema>;

export const updateOpportunitySchema = z.object({
  status: z.enum(enumValues(OpportunityStatus)).optional(),
  statusConfirmed: z.boolean().optional(),
  statusNote: z.string().trim().max(2000).optional().nullable(),
  lossReason: z.string().trim().max(1000).optional().nullable(),
  favorite: z.boolean().optional(),
  recommendedService: z.enum(enumValues(RecommendedService)).optional()
});
export type UpdateOpportunityInput = z.infer<typeof updateOpportunitySchema>;

export const transitionOpportunitySchema = z
  .object({
    to: z.enum(enumValues(OpportunityStatus)),
    confirmed: z.boolean().default(false),
    note: z.string().trim().max(2000).optional().nullable(),
    lossReason: z.string().trim().max(1000).optional().nullable()
  })
  .superRefine((value, context) => {
    if (value.to === OpportunityStatus.LOST && !value.lossReason) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["lossReason"],
        message: "Informe o motivo da perda"
      });
    }
  });
export type TransitionOpportunityInput = z.infer<
  typeof transitionOpportunitySchema
>;

export const generateMessageSchema = z.object({
  channel: z.enum(enumValues(MessageChannel)).default(MessageChannel.WHATSAPP),
  tone: z.enum(enumValues(MessageTone)).default(MessageTone.PROFESSIONAL)
});
export type GenerateMessageInput = z.infer<typeof generateMessageSchema>;

export const generateFollowUpSchema = z.object({
  channel: z.enum(enumValues(MessageChannel)).default(MessageChannel.WHATSAPP)
});
export type GenerateFollowUpInput = z.infer<typeof generateFollowUpSchema>;

// ---------------------------------------------------------------------------
// CRM
// ---------------------------------------------------------------------------

export const createActivitySchema = z.object({
  opportunityId: z.string().min(1),
  type: z.enum(enumValues(ActivityType)),
  title: z.string().min(1).max(200),
  description: z.string().max(4000).optional().nullable(),
  scheduledAt: z.coerce.date().optional().nullable()
});
export type CreateActivityInput = z.infer<typeof createActivitySchema>;

export const updateActivitySchema = z.object({
  title: z.string().min(1).max(200).optional(),
  description: z.string().max(4000).optional().nullable(),
  scheduledAt: z.coerce.date().optional().nullable(),
  completedAt: z.coerce.date().optional().nullable()
});
export type UpdateActivityInput = z.infer<typeof updateActivitySchema>;

export const listActivitiesQuerySchema = paginationSchema.extend({
  opportunityId: z.string().optional(),
  type: z.enum(enumValues(ActivityType)).optional()
});
export type ListActivitiesQuery = z.infer<typeof listActivitiesQuerySchema>;

// ---------------------------------------------------------------------------
// Credits
// ---------------------------------------------------------------------------

export const listCreditTransactionsQuerySchema = paginationSchema.extend({
  type: z.preprocess(emptyToUndefined, z.enum(enumValues(CreditTransactionType)).optional())
});
export type ListCreditTransactionsQuery = z.infer<
  typeof listCreditTransactionsQuerySchema
>;

// ---------------------------------------------------------------------------
// Proposals
// ---------------------------------------------------------------------------

const money = z.number().min(-1_000_000).max(10_000_000);

export const createProposalSchema = z.object({
  companyId: z.string({ required_error: "Selecione uma empresa para a proposta" }).min(1, "Selecione uma empresa para a proposta"),
  opportunityId: z.string().min(1).optional().nullable(),
  title: z
    .string({ required_error: "O título da proposta é obrigatório" })
    .min(2, "O título da proposta deve ter pelo menos 2 caracteres")
    .max(200, "O título não pode exceder 200 caracteres"),
  selectedService: z.enum(enumValues(RecommendedService), {
    required_error: "Selecione um serviço válido"
  })
});
export type CreateProposalInput = z.infer<typeof createProposalSchema>;

export const updateProposalSchema = z.object({
  title: z.string().min(2).max(200).optional(),
  selectedService: z.enum(enumValues(RecommendedService)).optional(),
  discountValue: money.min(0).optional(),
  upfrontPercentage: z.number().int().min(0).max(100).optional().nullable(),
  installmentCount: z.number().int().min(1).max(48).optional().nullable(),
  maintenanceValue: money.min(0).optional().nullable(),
  deliveryDays: z.number().int().min(1).max(720).optional().nullable(),
  validUntil: z.coerce.date().optional().nullable(),
  executiveSummary: z.string().max(6000).optional().nullable(),
  diagnosis: z.string().max(6000).optional().nullable(),
  recommendedSolution: z.string().max(6000).optional().nullable(),
  assumptions: z.array(z.string().min(1).max(400)).max(30).optional(),
  exclusions: z.array(z.string().min(1).max(400)).max(30).optional(),
  nextSteps: z.array(z.string().min(1).max(400)).max(30).optional(),
  terms: z.string().max(6000).optional().nullable(),
  internalNotes: z.string().max(6000).optional().nullable()
});
export type UpdateProposalInput = z.infer<typeof updateProposalSchema>;

export const listProposalsQuerySchema = paginationSchema.extend({
  status: z.enum(enumValues(ProposalStatus)).optional(),
  companyId: z.string().optional(),
  search: z.string().max(160).optional()
});
export type ListProposalsQuery = z.infer<typeof listProposalsQuerySchema>;

export const createProposalItemSchema = z.object({
  type: z.enum(enumValues(ProposalItemType)).default(ProposalItemType.SERVICE),
  name: z.string().min(1).max(200),
  description: z.string().max(2000).optional().nullable(),
  quantity: z.number().min(0.01).max(10_000).default(1),
  unitPrice: money,
  included: z.boolean().default(true)
});
export type CreateProposalItemInput = z.infer<typeof createProposalItemSchema>;

export const updateProposalItemSchema = z.object({
  type: z.enum(enumValues(ProposalItemType)).optional(),
  name: z.string().min(1).max(200).optional(),
  description: z.string().max(2000).optional().nullable(),
  quantity: z.number().min(0.01).max(10_000).optional(),
  unitPrice: money.optional(),
  included: z.boolean().optional()
});
export type UpdateProposalItemInput = z.infer<typeof updateProposalItemSchema>;

export const reorderProposalItemsSchema = z.object({
  itemIds: z.array(z.string().min(1)).min(1).max(100)
});
export type ReorderProposalItemsInput = z.infer<typeof reorderProposalItemsSchema>;

export const rejectProposalSchema = z.object({
  reason: z.string().max(1000).optional().nullable(),
  markOpportunityLost: z.boolean().default(false)
});
export type RejectProposalInput = z.infer<typeof rejectProposalSchema>;

export const regenerateSectionSchema = z.object({
  section: z.enum([
    "executiveSummary",
    "diagnosis",
    "recommendedSolution",
    "assumptions",
    "exclusions",
    "nextSteps",
    "terms"
  ])
});
export type RegenerateSectionInput = z.infer<typeof regenerateSectionSchema>;

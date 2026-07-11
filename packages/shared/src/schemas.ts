import { z } from "zod";
import {
  ActivityType,
  MessageChannel,
  MessageTone,
  OpportunityPriority,
  OpportunityStatus,
  RecommendedService,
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
  state: z.string().min(2).max(80),
  city: z.string().min(2).max(120),
  district: z.string().max(120).optional().nullable(),
  latitude: z.number().min(-90).max(90).optional().nullable(),
  longitude: z.number().min(-180).max(180).optional().nullable(),
  radiusKm: z.number().min(1).max(100).default(10),
  niche: z.string().min(2).max(160),
  keywords: z.array(z.string().min(1).max(60)).max(20).default([]),
  maxResults: z.number().int().min(1).max(200).default(100)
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
  search: z.string().max(160).optional(),
  city: z.string().max(120).optional(),
  state: z.string().max(80).optional(),
  category: z.string().max(160).optional(),
  hasWebsite: optionalBoolean,
  searchId: z.string().optional()
});
export type ListCompaniesQuery = z.infer<typeof listCompaniesQuerySchema>;

// ---------------------------------------------------------------------------
// Opportunities
// ---------------------------------------------------------------------------

export const listOpportunitiesQuerySchema = paginationSchema.extend({
  search: z.string().max(160).optional(),
  city: z.string().max(120).optional(),
  state: z.string().max(80).optional(),
  niche: z.string().max(160).optional(),
  minScore: queryInt(z.coerce.number().int().min(0).max(100).optional()),
  maxScore: queryInt(z.coerce.number().int().min(0).max(100).optional()),
  priority: z.enum(enumValues(OpportunityPriority)).optional(),
  status: z.enum(enumValues(OpportunityStatus)).optional(),
  recommendedService: z.enum(enumValues(RecommendedService)).optional(),
  hasWebsite: optionalBoolean,
  hasPhone: optionalBoolean,
  hasEmail: optionalBoolean,
  favorite: optionalBoolean,
  searchId: z.string().optional(),
  sortBy: z.enum(["score", "createdAt", "name"]).default("score"),
  sortOrder: z.enum(["asc", "desc"]).default("desc")
});
export type ListOpportunitiesQuery = z.infer<typeof listOpportunitiesQuerySchema>;

export const updateOpportunitySchema = z.object({
  status: z.enum(enumValues(OpportunityStatus)).optional(),
  favorite: z.boolean().optional(),
  recommendedService: z.enum(enumValues(RecommendedService)).optional()
});
export type UpdateOpportunityInput = z.infer<typeof updateOpportunitySchema>;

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

export const listCreditTransactionsQuerySchema = paginationSchema;
export type ListCreditTransactionsQuery = z.infer<
  typeof listCreditTransactionsQuerySchema
>;
import { z } from "zod";
import { EvidenceField, EvidenceStatus } from "../enums.js";

const enumValues = <T extends Record<string, string>>(object: T) =>
  Object.values(object) as [T[keyof T], ...T[keyof T][]];

export const dataDiscoverSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  country: z.string().trim().min(2).max(80).default("Brasil"),
  state: z.string().trim().min(2).max(80),
  city: z.string().trim().min(2).max(120),
  district: z.string().trim().max(120).optional().nullable(),
  latitude: z.number().min(-90).max(90).optional().nullable(),
  longitude: z.number().min(-180).max(180).optional().nullable(),
  radiusKm: z.number().positive().max(100).default(10),
  niche: z.string().trim().min(2).max(160),
  keywords: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  maxResults: z.number().int().positive().max(60).default(60)
});
export type DataDiscoverInput = z.infer<typeof dataDiscoverSchema>;

export const dataEnrichSchema = z.object({
  companyId: z.string().trim().min(1)
});
export type DataEnrichInput = z.infer<typeof dataEnrichSchema>;

export const evidenceParamsSchema = z.object({
  companyId: z.string().trim().min(1)
});

export const evidenceIdParamsSchema = z.object({
  evidenceId: z.string().trim().min(1)
});

export const listEvidenceQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(20),
  field: z.enum(enumValues(EvidenceField)).optional(),
  status: z.enum(enumValues(EvidenceStatus)).optional()
});
export type ListEvidenceQuery = z.infer<typeof listEvidenceQuerySchema>;

export const rejectEvidenceSchema = z.object({
  reason: z.string().trim().min(2).max(1000)
});
export type RejectEvidenceInput = z.infer<typeof rejectEvidenceSchema>;

export const marketRadarScanSchema = z.object({
  country: z.string().trim().min(2).max(80).default("Brasil"),
  state: z.string().trim().min(2).max(80),
  city: z.string().trim().min(2).max(120),
  district: z.string().trim().max(120).optional().nullable(),
  radiusKm: z.number().positive().max(100).default(10),
  categories: z.array(z.string().trim().min(2).max(160)).min(1).max(20),
  sampleSize: z.number().int().min(10).max(20).default(20),
  deepEnrichmentTopCategories: z.number().int().min(0).max(5).default(0)
});
export type MarketRadarScanInput = z.infer<typeof marketRadarScanSchema>;

export const marketRadarJobParamsSchema = z.object({
  jobId: z.string().trim().min(1).max(240)
});

export const marketRadarRunParamsSchema = z.object({
  runToken: z.string().uuid()
});

export const marketRadarResultsQuerySchema = z.object({
  city: z.string().trim().min(2).max(120),
  categories: z
    .string()
    .trim()
    .transform((value) => value.split(",").map((category) => category.trim()).filter(Boolean))
    .pipe(z.array(z.string().min(2).max(160)).min(1).max(20))
    .optional(),
  calculatedFrom: z.coerce.date().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});
export type MarketRadarResultsQuery = z.infer<typeof marketRadarResultsQuerySchema>;

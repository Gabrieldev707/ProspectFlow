import { z } from "zod";

const nullableString = z.string().trim().min(1).nullable();

export const discoveryParamsSchema = z.object({
  organizationId: z.string().trim().min(1),
  country: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  city: z.string().trim().min(2).max(120),
  district: z.string().trim().max(120).optional().nullable(),
  latitude: z.number().min(-90).max(90).optional().nullable(),
  longitude: z.number().min(-180).max(180).optional().nullable(),
  radiusKm: z.number().positive().max(100),
  niche: z.string().trim().min(2).max(160),
  keywords: z.array(z.string().trim().min(1).max(60)).max(20),
  maxResults: z.number().int().positive().max(100)
});

export const companyCandidateSchema = z.object({
  provider: z.string().trim().min(1),
  externalId: z.string().trim().min(1),
  name: z.string().trim().min(1).max(240),
  category: nullableString,
  subCategory: nullableString,
  addressLine: nullableString,
  district: nullableString,
  city: nullableString,
  state: nullableString,
  country: nullableString,
  postalCode: nullableString,
  latitude: z.number().min(-90).max(90).nullable(),
  longitude: z.number().min(-180).max(180).nullable(),
  rawContactSignals: z.object({
    phone: z.string().trim().min(1).optional().nullable(),
    websiteUrl: z.string().url().optional().nullable(),
    email: z.string().email().optional().nullable()
  }),
  metadata: z.record(z.unknown()).optional()
});

export type DiscoveryParamsInput = z.infer<typeof discoveryParamsSchema>;
export type CompanyCandidateInput = z.infer<typeof companyCandidateSchema>;

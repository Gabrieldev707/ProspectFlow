import { z } from "zod";

// ProspectFlow currently uses cuid identifiers for CRM entities and UUIDs for Hermes records.
const entityIdSchema = z.string().trim().min(1);
const optionalText = z.string().trim().min(1).optional();

export const hermesOpportunityContextSchema = z.object({
  opportunityId: entityIdSchema,
  companyId: entityIdSchema,
  organizationId: entityIdSchema,
  company: z.object({
    name: z.string().trim().min(1),
    category: optionalText,
    city: optionalText,
    state: optionalText,
    rating: z.number().min(0).max(5).optional(),
    reviewsCount: z.number().int().nonnegative().optional(),
    phone: optionalText,
    whatsapp: optionalText,
    email: z.string().email().optional(),
    websiteUrl: z.string().url().optional(),
    instagramUrl: z.string().url().optional()
  }),
  opportunity: z.object({
    score: z.number().min(0).max(100),
    confidence: z.enum(["LOW", "MEDIUM", "HIGH"]),
    status: z.string().trim().min(1),
    positiveReasons: z.array(z.string()).default([]),
    negativeReasons: z.array(z.string()).default([]),
    missingData: z.array(z.string()).default([])
  }),
  recommendation: z.object({
    primaryService: z.string().trim().min(1),
    alternatives: z.array(z.string()).default([]),
    reasons: z.array(z.string()).default([])
  }),
  crm: z.object({
    lastActivityAt: z.string().datetime().optional(),
    previousMessages: z.array(z.string()).default([]),
    notes: z.array(z.string()).default([])
  })
});
export type HermesOpportunityContextDTO = z.infer<typeof hermesOpportunityContextSchema>;

export const hermesContactDecisionSchema = z.object({
  opportunityId: entityIdSchema,
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]),
  recommendedAction: z.enum(["CONTACT", "FOLLOW_UP", "RESEARCH", "WAIT", "ARCHIVE"]),
  recommendedChannel: z.enum(["WHATSAPP", "EMAIL", "INSTAGRAM", "PHONE"]),
  /**
   * Quão sólido é o canal escolhido.
   *
   * INFERRED só acontece no WhatsApp: o número é um celular, mas NENHUMA fonte
   * confirmou que ele tem WhatsApp — é o caso de todo lead da Receita, que
   * entrega telefone e nunca whatsapp. O canal é usável, mas é de confiança
   * menor, e o resto do sistema tem de tratá-lo assim: sem bônus de score e
   * sempre com aprovação humana.
   */
  channelConfidence: z.enum(["CONFIRMED", "INFERRED"]).default("CONFIRMED"),
  recommendedService: z.string().trim().min(1),
  alternativeServices: z.array(z.string()).default([]),
  suggestedPriceRange: z.object({
    min: z.number().nonnegative(),
    max: z.number().nonnegative(),
    currency: z.literal("BRL").default("BRL"),
    confidence: z.enum(["LOW", "MEDIUM", "HIGH"]),
    assumptions: z.array(z.string())
  }).refine((range) => range.max >= range.min, { message: "max must be greater than or equal to min" }).optional(),
  approach: z.object({
    tone: z.enum(["DIRECT", "PROFESSIONAL", "CONSULTATIVE", "FRIENDLY"]),
    mainArgument: z.string().trim().min(1),
    secondaryArguments: z.array(z.string()).default([]),
    cta: z.string().trim().min(1)
  }),
  messageDraft: z.string().trim().min(1).max(700),
  followUpDraft: z.string().trim().min(1).max(500).optional(),
  risks: z.array(z.string()).default([]),
  requiresApproval: z.literal(true).default(true)
});
export type HermesContactDecisionDTO = z.infer<typeof hermesContactDecisionSchema>;

export const hermesApproveActionSchema = z.object({
  editedMessage: z.string().trim().min(1).max(700).optional()
});
export type HermesApproveActionInput = z.infer<typeof hermesApproveActionSchema>;

export const hermesRejectActionSchema = z.object({
  rejectionReason: z.string().trim().min(2).max(500)
});
export type HermesRejectActionInput = z.infer<typeof hermesRejectActionSchema>;

export const hermesDraftSettingsSchema = z.object({
  provider: z.enum(["system", "ollama", "external"])
});
export type HermesDraftSettingsInput = z.infer<typeof hermesDraftSettingsSchema>;

export interface HermesDraftRuntimeDTO {
  provider: "system" | "ollama" | "external";
  model: string | null;
  configured: boolean;
  fallbackProvider: "system";
  externalEnabled: boolean;
  externalDailyLimit: number;
}

export interface HermesDraftHealthDTO {
  provider: "SYSTEM" | "OLLAMA" | "EXTERNAL";
  healthy: boolean;
  model: string | null;
  latencyMs: number;
  circuitOpen: boolean;
  message: string;
  fallbackOperational: true;
}

export interface HermesApprovalDTO {
  id: string;
  decisionId: string;
  opportunityId: string;
  companyId: string;
  actionType: "SEND_MESSAGE" | "SEND_FOLLOW_UP" | "CHANGE_STATUS" | "CREATE_PROPOSAL" | "APPLY_DISCOUNT";
  summary: string;
  riskLevel: "LOW" | "MEDIUM" | "HIGH";
  status: "PENDING" | "APPROVED" | "REJECTED" | "EXPIRED";
  createdAt: string;
  expiresAt: string | null;
  company: {
    name: string;
    phone: string | null;
    whatsapp: string | null;
    email: string | null;
    instagramUrl: string | null;
  };
  decision: HermesContactDecisionDTO & {
    id: string;
    provider: string;
    model: string | null;
    draftFallbackUsed: boolean;
    draftLatencyMs: number | null;
    draftPromptVersion: string;
    draftErrorCode: string | null;
  };
}

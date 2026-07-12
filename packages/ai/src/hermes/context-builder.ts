import {
  hermesOpportunityContextSchema,
  type HermesOpportunityContextDTO
} from "@prospectflow/shared";

export interface HermesContextBuilderInput {
  organizationId: string;
  opportunity: {
    id: string;
    companyId: string;
    score: number;
    confidence: "LOW" | "MEDIUM" | "HIGH";
    status: string;
    positiveReasons?: string[];
    negativeReasons?: string[];
    missingData?: string[];
    recommendedService: string;
    alternativeServices?: string[];
    recommendationReasons?: string[];
  };
  company: {
    id: string;
    name: string;
    category?: string | null;
    city?: string | null;
    state?: string | null;
    rating?: number | null;
    reviewsCount?: number | null;
    phone?: string | null;
    whatsapp?: string | null;
    email?: string | null;
    websiteUrl?: string | null;
    instagramUrl?: string | null;
  };
  websiteIssues?: string[];
  crm?: {
    lastActivityAt?: Date | string | null;
    previousMessages?: string[];
    notes?: string[];
  };
}

function optional<T>(value: T | null | undefined): T | undefined {
  return value ?? undefined;
}

export class HermesContextBuilder {
  build(input: HermesContextBuilderInput): HermesOpportunityContextDTO {
    const negativeReasons = [
      ...(input.opportunity.negativeReasons ?? []),
      ...(input.websiteIssues ?? []).map((issue) => `Website: ${issue}`)
    ];
    const lastActivityAt = input.crm?.lastActivityAt
      ? new Date(input.crm.lastActivityAt).toISOString()
      : undefined;

    return hermesOpportunityContextSchema.parse({
      organizationId: input.organizationId,
      opportunityId: input.opportunity.id,
      companyId: input.company.id,
      company: {
        name: input.company.name,
        category: optional(input.company.category),
        city: optional(input.company.city),
        state: optional(input.company.state),
        rating: optional(input.company.rating),
        reviewsCount: optional(input.company.reviewsCount),
        phone: optional(input.company.phone),
        whatsapp: optional(input.company.whatsapp),
        email: optional(input.company.email),
        websiteUrl: optional(input.company.websiteUrl),
        instagramUrl: optional(input.company.instagramUrl)
      },
      opportunity: {
        score: input.opportunity.score,
        confidence: input.opportunity.confidence,
        status: input.opportunity.status,
        positiveReasons: input.opportunity.positiveReasons ?? [],
        negativeReasons,
        missingData: input.opportunity.missingData ?? []
      },
      recommendation: {
        primaryService: input.opportunity.recommendedService,
        alternatives: input.opportunity.alternativeServices ?? [],
        reasons: input.opportunity.recommendationReasons ?? []
      },
      crm: {
        lastActivityAt,
        previousMessages: input.crm?.previousMessages ?? [],
        notes: input.crm?.notes ?? []
      }
    });
  }
}

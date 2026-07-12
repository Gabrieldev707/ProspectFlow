import {
  EvidenceEngineService,
  getPrisma
} from "@prospectflow/database";
import {
  CREDIT_COSTS,
  type DataDiscoverInput,
  type ListEvidenceQuery,
  type RejectEvidenceInput
} from "@prospectflow/shared";
import {
  InsufficientCreditsError,
  NotFoundError
} from "../../lib/errors.js";
import { paginate, skipTake } from "../../lib/pagination.js";
import { companyService } from "../company/company.service.js";
import { searchService } from "../search/search.service.js";

function serializeEvidence(evidence: {
  id: string;
  companyId: string;
  searchId: string | null;
  field: string;
  value: string;
  normalizedValue: string;
  source: string;
  sourceUrl: string | null;
  extractionMethod: string;
  confidence: string;
  matchScore: number | null;
  status: string;
  occurrences: number;
  firstSeenAt: Date;
  lastSeenAt: Date;
  acceptedAt: Date | null;
  rejectedAt: Date | null;
  rejectionReason: string | null;
}) {
  return {
    ...evidence,
    firstSeenAt: evidence.firstSeenAt.toISOString(),
    lastSeenAt: evidence.lastSeenAt.toISOString(),
    acceptedAt: evidence.acceptedAt?.toISOString() ?? null,
    rejectedAt: evidence.rejectedAt?.toISOString() ?? null
  };
}

export class DataService {
  private get prisma() {
    return getPrisma();
  }

  async discover(
    organizationId: string,
    userId: string,
    input: DataDiscoverInput
  ) {
    const created = await searchService.create(organizationId, userId, {
      ...input,
      name: input.name ?? `${input.niche} em ${input.city}`
    });
    return searchService.run(organizationId, created.id);
  }

  async enrich(organizationId: string, companyId: string) {
    const organization = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { credits: true }
    });
    if (!organization) throw new NotFoundError("Organização");
    if (organization.credits < CREDIT_COSTS.COMPANY_ENRICHMENT) {
      throw new InsufficientCreditsError(
        CREDIT_COSTS.COMPANY_ENRICHMENT,
        organization.credits
      );
    }
    return companyService.requestEnrichment(organizationId, companyId);
  }

  async listEvidence(
    organizationId: string,
    companyId: string,
    query: ListEvidenceQuery
  ) {
    const company = await this.prisma.company.findFirst({
      where: { id: companyId, organizationId },
      select: { id: true }
    });
    if (!company) throw new NotFoundError("Empresa");

    const where = {
      organizationId,
      companyId,
      ...(query.field ? { field: query.field } : {}),
      ...(query.status ? { status: query.status } : {})
    };
    const [rows, total] = await Promise.all([
      this.prisma.companyEvidence.findMany({
        where,
        orderBy: [{ field: "asc" }, { lastSeenAt: "desc" }],
        ...skipTake(query.page, query.perPage)
      }),
      this.prisma.companyEvidence.count({ where })
    ]);

    return paginate(
      rows.map(serializeEvidence),
      total,
      query.page,
      query.perPage
    );
  }

  async rejectEvidence(
    organizationId: string,
    userId: string,
    evidenceId: string,
    input: RejectEvidenceInput
  ) {
    const evidence = await this.prisma.companyEvidence.findFirst({
      where: { id: evidenceId, organizationId },
      select: { id: true }
    });
    if (!evidence) throw new NotFoundError("Evidência");

    const result = await new EvidenceEngineService(this.prisma).rejectEvidence({
      organizationId,
      evidenceId,
      rejectedBy: userId,
      reason: input.reason
    });
    return { rejected: true, promotedFallbackId: result?.id ?? null };
  }
}

export const dataService = new DataService();

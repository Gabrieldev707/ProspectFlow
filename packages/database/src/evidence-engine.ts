import {
  ConfidenceLevel,
  EvidenceField,
  EvidenceSource,
  EvidenceStatus,
  ExtractionMethod,
  type CompanyEvidenceCandidate,
  type EvidenceField as EvidenceFieldType,
  type EvidenceStatus as EvidenceStatusType
} from "@prospectflow/shared";
import { type Prisma, type PrismaClient } from "@prisma/client";
import {
  hashEvidenceSource,
  normalizeEvidenceValue,
  normalizeText
} from "./evidence-normalization.js";

export interface RegisterEvidenceInput {
  organizationId: string;
  companyId: string;
  searchId?: string | null;
  runId?: string | null;
  providerRecordId?: string | null;
  metadata?: Prisma.InputJsonValue;
  candidate: CompanyEvidenceCandidate;
  autoPromote?: boolean;
  initialStatus?: EvidenceStatusType;
}

export interface PromoteEvidenceInput {
  organizationId: string;
  companyId: string;
  field: EvidenceFieldType;
  acceptedBy?: string | null;
}

export interface RejectEvidenceInput {
  organizationId: string;
  evidenceId: string;
  rejectedBy?: string | null;
  reason: string;
}

export class EvidenceOwnershipError extends Error {
  constructor(message = "Empresa ou evidência não pertence à organização") {
    super(message);
    this.name = "EvidenceOwnershipError";
  }
}

const SOURCE_PRIORITY: Record<string, number> = {
  [EvidenceSource.MANUAL]: 1_000,
  [EvidenceSource.COMPANY_WEBSITE]: 800,
  [EvidenceSource.GOOGLE_PLACES]: 600,
  [EvidenceSource.GEOAPIFY]: 580,
  [EvidenceSource.CNPJ_REGISTRY]: 500,
  [EvidenceSource.SERPER]: 300
};

const METHOD_PRIORITY: Record<string, number> = {
  [ExtractionMethod.MANUAL_INPUT]: 200,
  [ExtractionMethod.HTML_LINK]: 180,
  [ExtractionMethod.JSON_LD]: 160,
  [ExtractionMethod.API]: 120,
  [ExtractionMethod.VISIBLE_TEXT]: 80,
  [ExtractionMethod.SEARCH_RESULT]: 40
};

const CONFIDENCE_PRIORITY: Record<string, number> = {
  [ConfidenceLevel.HIGH]: 30,
  [ConfidenceLevel.MEDIUM]: 20,
  [ConfidenceLevel.LOW]: 10
};

function evidencePriority(evidence: {
  source: string;
  extractionMethod: string;
  confidence: string;
  matchScore: number | null;
  lastSeenAt: Date;
}): number {
  return (
    (SOURCE_PRIORITY[evidence.source] ?? 0) +
    (METHOD_PRIORITY[evidence.extractionMethod] ?? 0) +
    (CONFIDENCE_PRIORITY[evidence.confidence] ?? 0) +
    Math.round((evidence.matchScore ?? 0) / 10)
  );
}

function canAutoPromote(evidence: {
  field: string;
  source: string;
  extractionMethod: string;
  confidence: string;
  matchScore: number | null;
}): boolean {
  if (
    evidence.source === EvidenceSource.MANUAL ||
    evidence.extractionMethod === ExtractionMethod.MANUAL_INPUT
  ) {
    return true;
  }
  const trustedProviderContact =
    evidence.confidence === ConfidenceLevel.MEDIUM &&
    (evidence.source === EvidenceSource.GEOAPIFY ||
      evidence.source === EvidenceSource.GOOGLE_PLACES) &&
    evidence.extractionMethod === ExtractionMethod.API &&
    (evidence.field === EvidenceField.PHONE ||
      evidence.field === EvidenceField.WHATSAPP ||
      evidence.field === EvidenceField.EMAIL ||
      evidence.field === EvidenceField.INSTAGRAM);

  // Perfil de rede social achado em busca é CANAL DE CONTATO, não uma
  // afirmação sobre o site da empresa. O risco de errar é baixo (o operador vê
  // o perfil antes de abordar) e o ganho é alto: sem isso, uma empresa sem
  // telefone e sem site continua um lead morto. Exige âncora de nome — o
  // candidato só chega aqui como ACCEPTED (handle ou nome do perfil batendo).
  const searchSocialProfile =
    evidence.source === EvidenceSource.SERPER &&
    evidence.field === EvidenceField.INSTAGRAM &&
    evidence.confidence === ConfidenceLevel.MEDIUM &&
    (evidence.matchScore ?? 0) >= 60;
  if (searchSocialProfile) return true;

  if (evidence.confidence !== ConfidenceLevel.HIGH && !trustedProviderContact) return false;

  // Website vindo de busca continua exigindo prova de posse: ele alimenta o
  // Web Analyzer e o pitch do Hermes. Errar aqui vira proposta sobre o site
  // errado — pior que não ter site nenhum.
  if (evidence.source === EvidenceSource.SERPER) {
    return evidence.field === EvidenceField.WEBSITE && (evidence.matchScore ?? 0) >= 70;
  }

  switch (evidence.field) {
    case EvidenceField.WHATSAPP:
      return (
        evidence.source === EvidenceSource.COMPANY_WEBSITE &&
        (evidence.extractionMethod === ExtractionMethod.HTML_LINK ||
          evidence.extractionMethod === ExtractionMethod.JSON_LD)
      );
    case EvidenceField.EMAIL:
    case EvidenceField.PHONE:
    case EvidenceField.INSTAGRAM:
      return (
        evidence.source === EvidenceSource.COMPANY_WEBSITE ||
        evidence.extractionMethod === ExtractionMethod.API
      );
    case EvidenceField.CNPJ:
      return (
        evidence.source === EvidenceSource.CNPJ_REGISTRY ||
        evidence.source === EvidenceSource.COMPANY_WEBSITE
      );
    case EvidenceField.WEBSITE:
    case EvidenceField.ADDRESS:
    case EvidenceField.BUSINESS_NAME:
      return true;
    default:
      return false;
  }
}

function companyUpdateForEvidence(
  field: EvidenceFieldType,
  value: string | null
): Prisma.CompanyUpdateInput {
  switch (field) {
    case EvidenceField.WEBSITE:
      return { websiteUrl: value };
    case EvidenceField.PHONE:
      return { phone: value };
    case EvidenceField.WHATSAPP:
      return { whatsapp: value };
    case EvidenceField.EMAIL:
      return { email: value };
    case EvidenceField.INSTAGRAM:
      return { instagramUrl: value };
    case EvidenceField.CNPJ:
      return { cnpj: value };
    case EvidenceField.ADDRESS:
      return { addressLine: value };
    case EvidenceField.BUSINESS_NAME:
      return value ? { name: value, normalizedName: normalizeText(value) } : {};
  }
}

export class EvidenceEngineService {
  constructor(private readonly prisma: PrismaClient) {}

  async registerEvidence(input: RegisterEvidenceInput) {
    const sourceUrl = input.candidate.sourceUrl?.trim() || null;
    const normalizedValue = normalizeEvidenceValue(
      input.candidate.field,
      input.candidate.value
    );
    const sourceUrlHash = hashEvidenceSource(sourceUrl);

    const evidence = await this.prisma.$transaction(async (tx) => {
      await this.assertOwnership(tx, input.organizationId, input.companyId, input.searchId);

      return tx.companyEvidence.upsert({
        where: {
          companyId_field_normalizedValue_source_sourceUrlHash_extractionMethod: {
            companyId: input.companyId,
            field: input.candidate.field,
            normalizedValue,
            source: input.candidate.source,
            sourceUrlHash,
            extractionMethod: input.candidate.extractionMethod
          }
        },
        create: {
          organizationId: input.organizationId,
          companyId: input.companyId,
          searchId: input.searchId,
          runId: input.runId,
          field: input.candidate.field,
          value: input.candidate.value.trim(),
          normalizedValue,
          source: input.candidate.source,
          sourceUrl,
          sourceUrlHash,
          providerRecordId: input.providerRecordId,
          extractionMethod: input.candidate.extractionMethod,
          confidence: input.candidate.confidence,
          matchScore: input.candidate.matchScore,
          status: input.initialStatus,
          metadata: input.metadata
        },
        update: {
          lastSeenAt: new Date(),
          occurrences: { increment: 1 },
          runId: input.runId ?? undefined,
          providerRecordId: input.providerRecordId ?? undefined,
          metadata: input.metadata
        }
      });
    });

    if (
      input.autoPromote !== false &&
      (input.initialStatus === undefined ||
        input.initialStatus === EvidenceStatus.CANDIDATE)
    ) {
      await this.promoteForCompany({
        organizationId: input.organizationId,
        companyId: input.companyId,
        field: input.candidate.field
      });
      return this.prisma.companyEvidence.findUniqueOrThrow({
        where: { id: evidence.id }
      });
    }

    return evidence;
  }

  promoteForCompany(input: PromoteEvidenceInput) {
    return this.prisma.$transaction((tx) =>
      this.promoteInTransaction(tx, input, false)
    );
  }

  rollbackField(input: PromoteEvidenceInput) {
    return this.prisma.$transaction((tx) =>
      this.promoteInTransaction(tx, input, true)
    );
  }

  rejectEvidence(input: RejectEvidenceInput) {
    return this.prisma.$transaction(async (tx) => {
      const evidence = await tx.companyEvidence.findFirst({
        where: { id: input.evidenceId, organizationId: input.organizationId }
      });
      if (!evidence) throw new EvidenceOwnershipError();

      await tx.companyEvidence.update({
        where: { id: evidence.id },
        data: {
          status: EvidenceStatus.REJECTED,
          rejectedAt: new Date(),
          rejectedBy: input.rejectedBy,
          rejectionReason: input.reason
        }
      });

      return this.promoteInTransaction(
        tx,
        {
          organizationId: input.organizationId,
          companyId: evidence.companyId,
          field: evidence.field,
          acceptedBy: input.rejectedBy
        },
        true
      );
    });
  }

  private async promoteInTransaction(
    tx: Prisma.TransactionClient,
    input: PromoteEvidenceInput,
    allowCandidateFallback: boolean
  ) {
    const company = await tx.company.findFirst({
      where: { id: input.companyId, organizationId: input.organizationId },
      select: { id: true }
    });
    if (!company) throw new EvidenceOwnershipError();

    const candidates = await tx.companyEvidence.findMany({
      where: {
        organizationId: input.organizationId,
        companyId: input.companyId,
        field: input.field,
        status: {
          in: [
            EvidenceStatus.CANDIDATE,
            EvidenceStatus.ACCEPTED,
            EvidenceStatus.SUPERSEDED
          ]
        }
      }
    });

    const eligible = candidates
      .filter((candidate) => allowCandidateFallback || canAutoPromote(candidate))
      .sort((left, right) => {
        const priority = evidencePriority(right) - evidencePriority(left);
        return priority || right.lastSeenAt.getTime() - left.lastSeenAt.getTime();
      });
    const best = eligible[0] ?? null;

    if (!best) {
      if (allowCandidateFallback) {
        await tx.company.update({
          where: { id: input.companyId },
          data: companyUpdateForEvidence(input.field, null)
        });
      }
      return null;
    }

    await tx.companyEvidence.updateMany({
      where: {
        organizationId: input.organizationId,
        companyId: input.companyId,
        field: input.field,
        status: EvidenceStatus.ACCEPTED,
        id: { not: best.id }
      },
      data: { status: EvidenceStatus.SUPERSEDED }
    });
    await tx.companyEvidence.update({
      where: { id: best.id },
      data: {
        status: EvidenceStatus.ACCEPTED,
        acceptedAt: best.acceptedAt ?? new Date(),
        acceptedBy: input.acceptedBy ?? best.acceptedBy
      }
    });
    await tx.company.update({
      where: { id: input.companyId },
      data: companyUpdateForEvidence(input.field, best.value)
    });

    return best;
  }

  private async assertOwnership(
    tx: Prisma.TransactionClient,
    organizationId: string,
    companyId: string,
    searchId?: string | null
  ): Promise<void> {
    const company = await tx.company.findFirst({
      where: { id: companyId, organizationId },
      select: { id: true }
    });
    if (!company) throw new EvidenceOwnershipError();

    if (searchId) {
      const search = await tx.search.findFirst({
        where: { id: searchId, organizationId },
        select: { id: true }
      });
      if (!search) throw new EvidenceOwnershipError("Pesquisa não pertence à organização");
    }
  }
}

import { type Prisma, type PrismaClient } from "@prisma/client";

type ExternalMappingDb = Pick<
  PrismaClient,
  "company" | "companyExternalMapping"
>;

export interface ExternalMappingIdentity {
  organizationId: string;
  provider: string;
  externalId: string;
}

export interface UpsertExternalMappingInput extends ExternalMappingIdentity {
  companyId: string;
  sourceUrl?: string | null;
  metadata?: Record<string, unknown>;
}

export class CompanyExternalMappingOwnershipError extends Error {
  constructor() {
    super("Empresa não encontrada na organização informada");
    this.name = "CompanyExternalMappingOwnershipError";
  }
}

export class CompanyExternalMappingRepository {
  constructor(private readonly db: ExternalMappingDb) {}

  findByIdentity(identity: ExternalMappingIdentity) {
    return this.db.companyExternalMapping.findUnique({
      where: {
        organizationId_provider_externalId: identity
      },
      include: { company: true }
    });
  }

  async upsert(input: UpsertExternalMappingInput) {
    const company = await this.db.company.findFirst({
      where: { id: input.companyId, organizationId: input.organizationId },
      select: { id: true }
    });
    if (!company) {
      throw new CompanyExternalMappingOwnershipError();
    }

    return this.db.companyExternalMapping.upsert({
      where: {
        organizationId_provider_externalId: {
          organizationId: input.organizationId,
          provider: input.provider,
          externalId: input.externalId
        }
      },
      create: {
        organizationId: input.organizationId,
        companyId: input.companyId,
        provider: input.provider,
        externalId: input.externalId,
        sourceUrl: input.sourceUrl,
        metadata: (input.metadata ?? undefined) as Prisma.InputJsonValue | undefined
      },
      update: {
        sourceUrl: input.sourceUrl,
        metadata: (input.metadata ?? undefined) as Prisma.InputJsonValue | undefined
      }
    });
  }
}

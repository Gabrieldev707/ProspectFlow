import { getPrisma, HermesDraftProvider } from "@prospectflow/database";

export class ExternalAIQuotaService {
  private get prisma() { return getPrisma(); }

  async consume(organizationId: string, dailyLimit: number): Promise<boolean> {
    if (dailyLimit <= 0) return false;
    const usageDate = new Date().toISOString().slice(0, 10);
    return this.prisma.$transaction(async (tx) => {
      const usage = await tx.hermesAIUsage.upsert({
        where: {
          organizationId_provider_usageDate: {
            organizationId,
            provider: HermesDraftProvider.EXTERNAL,
            usageDate
          }
        },
        create: {
          organizationId,
          provider: HermesDraftProvider.EXTERNAL,
          usageDate,
          requests: 0
        },
        update: {}
      });
      const consumed = await tx.hermesAIUsage.updateMany({
        where: { id: usage.id, requests: { lt: dailyLimit } },
        data: { requests: { increment: 1 } }
      });
      return consumed.count === 1;
    });
  }

  async usage(organizationId: string) {
    const usageDate = new Date().toISOString().slice(0, 10);
    return this.prisma.hermesAIUsage.findUnique({
      where: {
        organizationId_provider_usageDate: {
          organizationId,
          provider: HermesDraftProvider.EXTERNAL,
          usageDate
        }
      }
    });
  }
}

export const externalAIQuotaService = new ExternalAIQuotaService();

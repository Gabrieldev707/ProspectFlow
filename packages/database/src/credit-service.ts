import { type PrismaClient } from "@prisma/client";

export class InsufficientCreditsDbError extends Error {
  constructor(
    readonly required: number,
    readonly available: number
  ) {
    super(`Insufficient credits: required ${required}, available ${available}`);
    this.name = "InsufficientCreditsDbError";
  }
}

/**
 * CreditService — shared by api and worker. All mutations run inside a
 * transaction with a conditional decrement to prevent double spending.
 */
export class CreditService {
  constructor(private readonly prisma: PrismaClient) {}

  async getBalance(organizationId: string): Promise<number> {
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { credits: true }
    });
    return org?.credits ?? 0;
  }

  async consume(params: {
    organizationId: string;
    amount: number;
    description: string;
    referenceType?: string;
    referenceId?: string;
  }): Promise<void> {
    const { organizationId, amount, description, referenceType, referenceId } = params;
    if (amount <= 0) return;

    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.organization.updateMany({
        where: { id: organizationId, credits: { gte: amount } },
        data: { credits: { decrement: amount } }
      });

      if (updated.count === 0) {
        const org = await tx.organization.findUnique({
          where: { id: organizationId },
          select: { credits: true }
        });
        throw new InsufficientCreditsDbError(amount, org?.credits ?? 0);
      }

      await tx.creditTransaction.create({
        data: {
          organizationId,
          type: "DEBIT",
          amount,
          description,
          referenceType,
          referenceId
        }
      });
    });
  }

  async add(params: {
    organizationId: string;
    amount: number;
    description: string;
    type?: "CREDIT" | "REFUND";
    referenceType?: string;
    referenceId?: string;
  }): Promise<void> {
    const {
      organizationId,
      amount,
      description,
      type = "CREDIT",
      referenceType,
      referenceId
    } = params;
    if (amount <= 0) return;

    await this.prisma.$transaction([
      this.prisma.organization.update({
        where: { id: organizationId },
        data: { credits: { increment: amount } }
      }),
      this.prisma.creditTransaction.create({
        data: {
          organizationId,
          type,
          amount,
          description,
          referenceType,
          referenceId
        }
      })
    ]);
  }
}

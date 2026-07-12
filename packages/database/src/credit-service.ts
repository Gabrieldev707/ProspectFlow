import { Prisma, type PrismaClient } from "@prisma/client";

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

  /**
   * Debits credits atomically. When `idempotencyKey` is provided, repeated
   * calls with the same key (job retries, re-enqueues within a run) charge
   * only once — the duplicate call is a silent no-op (spec: "retry não
   * cobra novamente").
   */
  async consume(params: {
    organizationId: string;
    amount: number;
    description: string;
    referenceType?: string;
    referenceId?: string;
    idempotencyKey?: string;
  }): Promise<void> {
    const {
      organizationId,
      amount,
      description,
      referenceType,
      referenceId,
      idempotencyKey
    } = params;
    if (amount <= 0) return;

    try {
      await this.prisma.$transaction(async (tx) => {
        if (idempotencyKey) {
          const existing = await tx.creditTransaction.findUnique({
            where: { idempotencyKey },
            select: { id: true }
          });
          if (existing) return;
        }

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
            referenceId,
            idempotencyKey
          }
        });
      });
    } catch (error) {
      // Concurrent duplicate with the same key: the unique constraint fires
      // for the loser — treat as already charged.
      if (
        idempotencyKey &&
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        return;
      }
      throw error;
    }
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

import { type Prisma } from "@prospectflow/database";

/**
 * Sequential proposal numbers: PF-<year>-<000001>, per organization and
 * year, generated inside the caller's transaction via an atomic upsert —
 * never count()+1 (spec section 17).
 */
export async function nextProposalNumber(
  tx: Prisma.TransactionClient,
  organizationId: string,
  now: Date = new Date()
): Promise<string> {
  const year = now.getFullYear();

  const sequence = await tx.proposalSequence.upsert({
    where: { organizationId_year: { organizationId, year } },
    create: { organizationId, year, currentValue: 1 },
    update: { currentValue: { increment: 1 } }
  });

  return formatProposalNumber(year, sequence.currentValue);
}

export function formatProposalNumber(year: number, value: number): string {
  return `PF-${year}-${String(value).padStart(6, "0")}`;
}

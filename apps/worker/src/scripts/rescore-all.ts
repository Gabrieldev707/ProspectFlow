/**
 * Reprocessa o score de toda a base com a régua atual.
 *
 *   pnpm --filter @prospectflow/worker score:reprocessar -- --dry-run
 *
 * POR QUE PRECISA EXISTIR
 *
 * O score é calculado uma vez, na descoberta, e fica gravado. Quando a régua
 * muda — como na correção das capacidades da Receita, que destravou o bônus de
 * validação — as oportunidades antigas continuam com a nota velha. A base fica
 * com duas medidas convivendo, e o ranking mistura as duas.
 *
 * NÃO GASTA API PAGA. Enfileira o mesmo processador de scoring que a descoberta
 * usa, que só lê o que já está no banco. Nenhuma consulta ao Serper acontece
 * aqui — website e enriquecimento são etapas anteriores e não são refeitas.
 *
 * Reusa o processador em vez de recalcular por fora de propósito: duas
 * implementações da mesma conta divergem, e a divergência aparece como número
 * diferente entre telas.
 */

import { disconnectPrisma, getPrisma } from "@prospectflow/database";
import { enqueueScoring } from "../queues.js";

const LOTE = 200;

async function main(): Promise<void> {
  const dryRun = process.argv.includes("--dry-run");
  const prisma = getPrisma();

  const alvos = await prisma.opportunity.findMany({
    select: { companyId: true, organizationId: true, score: true },
    orderBy: { createdAt: "asc" }
  });

  console.log(
    `${alvos.length} oportunidade(s) para reprocessar${dryRun ? " (DRY RUN)" : ""}`
  );

  const antes = alvos.reduce((soma, o) => soma + o.score, 0) / (alvos.length || 1);
  console.log(`Score médio atual: ${Math.round(antes)}\n`);

  if (dryRun) {
    console.log("DRY RUN — nada foi enfileirado.");
    return;
  }

  let enfileiradas = 0;
  for (let i = 0; i < alvos.length; i += LOTE) {
    const lote = alvos.slice(i, i + LOTE);
    await Promise.all(
      lote.map((o) =>
        enqueueScoring({
          companyId: o.companyId,
          organizationId: o.organizationId,
          // `runToken` entra no jobId: sem ele o BullMQ trataria um
          // reprocessamento como duplicata do job original e o descartaria.
          runToken: `rescore-${Date.now()}`
        })
      )
    );
    enfileiradas += lote.length;
    console.log(`  ${enfileiradas}/${alvos.length} enfileiradas`);
  }

  console.log(`
${enfileiradas} job(s) na fila. O worker processa em segundo plano.
Acompanhe com:

  SELECT priority, COUNT(*), MAX(score) FROM opportunities GROUP BY 1;
`);
}

main()
  .catch((error) => {
    console.error("Falha ao reprocessar:", error);
    process.exitCode = 1;
  })
  .finally(() => disconnectPrisma());

/**
 * Corrige empresas marcadas como "sem site confirmado" SEM nenhuma busca.
 *
 *   pnpm --filter @prospectflow/worker fix:unverified -- --dry-run
 *
 * CAUSA: o guard de orçamento do Serper nasceu apenas por empresa, então a
 * única recusa possível significava "esta empresa já foi pesquisada" — e o
 * processador, corretamente, mantinha a ausência como verificada. Ao ganhar um
 * teto DIÁRIO GLOBAL, a mesma recusa passou a significar também "o orçamento
 * acabou e ninguém pesquisou", e o processador seguiu marcando como verificada.
 *
 * O efeito é o pior possível para a operação: abordar dizendo "vi que vocês não
 * têm site" para uma empresa que nunca foi verificada. Se ela tiver site, o
 * lead morre na primeira frase.
 *
 * A correção devolve essas empresas para UNKNOWN. Elas voltam para a fila e são
 * verificadas de verdade quando houver orçamento.
 */

import { disconnectPrisma, getPrisma } from "@prospectflow/database";

async function main(): Promise<void> {
  const dryRun = process.argv.includes("--dry-run");
  const prisma = getPrisma();

  // Ausência confirmada exige evidência do Serper. Sem ela, ninguém buscou.
  const suspeitas = await prisma.$queryRaw<Array<{ id: string; name: string; city: string | null }>>`
    SELECT c.id, c.name, c.city
    FROM companies c
    WHERE c."websiteStatus" = 'NOT_FOUND_AFTER_SEARCH'
      AND NOT EXISTS (
        SELECT 1 FROM company_evidences e
        WHERE e."companyId" = c.id AND e.source::text = 'SERPER'
      )
    ORDER BY c.city, c.name
  `;

  console.log(
    `${suspeitas.length} empresa(s) marcadas sem site SEM evidencia de busca${dryRun ? " (DRY RUN)" : ""}\n`
  );

  for (const empresa of suspeitas) {
    console.log(`  -> ${empresa.name.slice(0, 40).padEnd(40)} ${empresa.city ?? "-"}`);
  }

  if (!dryRun && suspeitas.length > 0) {
    const { count } = await prisma.company.updateMany({
      where: { id: { in: suspeitas.map((e) => e.id) } },
      data: { websiteStatus: "UNKNOWN", enrichmentStatus: "PARTIAL" }
    });
    console.log(`\n${count} empresa(s) devolvidas para UNKNOWN — voltam a ser verificadas.`);
  } else if (dryRun) {
    console.log("\nDRY RUN — nada foi gravado.");
  }
}

main()
  .catch((error) => {
    console.error("Falha na correcao:", error);
    process.exitCode = 1;
  })
  .finally(() => disconnectPrisma());

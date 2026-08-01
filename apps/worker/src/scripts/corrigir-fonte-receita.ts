/**
 * Conserta o rótulo das pesquisas da Receita gravadas como MOCK.
 *
 *   pnpm --filter @prospectflow/worker fix:fonte -- --dry-run
 *   pnpm --filter @prospectflow/worker fix:fonte
 *
 * O bug está corrigido em `data-source.ts`, mas as pesquisas que já rodaram
 * continuam marcadas como dado de demonstração — e é o registro gravado que a
 * limpeza de dados demo lê. Enquanto este backfill não rodar, o estrago segue
 * armado: 3.229 empresas, entre elas os 203 leads de prioridade máxima.
 *
 * Só mexe em pesquisa cujo `providerName` é `receita`. Pesquisa de mock DE
 * VERDADE continua marcada como demo — apagá-la é o comportamento correto, e
 * confundir as duas na direção contrária seria o mesmo erro invertido.
 */

import { disconnectPrisma, getPrisma } from "@prospectflow/database";

async function main(): Promise<void> {
  const dryRun = process.argv.includes("--dry-run");
  const prisma = getPrisma();

  const alvo = { providerName: "receita", isDemoData: true } as const;

  const pesquisas = await prisma.search.findMany({
    where: alvo,
    select: { id: true, name: true, dataSource: true, totalCompanies: true }
  });

  if (pesquisas.length === 0) {
    console.log("Nenhuma pesquisa da Receita marcada como demo. Nada a fazer.");
    return;
  }

  const empresas = await prisma.searchCompany.findMany({
    where: { searchId: { in: pesquisas.map((p) => p.id) } },
    select: { companyId: true },
    distinct: ["companyId"]
  });

  console.log(`${pesquisas.length} pesquisa(s) da Receita marcadas como demo`);
  console.log(`${empresas.length} empresa(s) ligadas a elas\n`);
  for (const pesquisa of pesquisas.slice(0, 10)) {
    console.log(`  ${pesquisa.dataSource.padEnd(14)} ${pesquisa.name.slice(0, 56)}`);
  }
  if (pesquisas.length > 10) console.log(`  ... e mais ${pesquisas.length - 10}`);

  if (dryRun) {
    console.log("\nDRY RUN — nada foi gravado.");
    return;
  }

  const resultado = await prisma.search.updateMany({
    where: alvo,
    data: { dataSource: "RECEITA_FEDERAL", isDemoData: false }
  });

  console.log(`\n${resultado.count} pesquisa(s) corrigidas para RECEITA_FEDERAL.`);
  console.log("A limpeza de dados demo não as apaga mais, e o Aprendizado passa a enxergá-las.");
}

main()
  .catch((error) => {
    console.error("Falha ao corrigir a fonte:", error);
    process.exitCode = 1;
  })
  .finally(() => disconnectPrisma());

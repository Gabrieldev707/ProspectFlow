/**
 * Corrige empresas cujo "site" é, na verdade, um diretório ou um perfil em
 * plataforma de terceiro.
 *
 *   pnpm --filter @prospectflow/worker places:fix -- --dry-run
 *
 * POR QUE PRECISOU EXISTIR: o enriquecimento pelo /places gravou o campo
 * `website` do Google como se fosse site próprio. Só que o Google preenche esse
 * campo com o que a empresa cadastrou — e muita PME cadastra o perfil do
 * JusBrasil, do odontologia.net.br ou a página de agendamento do iMedicina.
 *
 * O efeito é o pior possível para a prospecção: a empresa que MAIS precisa de
 * site (a que depende de plataforma alheia) é a que sai marcada como "já tem
 * site" e some do funil.
 *
 * Este script devolve essas empresas para `NOT_FOUND_AFTER_SEARCH` — que é a
 * verdade: a busca não achou site próprio.
 */

import { disconnectPrisma, getPrisma } from "@prospectflow/database";
import { isKnownDirectoryDomain } from "../providers/fallback/directory-heuristic.js";

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname;
  } catch {
    return null;
  }
}

async function main(): Promise<void> {
  const dryRun = process.argv.includes("--dry-run");
  const prisma = getPrisma();

  const companies = await prisma.company.findMany({
    where: { websiteStatus: "FOUND", websiteUrl: { not: null } },
    select: { id: true, name: true, websiteUrl: true }
  });

  let corrigidas = 0;
  let mantidas = 0;

  for (const company of companies) {
    const host = company.websiteUrl ? hostOf(company.websiteUrl) : null;
    if (!host || !isKnownDirectoryDomain(host)) {
      mantidas++;
      console.log(`  ok  ${company.name.slice(0, 38).padEnd(38)} ${company.websiteUrl}`);
      continue;
    }

    if (!dryRun) {
      await prisma.company.update({
        where: { id: company.id },
        data: { websiteUrl: null, websiteStatus: "NOT_FOUND_AFTER_SEARCH" }
      });
    }
    corrigidas++;
    console.log(`  ->  ${company.name.slice(0, 38).padEnd(38)} DIRETÓRIO (${host}) — volta a ser lead`);
  }

  console.log(`
================= RESUMO =================
Site próprio confirmado : ${mantidas}
Devolvidas ao funil     : ${corrigidas}
${dryRun ? "\nDRY RUN — nada foi gravado." : ""}
`);
}

main()
  .catch((error) => {
    console.error("Falha na correção:", error);
    process.exitCode = 1;
  })
  .finally(() => disconnectPrisma());

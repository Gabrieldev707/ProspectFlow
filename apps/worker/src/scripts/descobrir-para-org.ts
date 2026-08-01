/**
 * Cria e dispara pesquisas de descoberta para uma organização específica.
 *
 *   pnpm --filter @prospectflow/worker descobrir -- --email=voce@exemplo.com --dry-run
 *   pnpm --filter @prospectflow/worker descobrir -- --email=voce@exemplo.com
 *
 * POR QUE EXISTE
 *
 * A varredura nacional de 01/08/2026 foi feita pela API autenticada com o
 * login de DEMONSTRAÇÃO, e as 8.275 empresas caíram na organização errada. O
 * operador não consegue trabalhar leads que não estão na conta dele.
 *
 * Repetir pela API exigiria a senha da conta certa. Este script faz o mesmo
 * caminho por dentro: cria a pesquisa e enfileira a descoberta, exatamente
 * como `SearchService.create` + `SearchService.run`.
 *
 * CUSTO: zero em API paga. A descoberta é SQL local na base da Receita. A
 * análise de site que viria depois é barrada pelo teto do Serper.
 */

import { disconnectPrisma, getPrisma } from "@prospectflow/database";
import { loadEnv } from "@prospectflow/config";
import { QUEUES } from "@prospectflow/shared";
import { getQueue } from "../queues.js";
import { CIDADES_ALVO, NICHOS_ALVO } from "./alvos-descoberta.js";

function argumento(nome: string): string | null {
  const prefixo = `--${nome}=`;
  const achado = process.argv.find((arg) => arg.startsWith(prefixo));
  return achado ? achado.slice(prefixo.length) : null;
}

async function main(): Promise<void> {
  const email = argumento("email");
  const dryRun = process.argv.includes("--dry-run");

  if (!email) {
    console.error("Informe --email=<dono da organização>.");
    process.exitCode = 1;
    return;
  }

  const prisma = getPrisma();
  const env = loadEnv();

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, name: true, ownedOrgs: { select: { id: true, name: true } } }
  });

  const organization = user?.ownedOrgs[0];
  if (!user || !organization) {
    console.error(`Nenhuma organização encontrada para ${email}.`);
    process.exitCode = 1;
    return;
  }

  const combinacoes = NICHOS_ALVO.flatMap((niche) =>
    CIDADES_ALVO.map(({ city, state }) => ({ niche, city, state }))
  );

  console.log(`Organização: ${organization.name} (dono: ${user.name})`);
  console.log(`${combinacoes.length} pesquisas — ${NICHOS_ALVO.length} nichos × ${CIDADES_ALVO.length} cidades`);
  console.log(`Teto do Serper: ${env.SERPER_DAILY_LIMIT} (descoberta não gasta)\n`);

  if (dryRun) {
    console.log("DRY RUN — nada foi criado.");
    return;
  }

  let criadas = 0;
  let repetidas = 0;

  for (const { niche, city, state } of combinacoes) {
    const nome = `${niche} - ${city}`;

    /**
     * Rodar o script duas vezes não pode dobrar a base. A pesquisa é
     * identificada por org + nome + cidade; se já existe, pulamos em vez de
     * criar uma cópia que descobriria as mesmas empresas de novo.
     */
    const existente = await prisma.search.findFirst({
      where: { organizationId: organization.id, name: nome, city },
      select: { id: true }
    });
    if (existente) {
      repetidas++;
      continue;
    }

    const search = await prisma.search.create({
      data: {
        organizationId: organization.id,
        createdById: user.id,
        name: nome,
        country: "Brasil",
        state,
        city,
        radiusKm: 10,
        niche,
        maxResults: 60,
        status: "QUEUED",
        // A fonte real é gravada pelo processador ao terminar, via
        // `dataSourceForProvider`. Aqui fica o provedor configurado, que é o
        // mesmo que a API registraria na criação.
        providerName: env.PLACES_PROVIDER,
        isDemoData: false
      }
    });

    // Mesma fila e mesmo formato de job que a API usa em `SearchService.run`.
    await getQueue(QUEUES.COMPANY_DISCOVERY).add(
      "discover",
      { searchId: search.id, organizationId: organization.id },
      { jobId: `discovery_${search.id}_${Date.now()}` }
    );
    criadas++;

    if (criadas % 25 === 0) console.log(`  ${criadas} enfileiradas...`);
  }

  console.log(`\n${criadas} pesquisa(s) criadas e enfileiradas.`);
  if (repetidas > 0) console.log(`${repetidas} já existiam e foram puladas.`);
}

main()
  .catch((error) => {
    console.error("Falha na descoberta:", error);
    process.exitCode = 1;
  })
  .finally(() => disconnectPrisma());

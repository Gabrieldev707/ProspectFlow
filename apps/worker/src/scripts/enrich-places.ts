/**
 * Backfill de porte e contraprova de site via Google Maps (Serper /places).
 *
 *   pnpm --filter @prospectflow/worker places:enrich -- --limit=20 --dry-run
 *
 * Opções:
 *   --limit=N     quantas empresas processar (padrão: 20)
 *   --dry-run     mostra o que mudaria, sem gravar e SEM consumir crédito extra
 *   --city=Nome   restringe a uma cidade
 *   --only-missing  só empresas sem rating (padrão: true)
 *
 * CUSTO: uma consulta paga por empresa. O limite é obrigatório de propósito —
 * rodar na base inteira sem pensar queima crédito à toa.
 *
 * O QUE ESTE SCRIPT CORRIGE
 *
 *  1. Sem `rating`/`reviewsCount`, o scoring não distingue clínica movimentada
 *     de CNPJ parado, e todo lead empata em MEDIUM.
 *  2. `NOT_FOUND_AFTER_SEARCH` tem falso positivo: auditoria encontrou sites
 *     reais em leads marcados como "sem site". Abordar assim queima o lead.
 *     Quando o Google associa um site de verdade, a ausência é desmarcada.
 *
 * Perfil de rede social NÃO conta como site: é justamente o lead bom.
 */

import { disconnectPrisma, getPrisma } from "@prospectflow/database";
import { loadEnv } from "@prospectflow/config";
import { SerperPlacesEnricher } from "../providers/fallback/serper-places.js";

interface Args {
  limit: number;
  dryRun: boolean;
  city: string | null;
  onlyMissing: boolean;
}

function parseArgs(argv: string[]): Args {
  const args: Args = { limit: 20, dryRun: false, city: null, onlyMissing: true };
  for (const arg of argv) {
    if (arg === "--dry-run") args.dryRun = true;
    if (arg === "--all") args.onlyMissing = false;
    if (arg.startsWith("--limit=")) {
      const value = Number(arg.slice("--limit=".length));
      if (Number.isFinite(value) && value > 0) args.limit = Math.floor(value);
    }
    if (arg.startsWith("--city=")) args.city = arg.slice("--city=".length);
  }
  return args;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const env = loadEnv();
  if (!env.SERPER_API_KEY) {
    console.error("SERPER_API_KEY ausente no .env — sem ela não há consulta ao Maps.");
    process.exitCode = 1;
    return;
  }

  const prisma = getPrisma();
  const companies = await prisma.company.findMany({
    where: {
      externalProvider: "receita",
      ...(args.onlyMissing ? { rating: null } : {}),
      ...(args.city ? { city: { contains: args.city, mode: "insensitive" } } : {})
    },
    select: {
      id: true,
      name: true,
      city: true,
      state: true,
      websiteStatus: true,
      instagramUrl: true
    },
    orderBy: { name: "asc" },
    take: args.limit
  });

  console.log(
    `${companies.length} empresa(s) para enriquecer${args.dryRun ? " (DRY RUN — nada será gravado)" : ""}\n`
  );

  const enricher = new SerperPlacesEnricher({ apiKey: env.SERPER_API_KEY });

  let comNota = 0;
  let ausenciaDesmarcada = 0;
  let instagramNovo = 0;
  let semResultado = 0;

  for (const company of companies) {
    const found = await enricher.enrich(company.name, company.city, company.state);
    if (!found) {
      semResultado++;
      console.log(`  ?  ${company.name.slice(0, 38).padEnd(38)} não encontrada no Maps`);
      continue;
    }

    const data: Record<string, unknown> = {};
    const notas: string[] = [];

    if (found.rating !== null) {
      data.rating = found.rating;
      data.reviewsCount = found.reviewsCount;
      comNota++;
      notas.push(`nota ${found.rating} (${found.reviewsCount ?? 0} aval.)`);
    }

    // Contraprova: o Google associa um site REAL a esta empresa, então a
    // ausência deixa de estar verificada — e o argumento de venda muda.
    if (
      found.contradictsVerifiedAbsence &&
      company.websiteStatus === "NOT_FOUND_AFTER_SEARCH"
    ) {
      data.websiteUrl = found.websiteUrl;
      data.websiteStatus = "FOUND";
      ausenciaDesmarcada++;
      notas.push(`TEM SITE -> ${found.websiteUrl}`);
    }

    // Perfil social só entra se ainda não conhecíamos um.
    if (found.socialUrl && !company.instagramUrl && found.socialUrl.includes("instagram.com")) {
      data.instagramUrl = found.socialUrl;
      instagramNovo++;
      notas.push("instagram novo");
    }

    if (Object.keys(data).length === 0) {
      console.log(`  ·  ${company.name.slice(0, 38).padEnd(38)} nada novo`);
      continue;
    }

    if (!args.dryRun) {
      await prisma.company.update({ where: { id: company.id }, data });
    }
    console.log(`  ✓  ${company.name.slice(0, 38).padEnd(38)} ${notas.join(" | ")}`);

    // O Serper cobra por consulta e limita taxa; espaçar evita 429.
    await new Promise((resolve) => setTimeout(resolve, 400));
  }

  console.log(`
================= RESUMO =================
Com nota do Google      : ${comNota}
Ausência de site desmarcada : ${ausenciaDesmarcada}   <- evitou pitch falso
Instagram descoberto    : ${instagramNovo}
Sem resultado no Maps   : ${semResultado}
${args.dryRun ? "\nDRY RUN — nenhuma alteração foi gravada." : "\nPara o score refletir a nota, rode a pesquisa novamente."}
`);
}

main()
  .catch((error) => {
    console.error("Falha no enriquecimento:", error);
    process.exitCode = 1;
  })
  .finally(() => disconnectPrisma());

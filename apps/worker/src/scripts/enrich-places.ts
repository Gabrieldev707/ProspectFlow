/**
 * Backfill de porte e contraprova de site via Google Maps (Serper /places).
 *
 *   pnpm --filter @prospectflow/worker places:enrich -- --limit=20 --dry-run
 *
 * Opções:
 *   --limit=N     quantas empresas processar (padrão: 20)
 *   --dry-run     lista QUEM seria enriquecido e para. Nao consulta o Serper,
 *                 nao gasta credito, nao grava nada.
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
import { SerperBudgetGuard } from "../providers/fallback/serper-budget.js";
import { getRedisConnection } from "../lib/redis.js";

interface Args {
  limit: number;
  dryRun: boolean;
  city: string | null;
  onlyMissing: boolean;
  targeted: boolean;
}

function parseArgs(argv: string[]): Args {
  const args: Args = { limit: 20, dryRun: false, city: null, onlyMissing: true, targeted: false };
  for (const arg of argv) {
    if (arg === "--dry-run") args.dryRun = true;
    if (arg === "--all") args.onlyMissing = false;
    if (arg === "--targeted") args.targeted = true;
    if (arg.startsWith("--limit=")) {
      const value = Number(arg.slice("--limit=".length));
      if (Number.isFinite(value) && value > 0) args.limit = Math.floor(value);
    }
    if (arg.startsWith("--city=")) args.city = arg.slice("--city=".length);
  }
  return args;
}

/**
 * Segmentos de ticket baixo. Não é julgamento de valor sobre o negócio — é que
 * o operador decidiu não começar por eles: o esforço de venda é o mesmo e o
 * projeto fecha por muito menos.
 */
const TICKET_BAIXO = ["restaurante", "aliment", "lanchonet", "bar e ", "pizzari"];

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const env = loadEnv();
  if (!env.SERPER_API_KEY) {
    console.error("SERPER_API_KEY ausente no .env — sem ela não há consulta ao Maps.");
    process.exitCode = 1;
    return;
  }

  const prisma = getPrisma();

  /**
   * `--targeted` gasta cada crédito onde ele pode virar decisão.
   *
   * Sem ele o script varria a base em ordem alfabética. O problema não é a
   * ordem, é o que ela ignora: sem telefone o lead não é abordável, com site
   * confirmado a nota não muda o argumento, e um restaurante enriquecido
   * continua sendo um segmento que o operador não vai atacar. O crédito
   * gasto nesses três casos não muda nenhuma decisão.
   *
   * A ordem passa a ser por score decrescente porque a distância até a faixa
   * seguinte é o que define o retorno: um lead em 68 precisa de +8 e a nota
   * acima de 4,5 vale exatamente isso; um lead em 30 não chega lá com nota
   * nenhuma. Enriquecer de cima para baixo é enriquecer quem está na borda.
   */
  const companies = args.targeted
    ? (
        await prisma.opportunity.findMany({
          where: {
            company: {
              externalProvider: "receita",
              rating: null,
              phone: { not: null },
              /**
               * `UNKNOWN` entra junto com `NOT_FOUND_AFTER_SEARCH`.
               *
               * Só a segunda era aceita, e isso fazia sentido quando toda
               * empresa passava pela busca paga. Com o teto do Serper travado,
               * a descoberta entrega tudo como `UNKNOWN` — e o filtro devolvia
               * ZERO das empresas recém-descobertas, que são justamente as que
               * ninguém conferiu ainda.
               *
               * Para `UNKNOWN` o /places rende mais, não menos: traz a nota E
               * é a PRIMEIRA verificação de site, a 1 crédito em vez dos 2 da
               * busca — que ainda erra 45%.
               */
              websiteStatus: { in: ["NOT_FOUND_AFTER_SEARCH", "UNKNOWN"] },
              NOT: TICKET_BAIXO.map((termo) => ({
                category: { contains: termo, mode: "insensitive" as const }
              })),
              ...(args.city ? { city: { contains: args.city, mode: "insensitive" as const } } : {})
            }
          },
          select: {
            score: true,
            company: {
              select: {
                id: true,
                name: true,
                city: true,
                state: true,
                websiteStatus: true,
                websiteUrl: true,
                instagramUrl: true
              }
            }
          },
          orderBy: { score: "desc" },
          take: args.limit
        })
      ).map((opportunity) => opportunity.company)
    : await prisma.company.findMany({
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
          // Lido para decidir se grava o site que o Maps trouxe. Sem estar no
          // select o Prisma não devolve o campo, ele fica `undefined`, e o
          // script sobrescreveria um site já conhecido.
          websiteUrl: true,
          instagramUrl: true
        },
        orderBy: { name: "asc" },
        take: args.limit
      });

  console.log(
    `${companies.length} empresa(s) para enriquecer${args.dryRun ? " (DRY RUN — só a lista, sem consultar)" : ""}\n`
  );

  const enricher = new SerperPlacesEnricher({ apiKey: env.SERPER_API_KEY });

  /**
   * Mesmo teto diário da busca de site. As duas saem da mesma conta paga, e
   * até aqui só a busca era contada: `--limit` protege UMA rodada, não o dia.
   * Rodar cinco vezes com `--limit=500` passava de 2.500 sem nada avisar.
   */
  const budget = new SerperBudgetGuard(getRedisConnection(), 86_400, env.SERPER_DAILY_LIMIT);
  if (!args.dryRun) {
    console.log(
      `Consumo de hoje antes desta rodada: ${await budget.usedToday()} de ${
        env.SERPER_DAILY_LIMIT || "sem teto"
      }\n`
    );
  }

  let comNota = 0;
  let ausenciaDesmarcada = 0;
  let siteDescoberto = 0;
  let instagramNovo = 0;
  let semResultado = 0;
  let semOrcamento = 0;

  /**
   * DRY RUN mostra O ALVO e para por aí.
   *
   * Antes ele chamava o Serper normalmente — só não gravava no banco. Ou seja:
   * o modo que existe para conferir sem risco era o único que gastava sem
   * aparecer em lugar nenhum, e o cabeçalho do arquivo prometia o contrário
   * ("sem gravar e SEM consumir crédito extra"). Uma conferência de 2.500
   * empresas custaria os 2.500 créditos antes de a rodada de verdade começar.
   *
   * O que o operador quer ver aqui é QUEM seria enriquecido e em que ordem —
   * e isso o banco responde de graça.
   */
  if (args.dryRun) {
    for (const [posicao, company] of companies.entries()) {
      console.log(
        `  ${String(posicao + 1).padStart(4)}. ${company.name.slice(0, 44).padEnd(44)} ` +
          `${(company.city ?? "").slice(0, 18).padEnd(18)} ${company.websiteStatus}`
      );
    }
    console.log(
      `\nDRY RUN — nenhuma consulta feita, nenhum crédito gasto.\n` +
        `Custaria ${companies.length} crédito(s) rodar sem --dry-run.`
    );
    return;
  }

  for (const company of companies) {
    const decision = await budget.reserveGlobal(1);
    if (!decision.allowed) {
      semOrcamento++;
      continue;
    }

    const found = await enricher.enrich(company.name, company.city, company.state);

    /**
     * A pausa vale para TODA consulta, não só para as que trouxeram dado.
     *
     * Antes ela ficava depois do `continue` de "nada novo" e do de "não
     * encontrada" — justamente os dois desfechos mais rápidos e mais comuns
     * numa varredura grande. O resultado era o oposto do pretendido: quanto
     * menos a consulta rendia, mais rápido o script batia no Serper, e o 429
     * chegava exatamente na varredura longa que a pausa existia para proteger.
     */
    await new Promise((resolve) => setTimeout(resolve, 400));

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

    /**
     * O Google associa um site REAL a esta empresa.
     *
     * Antes isto só era gravado quando o status era `NOT_FOUND_AFTER_SEARCH`,
     * isto é, só quando servia para desmentir uma ausência. Mas a maior parte
     * da base entra como `UNKNOWN` — a busca paga nem chegou a rodar nela — e
     * nesses casos o script pagava a consulta e JOGAVA A RESPOSTA FORA: a
     * empresa continuava `UNKNOWN` e seguia elegível para uma busca de 2
     * créditos que iria descobrir exatamente o que o Maps acabara de dizer.
     *
     * O caminho contrário continua proibido: Maps sem site NÃO vira
     * `NOT_FOUND_AFTER_SEARCH`. Uma verificação só não é ausência confirmada —
     * é precisamente o erro de 45% medido em 400 empresas.
     */
    if (found.contradictsVerifiedAbsence && !company.websiteUrl) {
      data.websiteUrl = found.websiteUrl;
      data.websiteStatus = "FOUND";
      if (company.websiteStatus === "NOT_FOUND_AFTER_SEARCH") {
        ausenciaDesmarcada++;
        notas.push(`TEM SITE -> ${found.websiteUrl}`);
      } else {
        siteDescoberto++;
        notas.push(`site ${found.websiteUrl}`);
      }
    }

    // Perfil social só entra se ainda não conhecíamos um.
    if (found.socialUrl && !company.instagramUrl && found.socialUrl.includes("instagram.com")) {
      data.instagramUrl = found.socialUrl;
      instagramNovo++;
      notas.push("instagram novo");
    }

    /**
     * `enrichedAt` marca que a consulta ao Maps ACONTECEU, mesmo quando ela não
     * trouxe nada novo. Sem isso, "nada novo" e "nunca conferido" ficam
     * indistinguíveis no banco — e a tela não consegue dizer se a ausência de
     * site foi checada uma vez ou duas. A UI vinha usando `rating` como pista
     * disso, o que é um proxy: empresa conferida e sem nota ficava parecendo
     * não conferida.
     */
    data.enrichedAt = new Date();

    if (Object.keys(data).length === 1) {
      if (!args.dryRun) {
        await prisma.company.update({
          where: { id: company.id },
          data: { enrichedAt: data.enrichedAt as Date }
        });
      }
      console.log(`  ·  ${company.name.slice(0, 38).padEnd(38)} nada novo`);
      continue;
    }

    if (!args.dryRun) {
      await prisma.company.update({ where: { id: company.id }, data });
    }
    console.log(`  ✓  ${company.name.slice(0, 38).padEnd(38)} ${notas.join(" | ")}`);
  }

  console.log(`
================= RESUMO =================
Com nota do Google      : ${comNota}
Ausência de site desmarcada : ${ausenciaDesmarcada}   <- evitou pitch falso
Site descoberto (era desconhecido) : ${siteDescoberto}   <- não gasta busca depois
Instagram descoberto    : ${instagramNovo}
Sem resultado no Maps   : ${semResultado}${
    semOrcamento > 0
      ? `\nPULADAS POR ORÇAMENTO   : ${semOrcamento}   <- o teto do dia acabou, NÃO foram conferidas`
      : ""
  }

Consumo do dia agora: ${await budget.usedToday()}.
Para o score refletir a nota, rode a pesquisa novamente.
`);
}

main()
  .catch((error) => {
    console.error("Falha no enriquecimento:", error);
    process.exitCode = 1;
  })
  .finally(() => disconnectPrisma());

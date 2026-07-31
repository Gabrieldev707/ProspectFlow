/**
 * CLI dos Dados Abertos do CNPJ — baixa, descompacta e carrega.
 *
 *   pnpm --filter @prospectflow/worker receita:load
 *
 * Um comando só faz tudo. Opções:
 *   --dir=<pasta>          onde guardar (padrão: ./receita-data)
 *   --skip-download        já baixou antes; só carrega
 *   --competencia=2026-06  fixa o mês (padrão: o mais recente publicado)
 *   --cnaes=9602501,...    recorte manual (padrão: todos os prospectáveis)
 *
 * AVISO HONESTO: são vários GB de download e a carga leva um bom tempo. O
 * download é RETOMÁVEL (arquivo já baixado é pulado), então queda de conexão
 * não obriga a recomeçar.
 *
 * O filtro por CNAE roda DURANTE a leitura, antes do insert — sem ele seriam
 * ~60 milhões de linhas, das quais 95% não servem para prospecção.
 */

import path from "node:path";
import { getPrisma, disconnectPrisma } from "@prospectflow/database";
import { allProspectableCnaes, CNAE_GROUPS } from "../providers/receita/cnae-map.js";
import {
  downloadReceitaData,
  dryRunReceitaDownload
} from "../providers/receita/receita-downloader.js";
import { loadReceitaData } from "../providers/receita/receita-loader.js";

interface Args {
  dir: string;
  cnaes: string[];
  skipDownload: boolean;
  dryRun: boolean;
  competencia?: string;
  shareToken?: string;
  timeoutMs: number;
}

/**
 * Linhas que começam com "\r" são progresso: reescrevem a linha atual em vez
 * de empilhar milhares de linhas no terminal.
 */
function writeLog(message: string): void {
  if (message.startsWith("\r")) {
    process.stdout.write(message);
    return;
  }
  console.log(message);
}

function parseArgs(argv: string[]): Args {
  const args: Args = {
    dir: path.resolve("./receita-data"),
    cnaes: allProspectableCnaes(),
    skipDownload: false,
    dryRun: false,
    timeoutMs: 30_000
  };

  for (const arg of argv) {
    if (arg.startsWith("--dir=")) args.dir = path.resolve(arg.slice("--dir=".length));
    if (arg === "--skip-download") args.skipDownload = true;
    if (arg === "--dry-run") args.dryRun = true;
    if (arg.startsWith("--competencia=")) args.competencia = arg.slice("--competencia=".length);
    if (arg.startsWith("--share-token=")) args.shareToken = arg.slice("--share-token=".length);
    if (arg.startsWith("--timeout=")) {
      const value = Number(arg.slice("--timeout=".length));
      if (Number.isFinite(value) && value > 0) args.timeoutMs = value;
    }
    if (arg.startsWith("--cnaes=")) {
      args.cnaes = arg
        .slice("--cnaes=".length)
        .split(",")
        .map((value) => value.replace(/\D/g, "").padStart(7, "0"))
        .filter((value) => value.length === 7);
    }
  }
  return args;
}

async function runDryRun(args: Args): Promise<void> {
  console.log("Conferindo o repositório da Receita (sem baixar nada)...\n");

  // dryRunReceitaDownload não lança: devolve o erro no resultado. Assim uma
  // falha de rede vira mensagem útil em vez de stack trace.
  const probe = await dryRunReceitaDownload({
    competencia: args.competencia,
    shareToken: args.shareToken,
    timeoutMs: args.timeoutMs,
    onLog: (message) => console.log(message)
  });

  if (probe.reachable) {
    console.log("\nOK — repositório acessível e arquivos localizados.");
    console.log("Rode sem --dry-run para baixar e carregar.");
    return;
  }

  console.error("\nNÃO foi possível acessar o repositório da Receita.");
  if (probe.error) console.error(`Motivo: ${probe.error}`);
  console.error("\nO que checar, nesta ordem:");
  console.error("  1. Você está conectado? O host é arquivos.receitafederal.gov.br");
  console.error("  2. O share token pode ter mudado (a RFB já rotacionou antes).");
  console.error("     Veja https://www.gov.br/receitafederal/dados e rode:");
  console.error("       receita:load --dry-run --share-token=<novo-token>");
  console.error("  3. Conexão lenta? Aumente o timeout: --timeout=60000");
  process.exitCode = 1;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));

  // Confere competência e arquivos sem gastar banda. Rode isto primeiro.
  if (args.dryRun) {
    await runDryRun(args);
    return;
  }

  console.log("Recorte da carga — Brasil inteiro, apenas estes segmentos:\n");
  for (const group of CNAE_GROUPS) {
    console.log(`  · ${group.label.padEnd(34)} ${group.cnaes.join(", ")}`);
  }
  console.log(`\n  Total de CNAEs: ${args.cnaes.length}`);
  console.log(`  Diretório: ${args.dir}\n`);

  const prisma = getPrisma();
  const startedAt = Date.now();

  try {
    if (!args.skipDownload) {
      await downloadReceitaData({
        dataDir: args.dir,
        competencia: args.competencia,
        shareToken: args.shareToken,
        timeoutMs: args.timeoutMs,
        onLog: writeLog
      });
      console.log("");
    } else {
      console.log("Download pulado (--skip-download).\n");
    }

    console.log("Carregando (filtro por CNAE aplicado durante a leitura)...");
    const result = await loadReceitaData(prisma, {
      dataDir: args.dir,
      cnaes: args.cnaes,
      onProgress: (progress) => {
        if (progress.linesRead > 0 && progress.linesRead % 500_000 !== 0) return;
        process.stdout.write(
          `\r  lidas: ${progress.linesRead.toLocaleString("pt-BR")}` +
            ` · no recorte: ${progress.matched.toLocaleString("pt-BR")}` +
            ` · gravadas: ${progress.inserted.toLocaleString("pt-BR")}   `
        );
      }
    });

    const minutes = Math.round((Date.now() - startedAt) / 60_000);
    console.log("\n\nCarga concluída.");
    console.log(`  Estabelecimentos ativos na base: ${result.inserted.toLocaleString("pt-BR")}`);
    console.log(`  Razões sociais preenchidas: ${result.razaoSocialUpdated.toLocaleString("pt-BR")}`);
    console.log(`  Tempo total: ${minutes} min`);
    console.log("\nAgora coloque PLACES_PROVIDER=receita no .env e rode o Radar.");
  } catch (error) {
    console.error("\nFalha:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    await disconnectPrisma();
  }
}

// Sem este catch, qualquer falha de rede vira um stack trace de
// UnhandledPromiseRejection em vez de uma mensagem que ajuda a resolver.
main().catch((error: unknown) => {
  console.error("\nFalha inesperada:", error instanceof Error ? error.message : error);
  process.exit(1);
});

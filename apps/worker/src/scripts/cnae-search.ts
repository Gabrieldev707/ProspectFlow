/**
 * Busca na tabela OFICIAL de CNAE da Receita.
 *
 *   pnpm --filter @prospectflow/worker cnae:search -- farmacia
 *   pnpm --filter @prospectflow/worker cnae:search -- "loja de roupas"
 *   pnpm --filter @prospectflow/worker cnae:search -- --listar
 *
 * Por que isto existe: escolher CNAE de memória é a forma mais fácil de
 * envenenar a base. Código errado NÃO dá erro — dá zero resultado. Você
 * concluiria que "não tem barbearia na minha cidade" quando na verdade o
 * código estava errado. Esta é a fonte da verdade.
 *
 * Requer que o Cnaes.csv já tenha sido baixado (vem junto com receita:load).
 */

import { createReadStream } from "node:fs";
import { readdir } from "node:fs/promises";
import path from "node:path";
import readline from "node:readline";
import { CNAE_GROUPS, allProspectableCnaes } from "../providers/receita/cnae-map.js";
import { downloadCnaeTable } from "../providers/receita/receita-downloader.js";
import { parseCnae } from "../providers/receita/receita-parser.js";

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim();
}

function formatCnae(codigo: string): string {
  // 9602501 → 9602-5/01
  return `${codigo.slice(0, 4)}-${codigo.slice(4, 5)}/${codigo.slice(5)}`;
}

async function findCnaeFile(dataDir: string): Promise<string | null> {
  try {
    const entries = await readdir(dataDir);
    const match = entries.find((entry) => /cnae/i.test(entry) && !entry.endsWith(".zip"));
    return match ? path.join(dataDir, match) : null;
  } catch {
    return null;
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const dirArg = args.find((arg) => arg.startsWith("--dir="));
  const dataDir = dirArg
    ? path.resolve(dirArg.slice("--dir=".length))
    : path.resolve("./receita-data");

  const listarAtuais = args.includes("--listar");
  const terms = args.filter((arg) => !arg.startsWith("--"));

  if (listarAtuais) {
    console.log("CNAEs configurados hoje no Radar:\n");
    for (const group of CNAE_GROUPS) {
      console.log(`  ${group.label}`);
      for (const cnae of group.cnaes) {
        console.log(`    ${formatCnae(cnae)}  (${cnae})`);
      }
    }
    console.log(`\n  Total: ${allProspectableCnaes().length} CNAEs`);
    return;
  }

  if (terms.length === 0) {
    console.error("Uso: cnae:search -- <termo>            busca na tabela oficial");
    console.error("     cnae:search -- --listar           mostra os CNAEs já configurados");
    console.error("     cnae:search -- <termo> --dir=<pasta>");
    process.exitCode = 1;
    return;
  }

  let file = await findCnaeFile(dataDir);

  // A tabela de CNAE tem poucos KB. Não faz sentido exigir que os 5 GB da
  // carga estejam prontos só para pesquisar um código — buscamos na hora.
  if (!file) {
    console.log("Tabela de CNAE ainda não está local. Baixando (são poucos KB)...\n");
    try {
      await downloadCnaeTable(dataDir, { onLog: (message) => console.log(`  ${message}`) });
      file = await findCnaeFile(dataDir);
    } catch (error) {
      console.error(
        "\nNão consegui baixar a tabela:",
        error instanceof Error ? error.message : error
      );
      process.exitCode = 1;
      return;
    }
    console.log("");
  }

  if (!file) {
    console.error(`Tabela de CNAE não encontrada em ${dataDir}.`);
    process.exitCode = 1;
    return;
  }

  const needles = terms.map(normalize);
  const configured = new Set(allProspectableCnaes());
  const matches: { codigo: string; descricao: string; jaConfigurado: boolean }[] = [];

  const stream = readline.createInterface({
    input: createReadStream(file, { encoding: "latin1" }),
    crlfDelay: Infinity
  });

  for await (const line of stream) {
    const cnae = parseCnae(line);
    if (!cnae) continue;
    const haystack = normalize(cnae.descricao);
    if (!needles.every((needle) => haystack.includes(needle))) continue;
    matches.push({
      codigo: cnae.codigo,
      descricao: cnae.descricao,
      jaConfigurado: configured.has(cnae.codigo)
    });
  }

  if (matches.length === 0) {
    console.log(`Nenhum CNAE encontrado para "${terms.join(" ")}".`);
    console.log("Tente um termo mais curto (a busca exige TODAS as palavras).");
    return;
  }

  console.log(`${matches.length} CNAE(s) para "${terms.join(" ")}":\n`);
  for (const match of matches) {
    const marker = match.jaConfigurado ? "[JÁ NO RADAR]" : "              ";
    console.log(`  ${marker} ${formatCnae(match.codigo)}  ${match.descricao}`);
  }

  const novos = matches.filter((match) => !match.jaConfigurado);
  if (novos.length > 0) {
    console.log("\nPara adicionar ao Radar, me passe os códigos que quiser:");
    console.log(`  ${novos.map((match) => match.codigo).join(",")}`);
  }
}

main().catch((error: unknown) => {
  console.error("Falha:", error instanceof Error ? error.message : error);
  process.exit(1);
});

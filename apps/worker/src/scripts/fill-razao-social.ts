/**
 * Preenche a razão social que ficou faltando na base da Receita.
 *
 *   pnpm --filter @prospectflow/worker receita:razao
 *
 * POR QUE PRECISOU EXISTIR
 *
 * A Receita publica o nome em DOIS conjuntos: `Estabelecimentos` traz o nome
 * fantasia (quase sempre vazio para MEI e empresa pequena) e `Empresas` traz a
 * razão social. A carga faz as duas fases em sequência, e a segunda nunca
 * chegou ao fim.
 *
 * Resultado medido: 4.725.913 de 6.635.903 registros (71%) sem nome nenhum.
 * Como a descoberta deduplica por nome normalizado, todos colapsavam num único
 * registro — barbearia em Franca, com 2.079 estabelecimentos ativos, devolvia
 * OITO. Sem erro na tela: a pesquisa dizia COMPLETED.
 *
 * DECISÕES DE IMPLEMENTAÇÃO
 *
 * O volume manda na estratégia. Um `updateMany` por CNPJ (mesmo em lote de
 * transação) faz uma ida ao banco por registro e não termina em tempo útil com
 * milhões de linhas. Aqui o lote vira UMA instrução: `UPDATE ... FROM (VALUES
 * ...)`, que o Postgres resolve num join só.
 *
 * O filtro `razaoSocial = ''` no UPDATE torna o script idempotente e retomável:
 * rodar de novo só toca no que ainda falta, então interrupção não perde
 * trabalho.
 */

import { createReadStream } from "node:fs";
import { readdir } from "node:fs/promises";
import path from "node:path";
import readline from "node:readline";
import { disconnectPrisma, getPrisma } from "@prospectflow/database";
import { normalizeName, parseEmpresa } from "../providers/receita/receita-parser.js";

const DATA_DIR = path.resolve("receita-data");
const LOTE = 5_000;

interface Empresa {
  cnpjBasico: string;
  razaoSocial: string;
}

async function main(): Promise<void> {
  const prisma = getPrisma();

  const arquivos = (await readdir(DATA_DIR))
    .filter((f) => /EMPRECSV|EMPRESAS/i.test(f))
    .map((f) => path.join(DATA_DIR, f))
    .sort();

  if (arquivos.length === 0) {
    console.error(`Nenhum arquivo de Empresas em ${DATA_DIR}`);
    process.exitCode = 1;
    return;
  }
  console.log(`${arquivos.length} arquivo(s) de Empresas\n`);

  let lidas = 0;
  let atualizadas = 0;
  let lote: Empresa[] = [];

  const gravar = async (): Promise<void> => {
    if (lote.length === 0) return;

    // Uma instrucao para o lote inteiro. Parametros posicionais para nao
    // interpolar texto vindo de arquivo externo direto no SQL.
    const valores = lote
      .map((_, i) => `($${i * 3 + 1}, $${i * 3 + 2}, $${i * 3 + 3})`)
      .join(",");
    const params = lote.flatMap((e) => [
      e.cnpjBasico,
      e.razaoSocial,
      normalizeName(e.razaoSocial)
    ]);

    const afetadas = await prisma.$executeRawUnsafe(
      `UPDATE receita_estabelecimentos AS r
         SET "razaoSocial" = v.razao, "normalizedName" = v.norm
       FROM (VALUES ${valores}) AS v(basico, razao, norm)
       WHERE r."cnpjBasico" = v.basico
         AND (r."razaoSocial" = '' OR r."razaoSocial" IS NULL)`,
      ...params
    );

    atualizadas += afetadas;
    lote = [];
  };

  const inicio = Date.now();

  for (const arquivo of arquivos) {
    const rl = readline.createInterface({
      // A Receita publica em latin-1; ler como utf-8 corrompe acento.
      input: createReadStream(arquivo, { encoding: "latin1" }),
      crlfDelay: Infinity
    });

    for await (const linha of rl) {
      lidas++;
      const empresa = parseEmpresa(linha);
      if (!empresa) continue;

      lote.push(empresa);
      if (lote.length >= LOTE) {
        await gravar();
        const seg = Math.round((Date.now() - inicio) / 1000);
        console.log(
          `  ${lidas.toLocaleString("pt-BR")} lidas · ${atualizadas.toLocaleString("pt-BR")} preenchidas · ${seg}s`
        );
      }
    }
    await gravar();
    console.log(`  [ok] ${path.basename(arquivo)}`);
  }

  await gravar();

  const restantes = await prisma.$queryRaw<Array<{ n: bigint }>>`
    SELECT COUNT(*) AS n FROM receita_estabelecimentos WHERE "razaoSocial" = ''
  `;

  console.log(`
================= RESUMO =================
Linhas lidas     : ${lidas.toLocaleString("pt-BR")}
Preenchidas      : ${atualizadas.toLocaleString("pt-BR")}
Ainda sem nome   : ${Number(restantes[0]?.n ?? 0).toLocaleString("pt-BR")}
Tempo            : ${Math.round((Date.now() - inicio) / 1000)}s
`);
}

main()
  .catch((error) => {
    console.error("\nFalha ao preencher razao social:", error);
    process.exitCode = 1;
  })
  .finally(() => disconnectPrisma());

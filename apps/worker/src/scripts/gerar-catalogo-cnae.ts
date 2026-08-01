/**
 * Gera `cnae-catalog.generated.ts` a partir da tabela OFICIAL da Receita.
 *
 *   pnpm --filter @prospectflow/worker cnae:catalogo
 *
 * POR QUE EXISTE
 *
 * `CNAE_GROUPS` é escrito à mão. São 44 CNAEs, e o operador só consegue
 * prospectar o que alguém já teve o trabalho de mapear: pedir "papelaria" ou
 * "loja de material de construção" devolvia ZERO, não porque a Receita não
 * tenha esses ramos, mas porque ninguém digitou a palavra.
 *
 * Escrever keyword à mão para os 1.359 CNAEs oficiais não é trabalho de
 * pessoa. A descrição oficial JÁ é a lista de palavras — "Comércio varejista
 * de material de construção" contém "material de construção".
 *
 * O QUE ISTO NÃO FAZ
 *
 * Não substitui `CNAE_GROUPS`. Os grupos curados continuam vencendo, porque
 * são mais precisos que a descrição oficial: "barbearia" mapeia só para
 * 9602501, enquanto casar por descrição traria qualquer coisa com "bar". O
 * catálogo é o QUE FAZER QUANDO o mapa curado não conhece o termo — hoje a
 * resposta é "nada".
 *
 * Só entram CNAEs que EXISTEM na base carregada: oferecer busca por um ramo
 * sem nenhuma linha devolveria vazio, que é o problema que estamos resolvendo.
 */

import { writeFile } from "node:fs/promises";
import path from "node:path";
import { disconnectPrisma, getPrisma } from "@prospectflow/database";

const DESTINO = path.resolve(
  "src/providers/receita/cnae-catalog.generated.ts"
);

interface Linha {
  codigo: string;
  descricao: string;
  total: bigint;
}

async function main(): Promise<void> {
  const prisma = getPrisma();

  const linhas = await prisma.$queryRaw<Linha[]>`
    SELECT c.codigo, c.descricao, COUNT(*)::bigint AS total
    FROM receita_estabelecimentos r
    JOIN cnae_ref c ON c.codigo = r."cnaePrincipal"
    WHERE r."situacaoCadastral" = '02'
    GROUP BY c.codigo, c.descricao
    ORDER BY c.codigo
  `;

  const corpo = linhas
    .map(
      (linha) =>
        `  ["${linha.codigo}", ${JSON.stringify(linha.descricao)}], // ${linha.total.toLocaleString("pt-BR")} ativas`
    )
    .join("\n");

  const conteudo = `/**
 * GERADO POR \`pnpm --filter @prospectflow/worker cnae:catalogo\`.
 * NÃO EDITE À MÃO — suas mudanças serão sobrescritas.
 *
 * Fonte: tabela oficial de CNAE da Receita Federal, cruzada com o que está
 * de fato carregado em \`receita_estabelecimentos\`. Cada entrada é um ramo
 * que o operador consegue prospectar hoje.
 *
 * Gerado em ${new Date().toISOString().slice(0, 10)} · ${linhas.length} ramos.
 */

export const CNAE_CATALOG: ReadonlyMap<string, string> = new Map([
${corpo}
]);
`;

  await writeFile(DESTINO, conteudo, "utf8");
  console.log(`${linhas.length} ramos gravados em ${DESTINO}`);
}

main()
  .catch((error) => {
    console.error("Falha ao gerar catálogo:", error);
    process.exitCode = 1;
  })
  .finally(() => disconnectPrisma());

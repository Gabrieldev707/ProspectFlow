/**
 * Reavalia os Instagram JÁ GRAVADOS com a régua atual e desfaz os que não
 * passam mais.
 *
 *   pnpm --filter @prospectflow/worker instagram:revisar -- --dry-run
 *   pnpm --filter @prospectflow/worker instagram:revisar
 *
 * CUSTO: zero. Não faz rede, não abre navegador — só recompara o que está no
 * banco contra `instagram-match.ts`.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POR QUE PRECISA EXISTIR
 *
 * A régua ganhou uma regra depois que a gravação já tinha acontecido: handle
 * que aponta para OUTRA cidade não vale, porque rede com várias unidades casa
 * o nome perfeitamente e entrega a franquia errada. "SORRIA GOIAS", de
 * Formosa, ficou com @sorriagoiasanapolis.
 *
 * Sem esta passada, a base carrega para sempre os erros da versão anterior —
 * e um canal de contato errado não dá erro em lugar nenhum, só desperdiça a
 * abordagem e marca o lead bom como já trabalhado.
 *
 * Só mexe no que veio de EVIDÊNCIA automática. Instagram que o operador
 * digitou à mão não é reavaliado por um script.
 * ─────────────────────────────────────────────────────────────────────────
 */

import { writeFile } from "node:fs/promises";
import path from "node:path";
import { disconnectPrisma, getPrisma } from "@prospectflow/database";
import { parseInstagramProfile } from "../providers/fallback/instagram-candidate.js";
import {
  avaliarCandidato,
  normalizar as normalizarCidade
} from "../providers/fallback/instagram-match.js";

const DESFEITOS = path.resolve("instagram-desfeitos.csv");

interface Linha {
  id: string;
  nome: string;
  cidade: string | null;
  instagramUrl: string;
}

async function main(): Promise<void> {
  const dryRun = process.argv.includes("--dry-run");
  const prisma = getPrisma();

  const cidades = await prisma.company.findMany({
    where: { city: { not: null } },
    select: { city: true },
    distinct: ["city"]
  });
  const cidadesConhecidas = new Set(
    cidades.map((c) => normalizarCidade(c.city!)).filter((c) => c.length >= 6)
  );

  const empresas = await prisma.$queryRaw<Linha[]>`
    SELECT c.id, c.name AS nome, c.city AS cidade, c."instagramUrl"
    FROM companies c
    WHERE c."instagramUrl" IS NOT NULL AND c."instagramUrl" <> ''
      AND EXISTS (
        SELECT 1 FROM company_evidences ev
        WHERE ev."companyId" = c.id AND ev.field = 'INSTAGRAM'
      )
  `;

  console.log(`${empresas.length} ficha(s) com Instagram vindo de evidência automática`);
  console.log(`${cidadesConhecidas.size} cidades conhecidas\n`);

  const desfazer: Linha[] = [];
  const linhasCsv: string[] = ["empresa,cidade,perfil,motivo"];

  for (const empresa of empresas) {
    const perfil = parseInstagramProfile(empresa.instagramUrl);
    if (!perfil) continue;

    const veredito = avaliarCandidato(
      { name: empresa.nome, city: empresa.cidade },
      { handle: perfil.handle, profileUrl: perfil.profileUrl },
      { cidadesConhecidas }
    );

    if (veredito.confianca !== "FORTE") {
      desfazer.push(empresa);
      linhasCsv.push(
        [empresa.nome, empresa.cidade ?? "", empresa.instagramUrl, veredito.motivo]
          .map((campo) => `"${String(campo).replace(/"/g, '""')}"`)
          .join(",")
      );
    }
  }

  console.log(`${desfazer.length} não passam mais na régua atual:\n`);
  for (const item of desfazer.slice(0, 20)) {
    console.log(
      `  ${item.nome.slice(0, 32).padEnd(32)} ${(item.cidade ?? "").slice(0, 16).padEnd(16)} ${item.instagramUrl}`
    );
  }
  if (desfazer.length > 20) console.log(`  ... e mais ${desfazer.length - 20}`);

  if (desfazer.length > 0) {
    await writeFile(DESFEITOS, linhasCsv.join("\n"), "utf8");
    console.log(`\nLista completa em ${DESFEITOS}`);
  }

  if (dryRun) {
    console.log("\nDRY RUN — nada foi alterado.");
    return;
  }

  for (const item of desfazer) {
    await prisma.company.update({
      where: { id: item.id },
      data: { instagramUrl: null }
    });
  }

  console.log(`\n${desfazer.length} ficha(s) tiveram o Instagram removido.`);
  console.log("Os perfis ficaram no CSV — nenhum dado foi perdido, só saiu da ficha.");
}

main()
  .catch((error) => {
    console.error("Falha ao revisar Instagram:", error);
    process.exitCode = 1;
  })
  .finally(() => disconnectPrisma());

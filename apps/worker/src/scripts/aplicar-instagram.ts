/**
 * Promove evidências de Instagram já coletadas para a ficha da empresa.
 *
 *   pnpm --filter @prospectflow/worker instagram:aplicar -- --dry-run
 *   pnpm --filter @prospectflow/worker instagram:aplicar
 *   pnpm --filter @prospectflow/worker instagram:aplicar -- --revisar
 *
 * CUSTO: ZERO. Não faz rede, não chama API paga. Tudo já está no banco.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POR QUE EXISTE
 *
 * O motor de evidências já colheu 1.100 perfis de Instagram para 710 empresas
 * — e nenhum chegou à ficha. A régua antiga marcou como REJECTED coisas como
 * "CROL" → @crol.odonto e "MAGIC WIRE" → @magicwire.oficial, que qualquer
 * pessoa olhando reconheceria.
 *
 * O trabalho já foi pago (a coleta aconteceu junto da análise de site). O que
 * faltava era decidir quais valem, e essa decisão vive em `instagram-match.ts`.
 *
 * O QUE ESTE SCRIPT NÃO FAZ
 *
 * Não busca perfil novo. Não sobrescreve Instagram já preenchido. Não grava
 * nada classificado como FRACA — esses vão para uma lista de revisão, porque
 * Instagram errado na ficha não dá erro: vira um canal que o operador usa
 * achando que é o cliente, e a abordagem vai para um estranho.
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
import { VerificadorInstagram } from "../providers/fallback/instagram-titulo.js";

const REVISAO = path.resolve("instagram-para-revisar.csv");

interface LinhaEvidencia {
  companyId: string;
  nome: string;
  cidade: string | null;
  valor: string;
  contexto: string | null;
}

async function main(): Promise<void> {
  const dryRun = process.argv.includes("--dry-run");
  const soRevisar = process.argv.includes("--revisar");
  const prisma = getPrisma();

  const evidencias = await prisma.$queryRaw<LinhaEvidencia[]>`
    SELECT ev."companyId",
           c.name       AS nome,
           c.city       AS cidade,
           ev.value     AS valor,
           ev."sourceUrl" AS contexto
    FROM company_evidences ev
    JOIN companies c ON c.id = ev."companyId"
    WHERE ev.field = 'INSTAGRAM'
      AND (c."instagramUrl" IS NULL OR c."instagramUrl" = '')
      AND c.name <> ''
    ORDER BY ev."companyId"
  `;

  /**
   * As cidades que existem na base servem para detectar handle de OUTRA praça.
   * Uma rede com várias unidades casa o nome perfeitamente e aponta para a
   * franquia errada — foi assim que "SORRIA GOIAS", de Formosa, quase ficou
   * com o perfil de Anápolis.
   */
  const cidades = await prisma.company.findMany({
    where: { city: { not: null } },
    select: { city: true },
    distinct: ["city"]
  });
  const cidadesConhecidas = new Set(
    cidades.map((c) => normalizarCidade(c.city!)).filter((c) => c.length >= 6)
  );

  console.log(`${evidencias.length} evidência(s) de Instagram sem ficha preenchida`);
  console.log(`${cidadesConhecidas.size} cidades conhecidas para detectar outra praça\n`);

  /**
   * Uma empresa pode ter vários candidatos (a página linkava o perfil dela e o
   * do dentista, ou o da prefeitura). Guardamos o MELHOR por empresa: gravar
   * dois seria escolher no par ou ímpar.
   */
  const melhorPorEmpresa = new Map<
    string,
    { nome: string; cidade: string | null; url: string; motivo: string }
  >();
  const paraRevisar: string[] = ["empresa,cidade,perfil,motivo"];

  let semPerfilValido = 0;
  let rejeitados = 0;
  let fracos = 0;

  for (const ev of evidencias) {
    const perfil = parseInstagramProfile(ev.valor);
    if (!perfil) {
      // Link de post (/p/...) ou URL quebrada. Não é canal de contato.
      semPerfilValido++;
      continue;
    }

    const veredito = avaliarCandidato(
      { name: ev.nome, city: ev.cidade },
      { handle: perfil.handle, profileUrl: perfil.profileUrl, contexto: ev.contexto },
      { cidadesConhecidas }
    );

    if (veredito.confianca === "REJEITADO") {
      rejeitados++;
      continue;
    }

    if (veredito.confianca === "FRACA") {
      fracos++;
      paraRevisar.push(
        [ev.nome, ev.cidade ?? "", perfil.profileUrl, veredito.motivo]
          .map((campo) => `"${String(campo).replace(/"/g, '""')}"`)
          .join(",")
      );
      continue;
    }

    if (!melhorPorEmpresa.has(ev.companyId)) {
      melhorPorEmpresa.set(ev.companyId, {
        nome: ev.nome,
        cidade: ev.cidade,
        url: perfil.profileUrl,
        motivo: veredito.motivo
      });
    }
  }

  console.log(`  FORTE (grava)     : ${melhorPorEmpresa.size} empresa(s)`);
  console.log(`  FRACA (revisar)   : ${fracos}`);
  console.log(`  REJEITADO         : ${rejeitados}`);
  console.log(`  sem perfil válido : ${semPerfilValido}\n`);

  for (const [, dados] of [...melhorPorEmpresa].slice(0, 15)) {
    console.log(
      `  ${dados.nome.slice(0, 30).padEnd(30)} ${(dados.cidade ?? "").slice(0, 14).padEnd(14)} ${dados.url}`
    );
  }
  if (melhorPorEmpresa.size > 15) console.log(`  ... e mais ${melhorPorEmpresa.size - 15}`);

  if (paraRevisar.length > 1) {
    await writeFile(REVISAO, paraRevisar.join("\n"), "utf8");
    console.log(`\n${paraRevisar.length - 1} para revisão humana em ${REVISAO}`);
  }

  if (dryRun || soRevisar) {
    console.log("\nNada foi gravado.");
    return;
  }

  /**
   * A régua diz que o handle CASA com o nome. Ela não diz que o perfil EXISTE.
   *
   * São coisas diferentes, e confundir as duas é o erro que este projeto já
   * cometeu com o site: "a busca não achou" virou "não tem site" em 45% dos
   * casos. Aqui o equivalente seria gravar @nomedaempresa porque o padrão
   * bate, sem ninguém ter aberto a página.
   *
   * O navegador confere o título. Sem título com handle, não grava.
   */
  const verificador = new VerificadorInstagram();
  await verificador.iniciar();

  let gravados = 0;
  let naoConfirmados = 0;
  let processados = 0;

  try {
    for (const [companyId, dados] of melhorPorEmpresa) {
      processados++;
      const titulo = await verificador.verificar(dados.url);

      /**
       * Pausa entre perfis. Não é exigência técnica — é para a varredura
       * parecer o que é: uma conferência de algumas centenas de páginas
       * públicas, não uma raspagem. Sem ela a Meta começa a devolver o login
       * wall para tudo, e o script passaria a "não confirmar" perfis que
       * existem, gravando menos por um motivo que não é o real.
       */
      await new Promise((resolve) => setTimeout(resolve, 1_500));

      if (!titulo || !titulo.existe) {
        naoConfirmados++;
        paraRevisar.push(
          [dados.nome, dados.cidade ?? "", dados.url, "navegador nao confirmou o perfil"]
            .map((campo) => `"${String(campo).replace(/"/g, '""')}"`)
            .join(",")
        );
        continue;
      }

      await prisma.company.update({
        where: { id: companyId },
        data: { instagramUrl: dados.url }
      });
      gravados++;

      if (processados % 25 === 0) {
        console.log(`  ${processados}/${melhorPorEmpresa.size} — ${gravados} confirmados`);
      }
    }
  } finally {
    await verificador.encerrar();
  }

  await writeFile(REVISAO, paraRevisar.join("\n"), "utf8");

  console.log(`\n${gravados} ficha(s) atualizadas com Instagram CONFERIDO no navegador.`);
  console.log(`${naoConfirmados} nao confirmadas — foram para ${REVISAO}, nada foi gravado nelas.`);
  console.log("Rode `score:reprocessar` para o canal entrar no score.");
}

main()
  .catch((error) => {
    console.error("Falha ao aplicar Instagram:", error);
    process.exitCode = 1;
  })
  .finally(() => disconnectPrisma());

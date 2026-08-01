/**
 * Ranqueia os ramos de VAREJO que mais crescem, estado por estado.
 *
 *   pnpm --filter @prospectflow/worker crescimento:analisar
 *   pnpm --filter @prospectflow/worker crescimento:analisar -- --top=10 --uf=SP,PB
 *
 * POR QUE EXISTE
 *
 * A escolha de onde prospectar vinha da lista de cidades que o operador
 * lembrava de cabeça. Isso não é análise, é memória — e memória não conhece
 * Urubici/SC, que rendeu 49 leads qualificados sem ninguém ter pensado nela.
 *
 * A base da Receita já sabe onde o comércio está abrindo. Este script pergunta.
 *
 * ────────────────────────────────────────────────────────────────────────────
 * O QUE O NÚMERO SIGNIFICA — E O QUE NÃO SIGNIFICA
 *
 * Não existe "data de abertura" nesta base. O que existe é `dataSituacao`: a
 * data em que o cadastro entrou na situação atual. Para uma empresa ATIVA isso
 * é quase sempre a abertura — mas TAMBÉM é atualizado quando o cadastro muda
 * (endereço, sócio, reativação).
 *
 * POR ISSO A CONTA NÃO É "ABERTURAS RECENTES ÷ ABERTURAS ANTIGAS".
 *
 * Essa conta foi a primeira tentativa e produziu bobagem convincente: jornais
 * e revistas "crescendo 8x" na Paraíba, artigos fotográficos liderando três
 * estados. Setores em queda no mundo real, no topo do ranking.
 *
 * A causa está na distribuição, medida sobre todo o varejo:
 *
 *     2013 ─  86.637      2019 ─ 213.698      2025 ─ 739.928
 *
 * O varejo INTEIRO "cresce" 6x. Cadastro alterado recentemente carrega data
 * recente, e empresa que fechou não está aqui — só carregamos ATIVAS. Todo
 * ramo herda essa subida, então comparar um ramo com o próprio passado mede o
 * artefato, não o mercado.
 *
 * O que sobra de sinal é a DIFERENÇA entre ramos do mesmo estado, porque o
 * artefato afeta todos igualmente. Daí o índice:
 *
 *     índice = aceleração do ramo ÷ aceleração de TODO o varejo daquele estado
 *
 * Índice 1,0 = cresce igual ao comércio do estado. 2,0 = o dobro do mercado
 * dele. É isso que responde "o que está crescendo", e nada além disso: NÃO é
 * taxa de abertura do IBGE e não pode virar número de proposta.
 * ────────────────────────────────────────────────────────────────────────────
 */

import { writeFile } from "node:fs/promises";
import path from "node:path";
import { disconnectPrisma, getPrisma } from "@prospectflow/database";
import { labelForCnae } from "../providers/receita/cnae-map.js";

/** Divisão 47 = comércio varejista. É o universo "lojas" do pedido. */
const DIVISAO_VAREJO = "47";

/**
 * Piso de amostra. Um CNAE com 6 empresas no estado pode "crescer 300%" com
 * duas aberturas — e encabeçaria o ranking sem significar nada. Abaixo disso
 * a razão é ruído, não sinal.
 *
 * Começou em 40 e não segurou: "jornais e revistas" liderou a Paraíba com 42
 * telefones. O piso precisa deixar de fora o ramo que só é pequeno.
 */
const MINIMO_EMPRESAS = 120;

/**
 * Piso da JANELA DE REFERÊNCIA, que é o denominador da razão — e denominador
 * pequeno é o que fabrica múltiplo grande. Um ramo com 8 empresas em 2017-2022
 * e 40 agora vira "5x" sem que nada tenha acontecido.
 */
const MINIMO_NA_BASE = 30;

/** Anos recentes vs. anos de referência. Janelas desiguais, normalizadas por ano. */
const RECENTE_DESDE = 2023;
const BASE_DESDE = 2017;
const BASE_ATE = 2022;

const DESTINO = path.resolve("crescimento-por-estado.json");

interface LinhaBruta {
  uf: string;
  cnae: string;
  recentes: bigint;
  base: bigint;
  total: bigint;
  comTelefone: bigint;
}

export interface RamoEmAlta {
  uf: string;
  cnae: string;
  rotulo: string;
  /** Aberturas/ano recentes ÷ aberturas/ano da janela de referência. */
  aceleracao: number;
  /** Aceleração do ramo ÷ aceleração de todo o varejo do estado. */
  indice: number;
  totalAtivas: number;
  comTelefone: number;
}

/** Aceleração bruta de um par (recentes, base), normalizada por ano. */
function acelerar(recentes: number, base: number): number | null {
  const anosRecentes = new Date().getFullYear() - RECENTE_DESDE + 1;
  const anosBase = BASE_ATE - BASE_DESDE + 1;
  if (base <= 0) return null;
  return recentes / anosRecentes / (base / anosBase);
}

function argumento(nome: string): string | null {
  const prefixo = `--${nome}=`;
  const encontrado = process.argv.find((arg) => arg.startsWith(prefixo));
  return encontrado ? encontrado.slice(prefixo.length) : null;
}

export function ranquear(linhas: LinhaBruta[], topPorUf: number): RamoEmAlta[] {
  /**
   * A régua de cada estado é o próprio estado. Uma média nacional serviria de
   * pouco: a Paraíba e São Paulo formalizam em ritmos diferentes, e o ramo
   * seria comparado com um mercado que não é o dele.
   */
  const baseDoEstado = new Map<string, { recentes: number; base: number }>();
  for (const linha of linhas) {
    const acumulado = baseDoEstado.get(linha.uf) ?? { recentes: 0, base: 0 };
    acumulado.recentes += Number(linha.recentes);
    acumulado.base += Number(linha.base);
    baseDoEstado.set(linha.uf, acumulado);
  }

  const porUf = new Map<string, RamoEmAlta[]>();

  for (const linha of linhas) {
    const total = Number(linha.total);
    const comTelefone = Number(linha.comTelefone);

    // Sem telefone o lead não é acionável: o operador não tem como falar com
    // a empresa. Um ramo que cresce e não deixa contato não entra no ranking.
    if (comTelefone < MINIMO_EMPRESAS) continue;
    if (Number(linha.base) < MINIMO_NA_BASE) continue;

    // Denominador zero significa "não havia esse ramo antes". Isso é o crescimento
    // mais extremo possível, e não pode virar Infinity — que ordena mal e imprime
    // pior. Fica de fora: sem janela de referência não há comparação honesta.
    const aceleracao = acelerar(Number(linha.recentes), Number(linha.base));
    if (aceleracao === null) continue;

    const regua = baseDoEstado.get(linha.uf)!;
    const aceleracaoDoEstado = acelerar(regua.recentes, regua.base);
    if (aceleracaoDoEstado === null || aceleracaoDoEstado <= 0) continue;

    const ramo: RamoEmAlta = {
      uf: linha.uf,
      cnae: linha.cnae,
      rotulo: labelForCnae(linha.cnae) ?? `CNAE ${linha.cnae}`,
      aceleracao,
      indice: aceleracao / aceleracaoDoEstado,
      totalAtivas: total,
      comTelefone
    };

    const lista = porUf.get(linha.uf) ?? [];
    lista.push(ramo);
    porUf.set(linha.uf, lista);
  }

  const resultado: RamoEmAlta[] = [];
  for (const lista of porUf.values()) {
    lista.sort((a, b) => b.indice - a.indice);
    resultado.push(...lista.slice(0, topPorUf));
  }
  return resultado.sort((a, b) => a.uf.localeCompare(b.uf) || b.indice - a.indice);
}

async function main(): Promise<void> {
  const prisma = getPrisma();
  const topPorUf = Number(argumento("top") ?? 10);
  const ufsFiltro = argumento("uf")?.split(",").map((uf) => uf.trim().toUpperCase());

  const linhas = await prisma.$queryRaw<LinhaBruta[]>`
    SELECT
      uf,
      "cnaePrincipal" AS cnae,
      COUNT(*) FILTER (
        WHERE EXTRACT(YEAR FROM "dataSituacao") >= ${RECENTE_DESDE}
      )::bigint AS recentes,
      COUNT(*) FILTER (
        WHERE EXTRACT(YEAR FROM "dataSituacao") BETWEEN ${BASE_DESDE} AND ${BASE_ATE}
      )::bigint AS base,
      COUNT(*)::bigint AS total,
      COUNT(*) FILTER (WHERE "telefone1" IS NOT NULL AND "telefone1" <> '')::bigint AS "comTelefone"
    FROM receita_estabelecimentos
    WHERE "situacaoCadastral" = '02'
      AND LEFT("cnaePrincipal", 2) = ${DIVISAO_VAREJO}
      AND "dataSituacao" IS NOT NULL
    GROUP BY uf, "cnaePrincipal"
  `;

  const filtradas = ufsFiltro
    ? linhas.filter((linha) => ufsFiltro.includes(linha.uf))
    : linhas;

  const ranking = ranquear(filtradas, topPorUf);

  await writeFile(DESTINO, JSON.stringify(ranking, null, 2), "utf8");

  let ufAtual = "";
  for (const ramo of ranking) {
    if (ramo.uf !== ufAtual) {
      ufAtual = ramo.uf;
      console.log(`\n── ${ufAtual} ──`);
    }
    console.log(
      `  ${ramo.indice.toFixed(2)}x o mercado  ${ramo.comTelefone
        .toLocaleString("pt-BR")
        .padStart(7)} c/ telefone  ${ramo.rotulo}`
    );
  }

  console.log(
    `\n${ranking.length} ramos (${new Set(ranking.map((r) => r.uf)).size} estados) em ${DESTINO}`
  );
  console.log(
    "Índice = quanto o ramo cresce acima do varejo DAQUELE estado. 1,00 = igual\n" +
      "ao mercado. Sinal relativo, medido sobre `dataSituacao` — NÃO é taxa de\n" +
      "abertura oficial e não deve virar número de proposta."
  );
}

main()
  .catch((error) => {
    console.error("Falha na análise:", error);
    process.exitCode = 1;
  })
  .finally(() => disconnectPrisma());

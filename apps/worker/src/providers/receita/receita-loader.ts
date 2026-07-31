import { createReadStream } from "node:fs";
import { readdir } from "node:fs/promises";
import path from "node:path";
import readline from "node:readline";
import type { PrismaClient } from "@prospectflow/database";
import {
  normalizeName,
  parseEmpresa,
  parseEstabelecimento,
  parseMunicipio,
  type ReceitaEstabelecimentoRecord
} from "./receita-parser.js";

/**
 * Carga dos Dados Abertos do CNPJ.
 *
 * REGRA CENTRAL: o filtro roda DURANTE o stream, antes do insert. A base tem
 * ~60 milhões de estabelecimentos e 95% deles são irrelevantes para prospecção
 * (holdings, transportadoras, MEIs de tudo). Filtrando por CNAE na leitura,
 * carregamos o Brasil inteiro nos nichos que interessam — alguns milhões de
 * linhas, que o Postgres aguenta sem drama.
 *
 * São duas passadas porque o layout da Receita exige:
 *   1ª — ESTABELECIMENTOS: endereço, CNAE, situação, telefone, e-mail
 *   2ª — EMPRESAS:         razão social (não existe no arquivo principal)
 *
 * Os arquivos são grandes: a leitura é sempre por stream, nunca `readFile`.
 */

const BATCH_SIZE = 2_000;

export interface LoadProgress {
  linesRead: number;
  matched: number;
  inserted: number;
}

export interface LoadOptions {
  /** Diretório com os CSVs já descompactados. */
  dataDir: string;
  /** Recorte: só estes CNAEs entram. */
  cnaes: string[];
  /** Callback de progresso (a carga leva um bom tempo). */
  onProgress?: (progress: LoadProgress) => void;
}

/** Encoding oficial dos arquivos da Receita. */
const RECEITA_ENCODING = "latin1";

async function filesMatching(dataDir: string, pattern: RegExp): Promise<string[]> {
  const entries = await readdir(dataDir);
  return entries
    .filter((entry) => pattern.test(entry))
    .map((entry) => path.join(dataDir, entry))
    .sort();
}

function lineStream(filePath: string): readline.Interface {
  return readline.createInterface({
    input: createReadStream(filePath, { encoding: RECEITA_ENCODING }),
    crlfDelay: Infinity
  });
}

/** MUNICIPIOS é pequeno (~5.6k linhas): cabe em memória tranquilamente. */
async function loadMunicipios(dataDir: string): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const files = await filesMatching(dataDir, /MUNIC(IPIO)?/i);
  for (const file of files) {
    for await (const line of lineStream(file)) {
      const municipio = parseMunicipio(line);
      if (municipio) map.set(municipio.codigo, municipio.nome);
    }
  }
  return map;
}

/**
 * 1ª passada — ESTABELECIMENTOS. Insere só o que passa no recorte.
 * Retorna o conjunto de `cnpjBasico` encontrados, que a 2ª passada usa para
 * buscar a razão social sem varrer 60M de empresas para dentro da memória.
 */
async function loadEstabelecimentos(
  prisma: PrismaClient,
  options: LoadOptions,
  municipios: Map<string, string>
): Promise<Set<string>> {
  const cnaes = new Set(options.cnaes);
  const basicos = new Set<string>();
  const progress: LoadProgress = { linesRead: 0, matched: 0, inserted: 0 };
  let batch: ReceitaEstabelecimentoRecord[] = [];

  const flush = async () => {
    if (batch.length === 0) return;
    const rows = batch.map((record) => ({
      cnpj: record.cnpj,
      cnpjBasico: record.cnpjBasico,
      // Preenchida na 2ª passada; até lá, o nome fantasia segura o registro.
      razaoSocial: record.nomeFantasia ?? "",
      nomeFantasia: record.nomeFantasia,
      normalizedName: record.normalizedName,
      cnaePrincipal: record.cnaePrincipal,
      situacaoCadastral: record.situacaoCadastral,
      dataSituacao: record.dataSituacao,
      logradouro: record.logradouro,
      numero: record.numero,
      complemento: record.complemento,
      bairro: record.bairro,
      municipio: municipios.get(record.municipioCodigo ?? "") ?? "",
      municipioCodigo: record.municipioCodigo,
      uf: record.uf,
      cep: record.cep,
      telefone1: record.telefone1,
      telefone2: record.telefone2,
      email: record.email
    }));

    const result = await prisma.receitaEstabelecimento.createMany({
      data: rows,
      skipDuplicates: true
    });
    progress.inserted += result.count;
    batch = [];
    options.onProgress?.({ ...progress });
  };

  const files = await filesMatching(options.dataDir, /ESTABELE/i);
  if (files.length === 0) {
    throw new Error(`Nenhum arquivo de ESTABELECIMENTOS em ${options.dataDir}`);
  }

  for (const file of files) {
    for await (const line of lineStream(file)) {
      progress.linesRead += 1;
      const record = parseEstabelecimento(line, { cnaes });
      if (!record) continue;

      progress.matched += 1;
      basicos.add(record.cnpjBasico);
      batch.push(record);
      if (batch.length >= BATCH_SIZE) await flush();
    }
  }
  await flush();

  return basicos;
}

/**
 * 2ª passada — EMPRESAS: preenche a razão social apenas dos CNPJs que já
 * entraram. Varremos o arquivo inteiro (é inevitável), mas só escrevemos o que
 * interessa.
 */
async function loadRazaoSocial(
  prisma: PrismaClient,
  dataDir: string,
  basicos: Set<string>,
  onProgress?: LoadOptions["onProgress"]
): Promise<number> {
  const files = await filesMatching(dataDir, /EMPRECSV|EMPRESAS/i);
  if (files.length === 0) return 0;

  let updated = 0;
  let batch: { cnpjBasico: string; razaoSocial: string }[] = [];

  const flush = async () => {
    if (batch.length === 0) return;
    await prisma.$transaction(
      batch.map((item) =>
        prisma.receitaEstabelecimento.updateMany({
          where: { cnpjBasico: item.cnpjBasico },
          data: {
            razaoSocial: item.razaoSocial,
            normalizedName: normalizeName(item.razaoSocial)
          }
        })
      )
    );
    updated += batch.length;
    batch = [];
    onProgress?.({ linesRead: 0, matched: basicos.size, inserted: updated });
  };

  for (const file of files) {
    for await (const line of lineStream(file)) {
      const empresa = parseEmpresa(line);
      if (!empresa || !basicos.has(empresa.cnpjBasico)) continue;
      batch.push(empresa);
      if (batch.length >= BATCH_SIZE / 4) await flush();
    }
  }
  await flush();

  return updated;
}

export async function loadReceitaData(
  prisma: PrismaClient,
  options: LoadOptions
): Promise<LoadProgress & { razaoSocialUpdated: number }> {
  const municipios = await loadMunicipios(options.dataDir);
  const basicos = await loadEstabelecimentos(prisma, options, municipios);
  const razaoSocialUpdated = await loadRazaoSocial(
    prisma,
    options.dataDir,
    basicos,
    options.onProgress
  );

  const inserted = await prisma.receitaEstabelecimento.count();
  return {
    linesRead: 0,
    matched: basicos.size,
    inserted,
    razaoSocialUpdated
  };
}

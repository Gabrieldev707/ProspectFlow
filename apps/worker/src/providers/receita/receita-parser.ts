/**
 * Parser dos Dados Abertos do CNPJ (Receita Federal).
 *
 * Layout real dos arquivos (CSV `;`, aspas duplas, encoding latin-1):
 *
 *   ESTABELECIMENTOS → endereço, CNAE, situação, TELEFONE, EMAIL, nome fantasia
 *   EMPRESAS         → RAZÃO SOCIAL (chaveada por cnpjBasico) e porte
 *   MUNICIPIOS       → código → nome (o CSV de estabelecimentos traz só o código)
 *
 * Por isso a carga é em duas passadas: a razão social e o nome do município
 * não existem no arquivo principal.
 *
 * Estas funções são puras de propósito — a carga de verdade é um stream de
 * gigabytes que não dá para testar de ponta a ponta, mas o parsing dá.
 */

/** Índices das colunas de ESTABELECIMENTOS (layout oficial da Receita). */
const EST = {
  CNPJ_BASICO: 0,
  CNPJ_ORDEM: 1,
  CNPJ_DV: 2,
  NOME_FANTASIA: 4,
  SITUACAO_CADASTRAL: 5,
  DATA_SITUACAO: 6,
  CNAE_PRINCIPAL: 11,
  TIPO_LOGRADOURO: 13,
  LOGRADOURO: 14,
  NUMERO: 15,
  COMPLEMENTO: 16,
  BAIRRO: 17,
  CEP: 18,
  UF: 19,
  MUNICIPIO_CODIGO: 20,
  DDD_1: 21,
  TELEFONE_1: 22,
  DDD_2: 23,
  TELEFONE_2: 24,
  EMAIL: 27
} as const;

const EMP = {
  CNPJ_BASICO: 0,
  RAZAO_SOCIAL: 1
} as const;

/** "02" = ATIVA. As demais (baixada, suspensa, inapta) não interessam. */
export const SITUACAO_ATIVA = "02";

export interface ReceitaEstabelecimentoRecord {
  cnpj: string;
  cnpjBasico: string;
  nomeFantasia: string | null;
  normalizedName: string;
  cnaePrincipal: string;
  situacaoCadastral: string;
  dataSituacao: Date | null;
  logradouro: string | null;
  numero: string | null;
  complemento: string | null;
  bairro: string | null;
  municipioCodigo: string | null;
  uf: string;
  cep: string | null;
  telefone1: string | null;
  telefone2: string | null;
  email: string | null;
}

/** Divide uma linha CSV com `;` respeitando aspas duplas. */
export function splitCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"') {
      if (inQuotes && line[index + 1] === '"') {
        current += '"';
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ";" && !inQuotes) {
      fields.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  fields.push(current);
  return fields;
}

function clean(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : null;
}

export function normalizeName(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Junta DDD + número no formato usável pelo CRM. Descarta lixo. */
export function assemblePhone(ddd: string | null, phone: string | null): string | null {
  const dddDigits = (ddd ?? "").replace(/\D/g, "");
  const phoneDigits = (phone ?? "").replace(/\D/g, "");
  if (dddDigits.length !== 2 || phoneDigits.length < 8 || phoneDigits.length > 9) return null;
  // Números claramente inválidos que aparecem na base.
  if (/^0+$/.test(phoneDigits)) return null;
  return `(${dddDigits}) ${phoneDigits.slice(0, phoneDigits.length - 4)}-${phoneDigits.slice(-4)}`;
}

/** AAAAMMDD → Date. A Receita usa "0" e "00000000" para "sem data". */
export function parseReceitaDate(value: string | null): Date | null {
  const digits = (value ?? "").replace(/\D/g, "");
  if (digits.length !== 8 || digits === "00000000") return null;
  const year = Number(digits.slice(0, 4));
  const month = Number(digits.slice(4, 6));
  const day = Number(digits.slice(6, 8));
  if (year < 1900 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  return Number.isNaN(date.getTime()) ? null : date;
}

function sanitizeEmail(value: string | null): string | null {
  if (!value) return null;
  const email = value.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? email : null;
}

export interface EstabelecimentoFilter {
  /** Só estes CNAEs entram (o recorte prospectável do Brasil inteiro). */
  cnaes: Set<string>;
  /** Padrão: apenas empresas ATIVAS. */
  situacao?: string;
}

/**
 * Converte uma linha de ESTABELECIMENTOS num registro — ou `null` se ela não
 * passa no recorte. O filtro roda AQUI, durante o stream, e é o que impede que
 * ~60M de linhas entrem no Postgres.
 */
export function parseEstabelecimento(
  line: string,
  filter: EstabelecimentoFilter
): ReceitaEstabelecimentoRecord | null {
  const fields = splitCsvLine(line);
  if (fields.length < 28) return null;

  const cnae = clean(fields[EST.CNAE_PRINCIPAL])?.padStart(7, "0");
  if (!cnae || !filter.cnaes.has(cnae)) return null;

  const situacao = clean(fields[EST.SITUACAO_CADASTRAL]) ?? "";
  if (situacao !== (filter.situacao ?? SITUACAO_ATIVA)) return null;

  const basico = clean(fields[EST.CNPJ_BASICO]);
  const ordem = clean(fields[EST.CNPJ_ORDEM]);
  const dv = clean(fields[EST.CNPJ_DV]);
  if (!basico || !ordem || !dv) return null;

  const cnpj = `${basico.padStart(8, "0")}${ordem.padStart(4, "0")}${dv.padStart(2, "0")}`;
  if (cnpj.length !== 14) return null;

  const uf = clean(fields[EST.UF]);
  if (!uf || uf.length !== 2) return null;

  const nomeFantasia = clean(fields[EST.NOME_FANTASIA]);
  const tipo = clean(fields[EST.TIPO_LOGRADOURO]);
  const rua = clean(fields[EST.LOGRADOURO]);
  const logradouro = [tipo, rua].filter(Boolean).join(" ") || null;

  return {
    cnpj,
    cnpjBasico: basico.padStart(8, "0"),
    nomeFantasia,
    // Preenchido de verdade na 2ª passada (razão social). O nome fantasia é o
    // melhor que temos até lá.
    normalizedName: nomeFantasia ? normalizeName(nomeFantasia) : "",
    cnaePrincipal: cnae,
    situacaoCadastral: situacao,
    dataSituacao: parseReceitaDate(clean(fields[EST.DATA_SITUACAO])),
    logradouro,
    numero: clean(fields[EST.NUMERO]),
    complemento: clean(fields[EST.COMPLEMENTO]),
    bairro: clean(fields[EST.BAIRRO]),
    municipioCodigo: clean(fields[EST.MUNICIPIO_CODIGO]),
    uf,
    cep: clean(fields[EST.CEP])?.replace(/\D/g, "").slice(0, 8) || null,
    telefone1: assemblePhone(clean(fields[EST.DDD_1]), clean(fields[EST.TELEFONE_1])),
    telefone2: assemblePhone(clean(fields[EST.DDD_2]), clean(fields[EST.TELEFONE_2])),
    email: sanitizeEmail(clean(fields[EST.EMAIL]))
  };
}

/** Linha de EMPRESAS → razão social (2ª passada). */
export function parseEmpresa(
  line: string
): { cnpjBasico: string; razaoSocial: string } | null {
  const fields = splitCsvLine(line);
  const basico = clean(fields[EMP.CNPJ_BASICO]);
  const razao = clean(fields[EMP.RAZAO_SOCIAL]);
  if (!basico || !razao) return null;
  return { cnpjBasico: basico.padStart(8, "0"), razaoSocial: razao };
}

/** Linha de MUNICIPIOS → código, nome. */
export function parseMunicipio(
  line: string
): { codigo: string; nome: string } | null {
  const fields = splitCsvLine(line);
  const codigo = clean(fields[0]);
  const nome = clean(fields[1]);
  if (!codigo || !nome) return null;
  return { codigo, nome };
}

/**
 * Linha de CNAES → código, descrição.
 *
 * Esta é a tabela OFICIAL. Escolher CNAE de memória é perigoso: um código
 * errado não gera erro, gera ZERO resultado — e você só descobre depois de
 * concluir que "não existe barbearia na minha cidade".
 */
export function parseCnae(line: string): { codigo: string; descricao: string } | null {
  const fields = splitCsvLine(line);
  const codigo = clean(fields[0])?.replace(/\D/g, "");
  const descricao = clean(fields[1]);
  if (!codigo || !descricao || codigo.length !== 7) return null;
  return { codigo, descricao };
}

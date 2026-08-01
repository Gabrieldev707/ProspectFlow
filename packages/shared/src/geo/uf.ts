/**
 * Resolução de UF a partir do que a pessoa realmente digita.
 *
 * O provider da Receita fazia `state.trim().toUpperCase().slice(0, 2)`. Como o
 * campo do Radar tinha placeholder "São Paulo", quem seguia a instrução da tela
 * produzia "SÃ" — sigla que não existe — e a busca voltava vazia sem erro.
 *
 * Aqui a sigla e o nome por extenso levam ao mesmo lugar, com ou sem acento.
 */

const UF_POR_NOME: Record<string, string> = {
  acre: "AC",
  alagoas: "AL",
  amapa: "AP",
  amazonas: "AM",
  bahia: "BA",
  ceara: "CE",
  "distrito federal": "DF",
  "espirito santo": "ES",
  goias: "GO",
  maranhao: "MA",
  "mato grosso": "MT",
  "mato grosso do sul": "MS",
  "minas gerais": "MG",
  para: "PA",
  paraiba: "PB",
  parana: "PR",
  pernambuco: "PE",
  piaui: "PI",
  "rio de janeiro": "RJ",
  "rio grande do norte": "RN",
  "rio grande do sul": "RS",
  rondonia: "RO",
  roraima: "RR",
  "santa catarina": "SC",
  "sao paulo": "SP",
  sergipe: "SE",
  tocantins: "TO"
};

const SIGLAS = new Set(Object.values(UF_POR_NOME));

function normalizar(value: string): string {
  return value
    .trim()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/**
 * Devolve a sigla da UF a partir da sigla ou do nome por extenso.
 * `null` quando não reconhece — melhor recusar do que chutar "SÃ".
 */
export function resolveUF(input: string | null | undefined): string | null {
  if (!input) return null;
  const limpo = normalizar(input);
  if (!limpo) return null;

  const porNome = UF_POR_NOME[limpo];
  if (porNome) return porNome;

  // Sigla só é aceita se for exatamente 2 letras E existir de verdade. Cortar
  // os 2 primeiros caracteres de um nome qualquer foi o que criou "SÃ".
  const sigla = limpo.toUpperCase();
  return sigla.length === 2 && SIGLAS.has(sigla) ? sigla : null;
}

export const UFS_VALIDAS = SIGLAS;

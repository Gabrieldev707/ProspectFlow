/**
 * Os alvos da varredura nacional: quais ramos, em quais cidades.
 *
 * Fica em arquivo próprio porque a lista foi ESCOLHIDA, não improvisada, e
 * quem for mexer precisa ver o critério antes de acrescentar uma linha.
 *
 * OS RAMOS saíram de `analisar-crescimento.ts` cruzado com uma segunda
 * pergunta: o negócio compra site? Crescimento sozinho traria açougue,
 * hortifruti e bebidas — que crescem bem e têm ticket incompatível com o
 * esforço de venda. Ficaram os que crescem ACIMA do varejo do próprio estado
 * E vendem algo visual ou de ticket alto.
 *
 * `fotografia` encabeça a lista de propósito: é o ramo com maior índice de
 * crescimento (2x a 4,4x o mercado em 12 estados) e o que mais precisa do que
 * o operador vende — são fotógrafos e videomakers abrindo CNPJ, gente que vive
 * de Instagram e não tem portfólio próprio.
 *
 * AS CIDADES são as de maior massa nos ramos escolhidos, fora das capitais,
 * mais as capitais das regiões que ficariam sem representação. A lista antiga
 * vinha das cidades que o operador lembrava de cabeça — e memória não conhece
 * Urubici/SC, que rendeu 49 leads qualificados sem ninguém ter pensado nela.
 */

export interface CidadeAlvo {
  city: string;
  state: string;
}

/** Sem acento e em caixa alta: é assim que a Receita grava o município. */
export const CIDADES_ALVO: CidadeAlvo[] = [
  { city: "CAMPINAS", state: "SP" },
  { city: "RIBEIRAO PRETO", state: "SP" },
  { city: "SAO JOSE DO RIO PRETO", state: "SP" },
  { city: "SOROCABA", state: "SP" },
  { city: "UBERLANDIA", state: "MG" },
  { city: "JUIZ DE FORA", state: "MG" },
  { city: "MARINGA", state: "PR" },
  { city: "LONDRINA", state: "PR" },
  { city: "JOINVILLE", state: "SC" },
  { city: "ITAJAI", state: "SC" },
  { city: "FLORIANOPOLIS", state: "SC" },
  { city: "CAXIAS DO SUL", state: "RS" },
  { city: "VILA VELHA", state: "ES" },
  { city: "NITEROI", state: "RJ" },
  { city: "FEIRA DE SANTANA", state: "BA" },
  { city: "APARECIDA DE GOIANIA", state: "GO" },
  { city: "JOAO PESSOA", state: "PB" },
  { city: "CAMPINA GRANDE", state: "PB" },
  { city: "NATAL", state: "RN" },
  { city: "FORTALEZA", state: "CE" },
  { city: "RECIFE", state: "PE" },
  { city: "MANAUS", state: "AM" },
  { city: "BELEM", state: "PA" },
  { city: "CUIABA", state: "MT" },
  { city: "CAMPO GRANDE", state: "MS" }
];

/** Ordem = prioridade. O primeiro é o de maior retorno esperado. */
export const NICHOS_ALVO: string[] = [
  "fotografia",
  "artigos fotograficos e para filmagem",
  "joalheria",
  "artigos esportivos",
  "artigos medicos e ortopedicos",
  "relojoaria",
  "objetos de arte",
  "equipamentos para escritorio",
  "artigos de iluminacao",
  "colchoaria"
];

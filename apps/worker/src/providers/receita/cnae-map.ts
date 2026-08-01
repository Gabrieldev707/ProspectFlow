/**
 * Mapa nicho (texto livre, pt-BR) → CNAE oficial.
 *
 * Isto substitui o matching por palavra-chave contra a taxonomia do Geoapify,
 * que era frágil por natureza: "barbearia" chegou a casar com `catering.bar`
 * porque "bar" é prefixo de "barbearia".
 *
 * CNAE é código numérico oficial da Receita. Não existe substring, não existe
 * palpite, não existe ambiguidade: 9602-5/01 é cabeleireiro/barbearia e ponto.
 *
 * Formato armazenado: 7 dígitos, sem pontuação (9602501), como vem no CSV.
 */

import { CNAE_CATALOG } from "./cnae-catalog.generated.js";

export interface CnaeGroup {
  /** Rótulo exibido ao usuário. */
  label: string;
  /** Termos que o usuário pode digitar. */
  keywords: string[];
  /** CNAEs oficiais (7 dígitos, sem máscara). */
  cnaes: string[];
}

export const CNAE_GROUPS: CnaeGroup[] = [
  {
    label: "Barbearia e cabeleireiro",
    keywords: ["barbearia", "barbeiro", "cabeleireiro", "salao de beleza", "salao"],
    cnaes: ["9602501"]
  },
  {
    label: "Estética e cuidados com a beleza",
    keywords: ["estetica", "beleza", "manicure", "depilacao", "sobrancelha", "spa"],
    cnaes: ["9602502"]
  },
  {
    label: "Odontologia",
    keywords: ["odontologia", "odonto", "dentista", "implante", "ortodontia"],
    cnaes: ["8630504"]
  },
  {
    label: "Fisioterapia",
    keywords: ["fisioterapia", "fisioterapeuta", "rpg"],
    cnaes: ["8650004"]
  },
  {
    label: "Clínica médica",
    keywords: ["clinica", "clinica medica", "consultorio medico", "ambulatorio"],
    cnaes: ["8630503", "8610101", "8630506"]
  },
  {
    label: "Psicologia",
    keywords: ["psicologia", "psicologo", "terapia", "psicanalise"],
    cnaes: ["8650003"]
  },
  {
    label: "Nutrição",
    keywords: ["nutricao", "nutricionista"],
    cnaes: ["8650002"]
  },
  {
    label: "Academia e atividade física",
    keywords: ["academia", "fitness", "crossfit", "pilates", "musculacao"],
    cnaes: ["9313100"]
  },
  {
    label: "Restaurante e alimentação",
    keywords: ["restaurante", "lanchonete", "pizzaria", "hamburgueria", "comida"],
    cnaes: ["5611201", "5611203", "5611204"]
  },
  {
    label: "Padaria e confeitaria",
    keywords: ["padaria", "confeitaria", "doceria", "cafeteria"],
    cnaes: ["4721102", "5611205"]
  },
  {
    label: "Advocacia",
    keywords: ["advocacia", "advogado", "juridico", "escritorio de advocacia"],
    cnaes: ["6911701"]
  },
  {
    label: "Contabilidade",
    keywords: ["contabilidade", "contador", "escritorio contabil"],
    cnaes: ["6920601", "6920602"]
  },
  {
    label: "Imobiliária",
    keywords: ["imobiliaria", "imoveis", "corretor de imoveis"],
    cnaes: ["6821801", "6821802"]
  },
  {
    label: "Arquitetura e engenharia",
    keywords: ["arquitetura", "arquiteto", "engenharia", "projeto"],
    cnaes: ["7111100", "7112000"]
  },
  {
    label: "Pet shop e veterinária",
    keywords: ["petshop", "pet shop", "pet", "veterinaria", "veterinario", "banho e tosa"],
    cnaes: ["4789004", "7500100"]
  },
  {
    label: "Ótica",
    keywords: ["otica", "oculos", "optica"],
    cnaes: ["4774100"]
  },
  {
    label: "Oficina e autopeças",
    keywords: ["oficina", "mecanica", "autopecas", "auto center", "funilaria"],
    cnaes: ["4520001", "4530703"]
  },

  // ---------------------------------------------------------------------------
  // Segmentos adicionados após validação na tabela OFICIAL da Receita
  // (`pnpm cnae:search`). Nenhum destes código foi digitado de memória — CNAE
  // errado não gera erro, gera ZERO resultado, e o operador concluiria que
  // "não existe tatuador na cidade" quando o problema era o código.
  // ---------------------------------------------------------------------------
  {
    // Negócio visual, vive de Instagram, quase nenhum tem site — e agendamento
    // é dor real. Um dos melhores alvos do catálogo.
    label: "Estúdio de tatuagem",
    keywords: ["tatuagem", "tatuador", "tattoo", "piercing"],
    cnaes: ["9609206"]
  },
  {
    // O CORRETOR (PME local), não a seguradora. Ticket alto, precisa de site
    // institucional e captação de lead.
    label: "Corretor de seguros",
    keywords: ["seguros", "corretor de seguros", "seguro"],
    cnaes: ["6622300", "6621501"]
  },
  {
    // Ticket alto e precisa de SISTEMA DE RESERVA — não é landing page.
    label: "Hotel e pousada",
    keywords: ["hotel", "hoteis", "pousada", "hospedagem", "pensao"],
    cnaes: ["5510801", "5510802", "5590603", "5590699"]
  },
  {
    // A Receita grafa "bufê" — por isso o termo do usuário precisa mapear aqui.
    label: "Buffet e eventos",
    keywords: ["buffet", "bufe", "eventos", "festas", "recepcoes", "cerimonial"],
    cnaes: ["5620102", "8230001", "8230002"]
  },
  {
    label: "Escola, curso e idiomas",
    keywords: ["escola", "curso", "idiomas", "treinamento", "ensino", "educacao"],
    cnaes: ["8593700", "8599603", "8599604"]
  },
  {
    label: "Loja de roupas",
    keywords: ["roupa", "roupas", "vestuario", "moda", "boutique", "loja de roupas"],
    cnaes: ["4781400"]
  },
  {
    label: "Loja de móveis",
    keywords: ["moveis", "moveleria", "marcenaria", "decoracao"],
    cnaes: ["4754701"]
  },
  {
    label: "Fotografia",
    keywords: ["fotografo", "fotografia", "estudio fotografico"],
    cnaes: ["7420001", "7420004"]
  }
];

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim();
}

/**
 * Casa por palavra inteira/prefixo dentro dos termos do grupo. Diferente do
 * matching do Geoapify, um erro aqui não gera resultado errado — gera
 * resultado VAZIO, que é honesto e visível.
 */
export function mapNicheToCnaes(niche: string, keywords: string[] = []): string[] {
  const haystack = normalize([niche, ...keywords].join(" "));
  if (!haystack) return [];

  const matched = new Set<string>();
  for (const group of CNAE_GROUPS) {
    const hit = group.keywords.some((keyword) => {
      const term = normalize(keyword);
      return new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(haystack);
    });
    if (hit) {
      for (const cnae of group.cnaes) matched.add(cnae);
    }
  }
  if (matched.size > 0) return [...matched];

  /**
   * Nenhum grupo curado conhece este termo. Antes disso significava ZERO
   * resultado — não porque a Receita não tenha o ramo, mas porque ninguém
   * digitou a palavra em `CNAE_GROUPS`. "Papelaria", "material de construção"
   * e "ótica" existem na base e devolviam vazio.
   *
   * O catálogo oficial entra só AQUI, depois dos curados, e nunca junto: a
   * descrição da Receita é mais ampla e casaria "bar" dentro de "barbearia",
   * que é exatamente o erro que os grupos curados existem para evitar.
   */
  return matchByOfficialDescription(haystack);
}

/**
 * Casa o termo do operador contra a descrição OFICIAL do CNAE.
 *
 * Exige que TODAS as palavras significativas do termo apareçam na descrição —
 * "loja de brinquedos" não pode casar com qualquer descrição que contenha só
 * "loja". Palavras de ligação são ignoradas porque não distinguem nada.
 */
const PALAVRAS_VAZIAS = new Set([
  "de", "da", "do", "das", "dos", "e", "em", "para", "com", "a", "o", "as", "os", "loja", "lojas"
]);

function matchByOfficialDescription(haystack: string): string[] {
  const termos = haystack
    .split(/\s+/)
    .filter((palavra) => palavra.length >= 3 && !PALAVRAS_VAZIAS.has(palavra));
  if (termos.length === 0) return [];

  const matched: string[] = [];
  for (const [codigo, descricao] of CNAE_CATALOG) {
    const alvo = normalize(descricao);
    if (termos.every((termo) => alvo.includes(termo))) matched.push(codigo);
  }
  return matched;
}

/** Todos os CNAEs que o ingestor deve carregar (o recorte do Brasil inteiro). */
export function allProspectableCnaes(): string[] {
  return [...new Set(CNAE_GROUPS.flatMap((group) => group.cnaes))];
}

export function labelForCnae(cnae: string): string | null {
  const curado = CNAE_GROUPS.find((group) => group.cnaes.includes(cnae))?.label;
  if (curado) return curado;
  // Sem rótulo curado, a descrição oficial é melhor do que `null` — que
  // aparecia na tela como "Segmento não identificado" para um CNAE que a
  // Receita descreve com todas as letras.
  return CNAE_CATALOG.get(cnae) ?? null;
}

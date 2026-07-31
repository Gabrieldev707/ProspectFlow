/**
 * Central map between internal niches (pt-BR, free text) and Geoapify
 * category ids (https://apidocs.geoapify.com/docs/places/#categories).
 *
 * Only categories confirmed in the Geoapify taxonomy are used; when a niche
 * has no confident specific category, a broader parent category is used —
 * a too-broad-but-valid query beats a 400 from an invented category id.
 *
 * Keyword matching is word-aware, never a raw substring scan:
 *   - "bar"    → matches the whole word "bar" only.
 *   - "odont*" → matches any word starting with "odont" (odontologia, ...).
 *
 * The distinction is what keeps "barbearia" out of `catering.bar` ("bar" is a
 * prefix of "barbearia"), and "espaço" out of the spa rule.
 */

interface CategoryRule {
  keywords: string[];
  categories: string[];
}

const RULES: CategoryRule[] = [
  {
    keywords: ["dentista*", "odont*", "implante*", "ortodont*"],
    categories: ["healthcare.dentist"]
  },
  {
    keywords: ["farmacia*", "drogaria*"],
    categories: ["healthcare.pharmacy"]
  },
  {
    keywords: [
      "clinica*", "consultorio*", "medic*", "saude", "dermato*", "psicolog*",
      "fisioterap*", "nutricion*", "laboratorio*"
    ],
    categories: ["healthcare.clinic_or_praxis", "healthcare"]
  },
  {
    keywords: [
      "estetica*", "salao", "saloes", "barbearia*", "barbeiro*", "beleza",
      "cabele*", "manicure*", "spa", "depilacao", "sobrancelha*"
    ],
    categories: ["service.beauty"]
  },
  {
    keywords: ["academia*", "fitness", "crossfit", "pilates", "musculacao"],
    categories: ["sport.fitness"]
  },
  {
    keywords: [
      "restaurante*", "pizzaria*", "lanchonete*", "hamburgueria*",
      "churrascaria*", "comida*", "gastronomia", "sushi"
    ],
    categories: ["catering.restaurant", "catering.fast_food"]
  },
  {
    keywords: ["cafeteria*", "cafe", "cafes", "padaria*", "confeitaria*", "doceria*"],
    categories: ["catering.cafe"]
  },
  {
    keywords: ["bar", "bares", "pub", "pubs", "cervejaria*"],
    categories: ["catering.bar", "catering.pub"]
  },
  {
    keywords: ["supermercado*", "mercado*", "mercearia*", "hortifruti", "atacado"],
    categories: ["commercial.supermarket"]
  },
  {
    keywords: ["moveis", "moveleria*", "colchoes", "estofado*"],
    categories: ["commercial.furniture_and_interior"]
  },
  {
    keywords: ["iluminacao", "decoracao", "revestimento*", "acabamento*"],
    categories: ["commercial.furniture_and_interior", "commercial"]
  },
  {
    keywords: ["moda", "roupa*", "boutique*", "vestuario", "calcado*"],
    categories: ["commercial.clothing"]
  },
  {
    keywords: ["petshop*", "pet shop", "veterinari*", "banho e tosa"],
    categories: ["pet"]
  },
  {
    keywords: [
      "escola*", "colegio*", "curso*", "educacao", "faculdade*", "idioma*",
      "crech*"
    ],
    categories: ["education"]
  },
  {
    keywords: ["hotel*", "pousada*", "hostel*", "hospedagem"],
    categories: ["accommodation"]
  },
  {
    keywords: [
      "imobiliaria*", "imovel", "imoveis", "corretor*", "construtora*",
      "loteamento*", "incorporadora*", "advocacia", "advogado*", "juridic*",
      "contabil*", "contabilidade", "arquitet*", "engenharia", "seguro*",
      "consultoria*", "agencia*", "energia solar", "escritorio*"
    ],
    categories: ["office"]
  }
];

/**
 * Broad-but-bounded fallback for unmapped niches: commercial groups where
 * local businesses live. Never the whole map.
 */
export const DEFAULT_GEOAPIFY_CATEGORIES = [
  "commercial",
  "office",
  "service",
  "catering",
  "healthcare",
  "education"
];

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * `keyword*` matches a word prefix (stem); a bare `keyword` must match the
 * whole word. Both are anchored on word boundaries, so no keyword can ever
 * match in the middle of an unrelated word.
 */
function matchesKeyword(haystack: string, keyword: string): boolean {
  const isStem = keyword.endsWith("*");
  const term = escapeRegExp(normalize(isStem ? keyword.slice(0, -1) : keyword));
  const pattern = isStem ? `\\b${term}` : `\\b${term}\\b`;
  return new RegExp(pattern).test(haystack);
}

export function mapNicheToGeoapifyCategories(
  niche: string,
  keywords: string[] = []
): string[] {
  const haystack = normalize([niche, ...keywords].join(" "));
  const matched = new Set<string>();

  for (const rule of RULES) {
    if (rule.keywords.some((keyword) => matchesKeyword(haystack, keyword))) {
      for (const category of rule.categories) {
        matched.add(category);
      }
    }
  }

  return matched.size > 0 ? [...matched] : [...DEFAULT_GEOAPIFY_CATEGORIES];
}

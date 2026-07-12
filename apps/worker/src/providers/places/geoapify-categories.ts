/**
 * Central map between internal niches (pt-BR, free text) and Geoapify
 * category ids (https://apidocs.geoapify.com/docs/places/#categories).
 *
 * Only categories confirmed in the Geoapify taxonomy are used; when a niche
 * has no confident specific category, a broader parent category is used —
 * a too-broad-but-valid query beats a 400 from an invented category id.
 */

interface CategoryRule {
  keywords: string[];
  categories: string[];
}

const RULES: CategoryRule[] = [
  {
    keywords: ["dentista", "odont", "implante", "ortodont"],
    categories: ["healthcare.dentist"]
  },
  {
    keywords: ["farmacia", "drogaria"],
    categories: ["healthcare.pharmacy"]
  },
  {
    keywords: [
      "clinica", "consultorio", "medic", "saude", "dermato", "psicolog",
      "fisioterap", "nutricion", "laboratorio"
    ],
    categories: ["healthcare.clinic_or_praxis", "healthcare"]
  },
  {
    keywords: [
      "estetica", "salao", "barbearia", "beleza", "cabele", "manicure",
      "spa", "depilacao", "sobrancelha"
    ],
    categories: ["service.beauty"]
  },
  {
    keywords: ["academia", "fitness", "crossfit", "pilates", "musculacao"],
    categories: ["sport.fitness"]
  },
  {
    keywords: [
      "restaurante", "pizzaria", "lanchonete", "hamburgueria", "churrascaria",
    "comida", "gastronomia", "sushi"
    ],
    categories: ["catering.restaurant", "catering.fast_food"]
  },
  {
    keywords: ["cafeteria", "cafe", "padaria", "confeitaria", "doceria"],
    categories: ["catering.cafe"]
  },
  {
    keywords: ["bar", "pub", "cervejaria"],
    categories: ["catering.bar", "catering.pub"]
  },
  {
    keywords: ["supermercado", "mercado", "mercearia", "hortifruti", "atacado"],
    categories: ["commercial.supermarket"]
  },
  {
    keywords: ["moveis", "moveleria", "colchoes", "estofados"],
    categories: ["commercial.furniture_and_interior"]
  },
  {
    keywords: ["iluminacao", "decoracao", "revestimento", "acabamento"],
    categories: ["commercial.furniture_and_interior", "commercial"]
  },
  {
    keywords: ["moda", "roupa", "boutique", "vestuario", "calcados", "loja de roupas"],
    categories: ["commercial.clothing"]
  },
  {
    keywords: ["petshop", "pet shop", "veterinari", "banho e tosa"],
    categories: ["pet"]
  },
  {
    keywords: ["escola", "colegio", "curso", "educacao", "faculdade", "idioma", "crech"],
    categories: ["education"]
  },
  {
    keywords: ["hotel", "pousada", "hostel", "hospedagem"],
    categories: ["accommodation"]
  },
  {
    keywords: [
      "imobiliaria", "imoveis", "corretor", "construtora", "loteamento",
      "incorporadora", "advocacia", "advogado", "juridic", "contabil",
      "arquitet", "engenharia", "seguros", "consultoria", "agencia",
      "energia solar", "escritorio"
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

export function mapNicheToGeoapifyCategories(
  niche: string,
  keywords: string[] = []
): string[] {
  const haystack = normalize([niche, ...keywords].join(" "));
  const matched = new Set<string>();

  for (const rule of RULES) {
    if (rule.keywords.some((keyword) => haystack.includes(normalize(keyword)))) {
      for (const category of rule.categories) {
        matched.add(category);
      }
    }
  }

  return matched.size > 0 ? [...matched] : [...DEFAULT_GEOAPIFY_CATEGORIES];
}

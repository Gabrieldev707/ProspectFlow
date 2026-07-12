import {
  ConfidenceLevel,
  RecommendedService,
  type ConfidenceLevel as ConfidenceLevelValue
} from "../enums.js";

export interface RecommendationInput {
  category: string | null;
  subCategory?: string | null;
  niche: string | null;
  name: string;
  reviewsCount: number | null;
  hasWebsite: boolean;
  websiteIsDown: boolean;
  websiteIsOutdated: boolean;
  websiteSeoScore: number | null;
  hasInstagram: boolean;
}

export interface ServiceRecommendationResult {
  primaryService: RecommendedService;
  alternatives: RecommendedService[];
  confidence: ConfidenceLevelValue;
  reasons: string[];
  missingInformation: string[];
  estimatedTicketMin: number;
  estimatedTicketMax: number;
}

export type RecommendationResult = ServiceRecommendationResult;

interface VerticalRule {
  service: RecommendedService;
  keywords: string[];
  reason: string;
  ticket: [number, number];
  minimumMatches?: number;
}

export class ServiceRecommendationEngine {
  private readonly verticalRules: VerticalRule[] = [
    {
      service: RecommendedService.BOOKING_SYSTEM,
      keywords: [
        "clinica", "consultorio", "dentista", "odont", "salao", "barbearia",
        "estetica", "fisioterap", "psicolog", "veterinari", "spa", "pilates"
      ],
      reason: "O segmento trabalha com atendimentos que normalmente dependem de horário marcado",
      ticket: [4000, 15000]
    },
    {
      service: RecommendedService.REAL_ESTATE_SYSTEM,
      keywords: [
        "imobiliaria", "imoveis", "corretor", "construtora", "loteamento",
        "incorporadora"
      ],
      reason: "O segmento precisa apresentar e organizar uma carteira de imóveis",
      ticket: [8000, 30000]
    },
    {
      service: RecommendedService.CATALOG,
      keywords: [
        "moveis", "iluminacao", "revestimento", "decoracao", "boutique",
        "distribuidor", "atacado", "presentes", "utilidades"
      ],
      reason: "Os produtos são visualmente importantes e se beneficiam de um catálogo pesquisável",
      ticket: [3000, 12000]
    },
    {
      service: RecommendedService.CRM,
      keywords: [
        "energia solar", "seguros", "seguradora", "corretora de seguros",
        "curso", "faculdade"
      ],
      reason: "O segmento costuma trabalhar com volume recorrente de leads e acompanhamento comercial",
      ticket: [6000, 25000]
    },
    {
      service: RecommendedService.CUSTOM_SYSTEM,
      keywords: [
        "industria", "logistica", "transportadora", "distribuicao", "cooperativa",
        "atacarejo", "operacao", "frota"
      ],
      reason: "Há múltiplos sinais de uma operação com processos específicos",
      ticket: [15000, 60000],
      minimumMatches: 2
    }
  ];

  recommend(input: RecommendationInput): ServiceRecommendationResult {
    const haystack = this.normalize(
      [input.category, input.subCategory, input.niche, input.name]
        .filter(Boolean)
        .join(" ")
    );
    const missingInformation = this.missingInformation(input);
    const websiteAlternative = this.websiteAlternative(input);

    for (const rule of this.verticalRules) {
      const matches = rule.keywords.filter((keyword) =>
        haystack.includes(this.normalize(keyword))
      );
      if (matches.length === 0) continue;

      if (matches.length < (rule.minimumMatches ?? 1)) {
        return {
          primaryService: RecommendedService.UNKNOWN,
          alternatives: [rule.service, websiteAlternative].filter(
            (service, index, values) =>
              service !== RecommendedService.UNKNOWN && values.indexOf(service) === index
          ),
          confidence: ConfidenceLevel.LOW,
          reasons: [
            `Existe um sinal de possível aderência a ${this.serviceName(rule.service)}, mas é necessário levantar o processo atual`
          ],
          missingInformation: [...new Set([...missingInformation, "processos internos"])],
          estimatedTicketMin: 0,
          estimatedTicketMax: 0
        };
      }

      const alternatives = this.alternativesFor(rule.service, websiteAlternative);
      const confidence =
        matches.length >= 2 && missingInformation.length <= 2
          ? ConfidenceLevel.HIGH
          : ConfidenceLevel.MEDIUM;
      return {
        primaryService: rule.service,
        alternatives,
        confidence,
        reasons: [
          rule.reason,
          `Sinais encontrados: ${matches.slice(0, 3).join(", ")}`,
          ...this.websiteReasons(input)
        ],
        missingInformation,
        estimatedTicketMin: rule.ticket[0],
        estimatedTicketMax: rule.ticket[1]
      };
    }

    return this.recommendByWebsiteState(input, missingInformation);
  }

  private recommendByWebsiteState(
    input: RecommendationInput,
    missingInformation: string[]
  ): ServiceRecommendationResult {
    const consolidated = (input.reviewsCount ?? 0) >= 100;

    if (!input.hasWebsite) {
      if (consolidated) {
        return {
          primaryService: RecommendedService.INSTITUTIONAL_WEBSITE,
          alternatives: [RecommendedService.LANDING_PAGE, RecommendedService.CATALOG],
          confidence: input.category ? ConfidenceLevel.HIGH : ConfidenceLevel.MEDIUM,
          reasons: [
            "Empresa consolidada sem site encontrado nas fontes consultadas",
            "A reputação local indica necessidade de autoridade digital"
          ],
          missingInformation,
          estimatedTicketMin: 4000,
          estimatedTicketMax: 15000
        };
      }
      return {
        primaryService: RecommendedService.LANDING_PAGE,
        alternatives: [RecommendedService.INSTITUTIONAL_WEBSITE, RecommendedService.SOCIAL_MEDIA_PAGE],
        confidence: input.category ? ConfidenceLevel.MEDIUM : ConfidenceLevel.LOW,
        reasons: [
          "Nenhum site encontrado nas fontes consultadas",
          "Uma página objetiva pode apresentar o negócio e facilitar o contato"
        ],
        missingInformation,
        estimatedTicketMin: 1500,
        estimatedTicketMax: 5000
      };
    }

    if (input.websiteIsDown || input.websiteIsOutdated) {
      return {
        primaryService: RecommendedService.WEBSITE_REDESIGN,
        alternatives: [RecommendedService.INSTITUTIONAL_WEBSITE, RecommendedService.SEO],
        confidence: ConfidenceLevel.HIGH,
        reasons: [
          input.websiteIsDown ? "Site fora do ar" : "Site desatualizado",
          "O estado atual do site compromete a credibilidade do negócio"
        ],
        missingInformation,
        estimatedTicketMin: 3000,
        estimatedTicketMax: 12000
      };
    }

    if (input.websiteSeoScore !== null && input.websiteSeoScore < 40) {
      return {
        primaryService: RecommendedService.SEO,
        alternatives: [RecommendedService.WEBSITE_REDESIGN, RecommendedService.LANDING_PAGE],
        confidence: ConfidenceLevel.HIGH,
        reasons: [
          `SEO técnico abaixo do esperado (${input.websiteSeoScore}/100)`,
          "O site existe, mas tem baixa capacidade de descoberta orgânica"
        ],
        missingInformation,
        estimatedTicketMin: 1500,
        estimatedTicketMax: 6000
      };
    }

    return {
      primaryService: RecommendedService.UNKNOWN,
      alternatives: [RecommendedService.SEO, RecommendedService.WEBSITE_REDESIGN],
      confidence: ConfidenceLevel.LOW,
      reasons: ["Os sinais disponíveis não sustentam uma recomendação específica"],
      missingInformation: [...new Set([...missingInformation, "necessidade comercial prioritária"])],
      estimatedTicketMin: 0,
      estimatedTicketMax: 0
    };
  }

  private missingInformation(input: RecommendationInput): string[] {
    const missing: string[] = [];
    if (!input.category && !input.subCategory && !input.niche) missing.push("segmento");
    if (input.reviewsCount === null) missing.push("quantidade de avaliações");
    if (input.hasWebsite && input.websiteSeoScore === null && !input.websiteIsDown) {
      missing.push("análise técnica do site");
    }
    if (!input.hasInstagram) missing.push("Instagram");
    return missing;
  }

  private websiteAlternative(input: RecommendationInput): RecommendedService {
    if (!input.hasWebsite) {
      return (input.reviewsCount ?? 0) >= 100
        ? RecommendedService.INSTITUTIONAL_WEBSITE
        : RecommendedService.LANDING_PAGE;
    }
    if (input.websiteIsDown || input.websiteIsOutdated) {
      return RecommendedService.WEBSITE_REDESIGN;
    }
    if (input.websiteSeoScore !== null && input.websiteSeoScore < 40) {
      return RecommendedService.SEO;
    }
    return RecommendedService.UNKNOWN;
  }

  private alternativesFor(
    primary: RecommendedService,
    websiteAlternative: RecommendedService
  ): RecommendedService[] {
    const fallback = primary === RecommendedService.CATALOG
      ? RecommendedService.E_COMMERCE
      : RecommendedService.INSTITUTIONAL_WEBSITE;
    return [websiteAlternative, fallback]
      .filter((service) => service !== RecommendedService.UNKNOWN && service !== primary)
      .filter((service, index, values) => values.indexOf(service) === index);
  }

  private websiteReasons(input: RecommendationInput): string[] {
    if (!input.hasWebsite) return ["A empresa não possui site próprio"];
    if (input.websiteIsDown) return ["O site está fora do ar"];
    if (input.websiteIsOutdated) return ["O site apresenta sinais de desatualização"];
    return [];
  }

  private serviceName(service: RecommendedService): string {
    return service.toLowerCase().replaceAll("_", " ");
  }

  private normalize(value: string): string {
    return value
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  }
}

export const serviceRecommendationEngine = new ServiceRecommendationEngine();

import { RecommendedService } from "../enums.js";

export interface RecommendationInput {
  category: string | null;
  niche: string | null;
  name: string;
  reviewsCount: number | null;
  hasWebsite: boolean;
  websiteIsDown: boolean;
  websiteIsOutdated: boolean;
  websiteSeoScore: number | null;
  hasInstagram: boolean;
}

export interface RecommendationResult {
  service: RecommendedService;
  rationale: string;
  estimatedTicketMin: number;
  estimatedTicketMax: number;
}

interface VerticalRule {
  service: RecommendedService;
  keywords: string[];
  rationale: string;
  ticket: [number, number];
}

/**
 * ServiceRecommendationEngine — keyword-driven vertical matching first,
 * then website state decides between generic services (spec section 11).
 * Values are reference tickets in BRL for freelancers/small agencies.
 */
export class ServiceRecommendationEngine {
  private readonly verticalRules: VerticalRule[] = [
    {
      service: RecommendedService.BOOKING_SYSTEM,
      keywords: [
        "clinica", "clínica", "consultorio", "consultório", "dentista",
        "odont", "salao", "salão", "barbearia", "estetica", "estética",
        "psicolog", "fisioterap", "dermato", "nutricion", "veterinari",
        "spa", "medic", "médic", "saude", "saúde", "terapia", "pilates"
      ],
      rationale:
        "Negócios de atendimento com hora marcada perdem clientes sem agendamento online",
      ticket: [4000, 15000]
    },
    {
      service: RecommendedService.REAL_ESTATE_SYSTEM,
      keywords: [
        "imobiliaria", "imobiliária", "imoveis", "imóveis", "corretor",
        "construtora", "loteamento", "incorporadora", "aluguel de imó"
      ],
      rationale:
        "Imobiliárias precisam de portal com busca de imóveis e gestão de carteira",
      ticket: [8000, 30000]
    },
    {
      service: RecommendedService.CATALOG,
      keywords: [
        "moveis", "móveis", "iluminacao", "iluminação", "revestimento",
        "decoracao", "decoração", "moda", "boutique", "distribuidor",
        "atacado", "atacadista", "presentes", "utilidades", "restaurante",
        "pizzaria", "lanchonete", "hamburgueria", "cafeteria"
      ],
      rationale:
        "Negócios com muitos produtos ou itens de cardápio vendem mais com catálogo digital",
      ticket: [3000, 12000]
    },
    {
      service: RecommendedService.CRM,
      keywords: [
        "energia solar", "seguros", "seguradora", "consultoria", "escola",
        "curso", "educacao", "educação", "faculdade", "corretora de seguros"
      ],
      rationale:
        "Segmentos com alto volume de leads precisam organizar o funil comercial",
      ticket: [6000, 25000]
    },
    {
      service: RecommendedService.CUSTOM_SYSTEM,
      keywords: [
        "industria", "indústria", "logistica", "logística", "transportadora",
        "distribuicao", "distribuição", "cooperativa", "atacarejo"
      ],
      rationale:
        "Operações complexas com processos manuais se beneficiam de sistema sob medida",
      ticket: [15000, 60000]
    }
  ];

  recommend(input: RecommendationInput): RecommendationResult {
    const haystack = this.normalize(
      [input.category, input.niche, input.name].filter(Boolean).join(" ")
    );

    for (const rule of this.verticalRules) {
      if (rule.keywords.some((keyword) => haystack.includes(this.normalize(keyword)))) {
        return {
          service: rule.service,
          rationale: rule.rationale,
          estimatedTicketMin: rule.ticket[0],
          estimatedTicketMax: rule.ticket[1]
        };
      }
    }

    return this.recommendByWebsiteState(input);
  }

  private recommendByWebsiteState(input: RecommendationInput): RecommendationResult {
    const consolidated = (input.reviewsCount ?? 0) >= 50;

    if (!input.hasWebsite) {
      if (consolidated) {
        return {
          service: RecommendedService.INSTITUTIONAL_WEBSITE,
          rationale:
            "Empresa consolidada sem site próprio precisa de presença institucional para gerar autoridade",
          estimatedTicketMin: 4000,
          estimatedTicketMax: 15000
        };
      }
      return {
        service: RecommendedService.LANDING_PAGE,
        rationale:
          "Empresa pequena sem site: uma landing page apresenta o negócio e capta contatos rapidamente",
        estimatedTicketMin: 1500,
        estimatedTicketMax: 5000
      };
    }

    if (input.websiteIsDown || input.websiteIsOutdated) {
      return {
        service: RecommendedService.WEBSITE_REDESIGN,
        rationale:
          "O site atual está fora do ar ou desatualizado e compromete a credibilidade do negócio",
        estimatedTicketMin: 3000,
        estimatedTicketMax: 12000
      };
    }

    if (input.websiteSeoScore !== null && input.websiteSeoScore < 40) {
      return {
        service: RecommendedService.SEO,
        rationale:
          "O site existe mas tem SEO fraco; otimização pode gerar tráfego orgânico qualificado",
        estimatedTicketMin: 1500,
        estimatedTicketMax: 6000
      };
    }

    return {
      service: RecommendedService.UNKNOWN,
      rationale: "Presença digital adequada; avaliar necessidades específicas em conversa",
      estimatedTicketMin: 0,
      estimatedTicketMax: 0
    };
  }

  private normalize(value: string): string {
    // Strip combining diacritics after NFD decomposition (á -> a, ç -> c).
    return value
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "");
  }
}

export const serviceRecommendationEngine = new ServiceRecommendationEngine();
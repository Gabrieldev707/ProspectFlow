import {
  type Company,
  type Opportunity,
  type WebsiteAnalysis
} from "@prospectflow/database";
import { RecommendedService } from "@prospectflow/shared";
import { PRELIMINARY_SCOPE_WARNING } from "./scope-templates.js";

export const CONTENT_PROVIDER = "system";
export const CONTENT_MODEL = "templates-v1";

const SERVICE_LABELS: Record<RecommendedService, string> = {
  LANDING_PAGE: "landing page profissional",
  INSTITUTIONAL_WEBSITE: "site institucional",
  E_COMMERCE: "loja virtual",
  CATALOG: "catálogo digital",
  BOOKING_SYSTEM: "sistema de agendamento online",
  CRM: "CRM comercial",
  CUSTOM_SYSTEM: "sistema sob medida",
  REAL_ESTATE_SYSTEM: "portal imobiliário",
  CLINIC_SYSTEM: "sistema de gestão para clínicas",
  AUTOMATION: "automação de processos",
  SEO: "otimização de SEO",
  WEBSITE_REDESIGN: "modernização do site",
  SOCIAL_MEDIA_PAGE: "página de presença digital",
  UNKNOWN: "solução digital"
};

export interface ProposalContentContext {
  company: Company;
  opportunity: Opportunity | null;
  websiteAnalysis: WebsiteAnalysis | null;
  selectedService: RecommendedService;
}

export interface GeneratedProposalContent {
  executiveSummary: string;
  diagnosis: string;
  recommendedSolution: string;
  assumptions: string[];
  exclusions: string[];
  nextSteps: string[];
  terms: string;
}

function toStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

/**
 * Sinais que existem para o OPERADOR pontuar o lead e não dizem nada ao cliente.
 *
 * "Telefone disponível" é informação para o Radar decidir se dá para abordar.
 * Impressa numa proposta, vira uma frase sem sentido para quem a recebe — e
 * expõe o mecanismo interno da ferramenta.
 */
const INTERNAL_ONLY_SIGNALS = [
  /telefone dispon/i,
  /whatsapp dispon/i,
  /e-?mail dispon/i,
  /instagram dispon/i,
  /endere[çc]o (completo|dispon)/i,
  /empresa ativa/i,
  /neg[óo]cio (ativo|operacional)/i,
  /situa[çc][ãa]o cadastral/i,
  /dados de contato/i
];

function isClientFacingSignal(reason: string): boolean {
  return !INTERNAL_ONLY_SIGNALS.some((pattern) => pattern.test(reason));
}

/**
 * "Sistema" content engine (spec observation: no AI in this version).
 * Every sentence is derived from data stored in the database — nothing is
 * invented: no follower counts, no traffic, no revenue, no market shares.
 * Values are never mentioned here; pricing belongs to the pricing service
 * and to the user.
 */
export class ProposalContentService {
  generate(context: ProposalContentContext): GeneratedProposalContent {
    return {
      executiveSummary: this.executiveSummary(context),
      diagnosis: this.diagnosis(context),
      recommendedSolution: this.recommendedSolution(context),
      assumptions: this.assumptions(context),
      exclusions: this.exclusions(context),
      nextSteps: this.nextSteps(context),
      terms: this.terms()
    };
  }

  generateSection(
    context: ProposalContentContext,
    section: keyof GeneratedProposalContent
  ): GeneratedProposalContent[keyof GeneratedProposalContent] {
    return this.generate(context)[section];
  }

  private executiveSummary(context: ProposalContentContext): string {
    const { company, selectedService } = context;
    const location = [company.city, company.state].filter(Boolean).join(" - ");
    const reputation =
      company.rating !== null && company.reviewsCount !== null
        ? ` com nota ${company.rating.toFixed(1)} em ${company.reviewsCount} avaliações públicas no Google`
        : "";

    return (
      `Esta proposta apresenta o desenvolvimento de ${SERVICE_LABELS[selectedService]} ` +
      `para ${company.name}${location ? `, de ${location}` : ""},` +
      ` um negócio${company.category ? ` do segmento de ${company.category.toLowerCase()}` : ""}${reputation}. ` +
      `O objetivo é transformar a presença digital em um canal ativo de captação de clientes, ` +
      `com escopo, prazos e investimento detalhados nas seções seguintes.`
    );
  }

  private diagnosis(context: ProposalContentContext): string {
    const { company, opportunity, websiteAnalysis } = context;
    const lines: string[] = [];

    if (!company.websiteUrl) {
      lines.push(
        `${company.name} não possui site próprio no momento — clientes em potencial que pesquisam online não encontram um canal oficial do negócio.`
      );
    } else if (websiteAnalysis) {
      const issues = toStringArray(websiteAnalysis.issuesJson);
      if (issues.length > 0) {
        lines.push(
          `A análise técnica do site atual (${company.websiteUrl}) identificou os seguintes pontos de atenção:`
        );
        for (const issue of issues.slice(0, 8)) {
          lines.push(`• ${issue}`);
        }
      } else {
        lines.push(
          `O site atual (${company.websiteUrl}) foi analisado e está tecnicamente adequado; a oportunidade está em evoluir a captação e a conversão.`
        );
      }
    }

    if (opportunity) {
      // Os `reasons` da oportunidade são sinais do MOTOR DE SCORE, escritos
      // para quem opera a ferramenta: "Empresa ativa", "Telefone disponível",
      // "Email disponível". Numa proposta eles viram constrangimento — dizer ao
      // dono da clínica que "identificamos que você tem telefone" não é
      // diagnóstico, é ruído, e denuncia que o texto foi montado por robô.
      //
      // Só sobrevive o que o CLIENTE reconhece como problema dele.
      const reasons = toStringArray(opportunity.reasonsJson).filter(isClientFacingSignal);
      if (reasons.length > 0) {
        lines.push("Pontos observados na análise:");
        for (const reason of reasons.slice(0, 6)) {
          lines.push(`• ${reason}`);
        }
      }
    }

    if (lines.length === 0) {
      lines.push(
        `O diagnóstico foi elaborado a partir dos dados coletados sobre ${company.name}. Recomendamos uma conversa de alinhamento para aprofundar necessidades específicas.`
      );
    }

    return lines.join("\n");
  }

  private recommendedSolution(context: ProposalContentContext): string {
    const { company, selectedService } = context;
    const label = SERVICE_LABELS[selectedService];

    const rationale: Partial<Record<RecommendedService, string>> = {
      LANDING_PAGE:
        "concentra a apresentação do negócio em uma página objetiva, com chamadas claras para contato via WhatsApp e formulário.",
      INSTITUTIONAL_WEBSITE:
        "estabelece a presença oficial do negócio, transmite autoridade e organiza serviços, equipe e diferenciais em páginas dedicadas.",
      CATALOG:
        "organiza os produtos em um catálogo navegável, com busca, filtros e pedido direto pelo WhatsApp.",
      BOOKING_SYSTEM:
        "elimina a fricção do agendamento por telefone: o cliente marca, confirma e remarca online, e a equipe gerencia tudo em um painel.",
      REAL_ESTATE_SYSTEM:
        "centraliza a carteira de imóveis em um portal com busca avançada e captação de leads por imóvel.",
      CRM: "organiza o funil comercial, garantindo que nenhum lead fique sem follow-up.",
      CUSTOM_SYSTEM:
        "atende processos específicos da operação que ferramentas prontas não cobrem, começando por um levantamento técnico detalhado.",
      SEO: "melhora o posicionamento do site nas buscas, gerando tráfego orgânico qualificado de forma contínua.",
      WEBSITE_REDESIGN:
        "moderniza a presença atual preservando o que já funciona, com foco em credibilidade e conversão."
    };

    return (
      `Recomendamos ${label} para ${company.name}. ` +
      `A solução ${rationale[selectedService] ?? "endereça diretamente as necessidades identificadas no diagnóstico."} ` +
      `O escopo detalhado, os entregáveis e o cronograma estão descritos nas seções seguintes desta proposta.`
    );
  }

  private assumptions(context: ProposalContentContext): string[] {
    const assumptions = [
      "O cliente fornecerá logotipo, textos base e imagens do negócio, ou aprovará o uso de materiais produzidos em conjunto.",
      "Feedbacks de aprovação serão dados em até 5 dias úteis por etapa para manter o cronograma.",
      "Custos de domínio e hospedagem são de responsabilidade do cliente, salvo quando incluídos como itens desta proposta.",
      "O escopo contempla os itens explicitamente listados; novas necessidades serão tratadas como aditivos."
    ];

    if (
      context.selectedService === RecommendedService.CUSTOM_SYSTEM ||
      context.selectedService === RecommendedService.AUTOMATION ||
      context.selectedService === RecommendedService.UNKNOWN
    ) {
      assumptions.unshift(PRELIMINARY_SCOPE_WARNING);
    }

    return assumptions;
  }

  private exclusions(context: ProposalContentContext): string[] {
    const exclusions = [
      "Produção de conteúdo editorial contínuo (posts, artigos, fotos profissionais).",
      "Gestão de tráfego pago e campanhas de anúncios.",
      "Alterações de escopo não listadas nos itens desta proposta.",
      "Suporte a sistemas de terceiros não mencionados no escopo."
    ];

    if (context.selectedService !== RecommendedService.SEO) {
      exclusions.push("Serviço contínuo de SEO avançado (disponível como contratação separada).");
    }

    return exclusions;
  }

  private nextSteps(_context: ProposalContentContext): string[] {
    return [
      "Aprovação desta proposta pelo responsável.",
      "Assinatura do aceite e pagamento da entrada conforme condições.",
      "Reunião de kickoff para alinhamento de conteúdo e acessos.",
      "Início do cronograma de execução descrito na proposta."
    ];
  }

  private terms(): string {
    return [
      "Validade: esta proposta é válida até a data indicada na capa.",
      "Pagamento: conforme condições de investimento descritas nesta proposta.",
      "Prazo: o cronograma inicia após a confirmação do aceite e o recebimento dos materiais necessários.",
      "Garantia: correções de defeitos são cobertas por 30 dias após a entrega.",
      "Confidencialidade: as informações trocadas durante o projeto são tratadas como confidenciais por ambas as partes."
    ].join("\n");
  }
}

export const proposalContentService = new ProposalContentService();

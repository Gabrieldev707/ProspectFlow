import {
  type AIProvider,
  type AIResult,
  type CompanyAnalysisInput,
  type CompanyAnalysisOutput,
  type FollowUpInput,
  type FollowUpOutput,
  type OutreachMessageInput,
  type OutreachMessageOutput,
  type RecommendedService
} from "@prospectflow/shared";

const SERVICE_LABELS: Record<RecommendedService, string> = {
  LANDING_PAGE: "uma landing page profissional",
  INSTITUTIONAL_WEBSITE: "um site institucional",
  E_COMMERCE: "uma loja virtual",
  CATALOG: "um catálogo digital",
  BOOKING_SYSTEM: "um sistema de agendamento online",
  CRM: "um CRM para organizar os leads",
  CUSTOM_SYSTEM: "um sistema sob medida",
  REAL_ESTATE_SYSTEM: "um portal imobiliário",
  CLINIC_SYSTEM: "um sistema de gestão para clínicas",
  AUTOMATION: "automação de processos",
  SEO: "otimização de SEO",
  WEBSITE_REDESIGN: "uma modernização do site",
  SOCIAL_MEDIA_PAGE: "uma presença digital estruturada",
  UNKNOWN: "uma solução digital"
};

function usage(): { tokensInput: number; tokensOutput: number; costEstimate: number } {
  return { tokensInput: 0, tokensOutput: 0, costEstimate: 0 };
}

/**
 * Deterministic AI provider used in development and tests.
 * Produces realistic Portuguese copy that respects the prompt rules
 * (no invented data, short messages, simple CTA).
 */
export class MockAIProvider implements AIProvider {
  readonly name = "mock";
  readonly model = "mock-v1";

  async generateCompanyAnalysis(
    input: CompanyAnalysisInput
  ): Promise<AIResult<CompanyAnalysisOutput>> {
    const { company, opportunity } = input;
    const serviceLabel = SERVICE_LABELS[opportunity.recommendedService];
    const location = [company.city, company.state].filter(Boolean).join(" - ");
    const reputation =
      company.rating !== null && company.reviewsCount !== null
        ? `nota ${company.rating.toFixed(1)} com ${company.reviewsCount} avaliações no Google`
        : "reputação ainda não mapeada";

    const reasonsText =
      opportunity.reasons.length > 0
        ? opportunity.reasons.map((reason) => `- ${reason}`).join("\n")
        : "- Perfil comercial com espaço para evolução digital";

    const data: CompanyAnalysisOutput = {
      companySummary: `${company.name} atua no segmento de ${
        company.category ?? "serviços locais"
      }${location ? ` em ${location}` : ""}, com ${reputation}.`,
      commercialDiagnosis: `A empresa apresenta sinais claros de oportunidade comercial (score ${opportunity.score}/100):\n${reasonsText}\n\nEsses pontos indicam que clientes em potencial têm dificuldade de encontrar ou contatar a empresa online, enquanto a operação em si já está validada pelo público.`,
      recommendedApproach: `Abordar de forma consultiva, reconhecendo a boa reputação da empresa e mostrando como ${serviceLabel} converte essa reputação em novos clientes. Evitar tom de venda agressiva; propor uma conversa rápida.`,
      salesArguments: [
        `A reputação existente (${reputation}) é um ativo que hoje não gera clientes online`,
        `Concorrentes com presença digital capturam clientes que pesquisam no Google`,
        `${serviceLabel.charAt(0).toUpperCase()}${serviceLabel.slice(1)} resolve diretamente os problemas identificados`,
        "Investimento inicial baixo comparado ao custo de clientes perdidos"
      ],
      objections: [
        {
          objection: "Já temos clientes suficientes pelo boca a boca",
          answer:
            "Ótimo sinal — significa que o serviço é bom. A presença digital multiplica exatamente esse boca a boca, sem depender só de indicação."
        },
        {
          objection: "Não tenho tempo para cuidar de site",
          answer:
            "A solução é pensada para funcionar sem manutenção diária; o objetivo é gerar contatos, não criar trabalho novo."
        }
      ],
      proposalSummary: `Desenvolvimento de ${serviceLabel} para ${company.name}, focado em transformar a reputação existente em novos contatos comerciais, com entrega em etapas e prazo definido em conjunto.`
    };

    return { data, provider: this.name, model: this.model, usage: usage() };
  }

  async generateOutreachMessage(
    input: OutreachMessageInput
  ): Promise<AIResult<OutreachMessageOutput>> {
    const { company, opportunity, channel, tone } = input;
    const serviceLabel = SERVICE_LABELS[opportunity.recommendedService];

    const hook =
      company.rating !== null && (company.reviewsCount ?? 0) > 50
        ? `vi que a ${company.name} tem uma avaliação excelente no Google (${company.rating.toFixed(1)})`
        : `encontrei a ${company.name} pesquisando negócios de ${
            company.category ?? "serviços"
          } na região`;

    const gap = company.websiteUrl
      ? "e notei que a presença digital de vocês pode estar deixando contatos na mesa"
      : "e notei que vocês ainda não têm um site próprio";

    const cta = "Faz sentido eu te mostrar uma ideia rápida disso?";

    const greeting = tone === "FRIENDLY" ? "Oi, tudo bem?" : "Olá!";

    const message = `${greeting} Meu nome é ${
      input.senderName ?? "[seu nome]"
    }, trabalho com presença digital para negócios locais. ${
      hook.charAt(0).toUpperCase() + hook.slice(1)
    } ${gap}. Tenho ajudado empresas do mesmo segmento com ${serviceLabel}, e acredito que daria para gerar resultado rápido para vocês. ${cta}`;

    const data: OutreachMessageOutput = {
      subject:
        channel === "EMAIL" ? `Uma ideia para a presença digital da ${company.name}` : "",
      message: channel === "WHATSAPP" ? message.slice(0, 700) : message,
      channel,
      tone,
      cta
    };

    return { data, provider: this.name, model: this.model, usage: usage() };
  }

  async generateFollowUp(input: FollowUpInput): Promise<AIResult<FollowUpOutput>> {
    const { company, channel } = input;

    const message = `Oi! Te mandei uma mensagem há alguns dias sobre a presença digital da ${company.name}. Sei que a rotina é corrida — se fizer sentido, me avisa que te mostro a ideia em 5 minutos. Se não for prioridade agora, sem problemas!`;

    return {
      data: { message: message.slice(0, 400), channel },
      provider: this.name,
      model: this.model,
      usage: usage()
    };
  }
}

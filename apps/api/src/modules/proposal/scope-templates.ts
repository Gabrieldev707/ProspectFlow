import {
  ProposalItemType,
  type RecommendedService,
  type ScopeSuggestionDTO
} from "@prospectflow/shared";

export const PRELIMINARY_SCOPE_WARNING =
  "Este escopo é preliminar e depende de levantamento técnico.";

interface ScopeTemplate {
  preliminary: boolean;
  items: { type: ProposalItemType; name: string; description: string | null }[];
  timeline: { phase: string; description: string | null; estimatedDays: number | null }[];
}

const service = (name: string, description: string | null = null) => ({
  type: ProposalItemType.SERVICE,
  name,
  description
});

const optional = (name: string, description: string | null = null) => ({
  type: ProposalItemType.OPTIONAL,
  name,
  description
});

/** Scope templates per service (spec section 16). Prices are ALWAYS user-defined. */
const TEMPLATES: Record<RecommendedService, ScopeTemplate> = {
  LANDING_PAGE: {
    preliminary: false,
    items: [
      service("Design responsivo", "Layout adaptado para celular, tablet e desktop"),
      service("Seção hero", "Chamada principal com proposta de valor"),
      service("Seção sobre", "Apresentação do negócio"),
      service("Seção de serviços", "Destaque dos principais serviços"),
      service("Prova social", "Depoimentos e avaliações de clientes"),
      service("Galeria", "Fotos do negócio ou de trabalhos realizados"),
      service("Chamadas para ação", "Botões de contato ao longo da página"),
      service("Integração com WhatsApp", "Botão flutuante e links diretos"),
      service("Formulário de contato", "Captação de leads com notificação por email"),
      service("Mapa integrado", "Localização via Google Maps"),
      service("SEO básico", "Títulos, descrições e dados estruturados"),
      service("Analytics", "Métricas de visitas e conversões"),
      service("Publicação", "Configuração de domínio e hospedagem")
    ],
    timeline: [
      { phase: "Briefing e conteúdo", description: "Levantamento de informações, textos e imagens", estimatedDays: 3 },
      { phase: "Design", description: "Proposta visual e ajustes", estimatedDays: 5 },
      { phase: "Desenvolvimento", description: "Implementação da página", estimatedDays: 5 },
      { phase: "Revisão e publicação", description: "Ajustes finais, domínio e go-live", estimatedDays: 2 }
    ]
  },
  INSTITUTIONAL_WEBSITE: {
    preliminary: false,
    items: [
      service("Página inicial", "Apresentação institucional com destaques"),
      service("Página sobre", "História, missão e diferenciais"),
      service("Páginas de serviços", "Uma página por serviço principal"),
      service("Página de equipe", "Apresentação dos profissionais"),
      service("Portfólio", "Trabalhos e casos de sucesso"),
      service("Depoimentos", "Prova social de clientes"),
      service("Página de contato", "Formulário, WhatsApp, mapa e horários"),
      service("SEO", "Otimização on-page completa"),
      service("Analytics", "Métricas de visitas e conversões"),
      optional("Blog", "Estrutura de artigos para conteúdo"),
      optional("CMS", "Painel para o cliente editar conteúdos")
    ],
    timeline: [
      { phase: "Briefing e arquitetura", description: "Mapa do site e levantamento de conteúdo", estimatedDays: 4 },
      { phase: "Design", description: "Layout das páginas-chave e aprovação", estimatedDays: 7 },
      { phase: "Desenvolvimento", description: "Implementação de todas as páginas", estimatedDays: 10 },
      { phase: "Conteúdo e revisão", description: "Inserção de conteúdo e ajustes", estimatedDays: 4 },
      { phase: "Publicação", description: "Domínio, hospedagem e go-live", estimatedDays: 2 }
    ]
  },
  CATALOG: {
    preliminary: false,
    items: [
      service("Categorias de produtos", "Organização do catálogo por categoria"),
      service("Cadastro de produtos", "Estrutura com fotos, descrição e preços"),
      service("Página de detalhes", "Visualização completa de cada produto"),
      service("Busca", "Localização rápida de produtos"),
      service("Filtros", "Filtragem por categoria e atributos"),
      service("Pedido via WhatsApp", "Envio do interesse direto para o comercial"),
      optional("Painel administrativo", "Gestão do catálogo pelo cliente")
    ],
    timeline: [
      { phase: "Briefing e estrutura", description: "Definição de categorias e atributos", estimatedDays: 3 },
      { phase: "Design", description: "Layout do catálogo e páginas", estimatedDays: 5 },
      { phase: "Desenvolvimento", description: "Implementação e integração WhatsApp", estimatedDays: 8 },
      { phase: "Carga de produtos", description: "Cadastro inicial do catálogo", estimatedDays: 3 },
      { phase: "Publicação", description: "Go-live e treinamento", estimatedDays: 2 }
    ]
  },
  BOOKING_SYSTEM: {
    preliminary: false,
    items: [
      service("Autenticação", "Acesso seguro para equipe e administradores"),
      service("Cadastro de serviços", "Serviços com duração e valores"),
      service("Cadastro de profissionais", "Agenda individual por profissional"),
      service("Agenda online", "Visualização de horários disponíveis"),
      service("Marcação de horários", "Agendamento pelo cliente final"),
      service("Confirmação automática", "Notificações de confirmação"),
      service("Cancelamento e remarcação", "Fluxo de alterações pelo cliente"),
      service("Painel administrativo", "Gestão completa da operação"),
      service("Relatórios", "Ocupação, cancelamentos e desempenho")
    ],
    timeline: [
      { phase: "Levantamento", description: "Mapeamento de serviços, agenda e regras", estimatedDays: 5 },
      { phase: "Design", description: "Fluxos de agendamento e painel", estimatedDays: 7 },
      { phase: "Desenvolvimento", description: "Implementação do sistema", estimatedDays: 20 },
      { phase: "Testes", description: "Validação com dados reais", estimatedDays: 5 },
      { phase: "Implantação", description: "Publicação e treinamento da equipe", estimatedDays: 3 }
    ]
  },
  REAL_ESTATE_SYSTEM: {
    preliminary: false,
    items: [
      service("Cadastro de imóveis", "Fotos, características, valores e status"),
      service("Busca com filtros", "Tipo, bairro, faixa de preço, quartos"),
      service("Página do imóvel", "Detalhes completos com galeria"),
      service("Página de corretores", "Equipe e contatos diretos"),
      service("Captação de leads", "Formulários e WhatsApp por imóvel"),
      service("Painel administrativo", "Gestão da carteira de imóveis e leads"),
      optional("Favoritos", "Área do visitante com imóveis salvos")
    ],
    timeline: [
      { phase: "Levantamento", description: "Estrutura da carteira e processos", estimatedDays: 4 },
      { phase: "Design", description: "Portal e painel administrativo", estimatedDays: 8 },
      { phase: "Desenvolvimento", description: "Implementação completa", estimatedDays: 25 },
      { phase: "Carga inicial", description: "Importação de imóveis", estimatedDays: 3 },
      { phase: "Implantação", description: "Go-live e treinamento", estimatedDays: 3 }
    ]
  },
  CUSTOM_SYSTEM: {
    preliminary: true,
    items: [
      service("Descoberta", "Imersão no processo atual do negócio"),
      service("Levantamento de requisitos", "Documentação das necessidades"),
      service("Módulos iniciais", "Definição do escopo do primeiro ciclo"),
      service("Mapa de riscos", "Riscos técnicos e de operação"),
      service("Perguntas pendentes", "Pontos a validar com a equipe"),
      service("Estimativa preliminar", "Ordem de grandeza de prazo e investimento")
    ],
    timeline: [
      { phase: "Descoberta", description: "Reuniões e imersão na operação", estimatedDays: 5 },
      { phase: "Requisitos", description: "Documentação e validação do escopo", estimatedDays: 7 },
      { phase: "Proposta detalhada", description: "Escopo fechado com cronograma real", estimatedDays: 3 }
    ]
  },
  E_COMMERCE: {
    preliminary: false,
    items: [
      service("Catálogo de produtos", "Categorias, variações e estoque"),
      service("Carrinho e checkout", "Fluxo de compra completo"),
      service("Meios de pagamento", "Integração com gateway de pagamento"),
      service("Cálculo de frete", "Integração com transportadoras/Correios"),
      service("Painel administrativo", "Pedidos, produtos e clientes"),
      optional("Cupons de desconto", "Campanhas promocionais")
    ],
    timeline: [
      { phase: "Levantamento", description: "Produtos, pagamentos e logística", estimatedDays: 5 },
      { phase: "Design", description: "Vitrine e fluxo de compra", estimatedDays: 8 },
      { phase: "Desenvolvimento", description: "Loja e integrações", estimatedDays: 25 },
      { phase: "Implantação", description: "Carga de produtos e go-live", estimatedDays: 5 }
    ]
  },
  CRM: {
    preliminary: false,
    items: [
      service("Funil de vendas", "Etapas configuráveis de negociação"),
      service("Cadastro de leads", "Captação manual e por formulário"),
      service("Tarefas e lembretes", "Follow-ups agendados"),
      service("Histórico de interações", "Linha do tempo por lead"),
      service("Relatórios", "Conversão por etapa e por vendedor"),
      optional("Integração WhatsApp", "Registro de conversas")
    ],
    timeline: [
      { phase: "Levantamento", description: "Processo comercial atual", estimatedDays: 4 },
      { phase: "Design", description: "Fluxos do funil e telas", estimatedDays: 6 },
      { phase: "Desenvolvimento", description: "Implementação do CRM", estimatedDays: 20 },
      { phase: "Implantação", description: "Migração de dados e treinamento", estimatedDays: 4 }
    ]
  },
  CLINIC_SYSTEM: {
    preliminary: false,
    items: [
      service("Agendamento de consultas", "Agenda por profissional e sala"),
      service("Prontuário básico", "Registro de atendimentos"),
      service("Cadastro de pacientes", "Dados e histórico"),
      service("Confirmação automática", "Redução de faltas"),
      service("Painel administrativo", "Gestão da clínica"),
      service("Relatórios", "Ocupação e produção por profissional")
    ],
    timeline: [
      { phase: "Levantamento", description: "Fluxo de atendimento da clínica", estimatedDays: 5 },
      { phase: "Design", description: "Agenda, prontuário e painel", estimatedDays: 7 },
      { phase: "Desenvolvimento", description: "Implementação do sistema", estimatedDays: 25 },
      { phase: "Implantação", description: "Treinamento e go-live", estimatedDays: 4 }
    ]
  },
  AUTOMATION: {
    preliminary: true,
    items: [
      service("Mapeamento de processos", "Identificação de tarefas repetitivas"),
      service("Desenho da automação", "Fluxos e integrações propostas"),
      service("Implementação do primeiro fluxo", "Automação piloto"),
      service("Monitoramento", "Alertas e acompanhamento de execução")
    ],
    timeline: [
      { phase: "Mapeamento", description: "Processos e sistemas envolvidos", estimatedDays: 4 },
      { phase: "Piloto", description: "Primeira automação em produção", estimatedDays: 8 },
      { phase: "Expansão", description: "Novos fluxos priorizados", estimatedDays: 10 }
    ]
  },
  SEO: {
    preliminary: false,
    items: [
      service("Auditoria técnica", "Diagnóstico completo do site atual"),
      service("Otimização on-page", "Títulos, descrições, headings e conteúdo"),
      service("Correções técnicas", "Velocidade, mobile e indexação"),
      service("Dados estruturados", "Schema.org para resultados enriquecidos"),
      service("Relatório mensal", "Evolução de posições e tráfego")
    ],
    timeline: [
      { phase: "Auditoria", description: "Diagnóstico e plano de ação", estimatedDays: 5 },
      { phase: "Implementação", description: "Correções e otimizações", estimatedDays: 10 },
      { phase: "Acompanhamento", description: "Primeiro ciclo de medição", estimatedDays: 30 }
    ]
  },
  WEBSITE_REDESIGN: {
    preliminary: false,
    items: [
      service("Auditoria do site atual", "O que manter, melhorar e descartar"),
      service("Novo design", "Layout moderno e responsivo"),
      service("Migração de conteúdo", "Textos e imagens aproveitáveis"),
      service("SEO preservado", "Redirecionamentos e posições mantidas"),
      service("Analytics", "Métricas comparáveis antes/depois"),
      service("Publicação", "Go-live com plano de contingência")
    ],
    timeline: [
      { phase: "Auditoria", description: "Análise do site atual", estimatedDays: 3 },
      { phase: "Design", description: "Nova identidade visual do site", estimatedDays: 6 },
      { phase: "Desenvolvimento", description: "Implementação e migração", estimatedDays: 8 },
      { phase: "Publicação", description: "Redirecionamentos e go-live", estimatedDays: 2 }
    ]
  },
  SOCIAL_MEDIA_PAGE: {
    preliminary: false,
    items: [
      service("Página de apresentação", "Bio-link profissional com identidade"),
      service("Links de contato", "WhatsApp, telefone e redes"),
      service("Destaques de serviços", "Principais ofertas do negócio"),
      service("Publicação", "Domínio e hospedagem")
    ],
    timeline: [
      { phase: "Briefing", description: "Conteúdo e identidade", estimatedDays: 2 },
      { phase: "Design e implementação", description: "Página completa", estimatedDays: 4 },
      { phase: "Publicação", description: "Go-live", estimatedDays: 1 }
    ]
  },
  UNKNOWN: {
    preliminary: true,
    items: [
      service("Diagnóstico digital", "Avaliação da presença digital atual"),
      service("Plano de ação", "Recomendações priorizadas"),
      service("Escopo detalhado", "Definição da solução a implementar")
    ],
    timeline: [
      { phase: "Diagnóstico", description: "Análise e reuniões", estimatedDays: 5 },
      { phase: "Proposta detalhada", description: "Escopo e investimento fechados", estimatedDays: 3 }
    ]
  }
};

/**
 * Entregáveis que só fazem sentido para um segmento.
 *
 * O template por serviço é o mesmo para todo mundo — e é isso que faz a
 * proposta parecer formulário preenchido. "Página sobre, página de serviços,
 * galeria" descreve tanto uma pousada quanto um escritório de advocacia, e
 * quem recebe percebe que não foi escrito para ele.
 *
 * O que muda a conversa é o item que o dono reconhece como problema DELE: a
 * pousada quer reserva direta para fugir dos 15-20% de comissão da plataforma;
 * a clínica quer parar de responder "vocês atendem meu convênio?" no WhatsApp;
 * o restaurante quer o cardápio atualizável sem depender de ninguém.
 *
 * A chave é o rótulo de CNAE que a Receita já devolve (`company.category`), e
 * a comparação ignora acento e caixa porque esse rótulo vem de fonte externa.
 */
const NICHE_EXTRAS: Record<string, ScopeTemplate["items"]> = {
  "hotel e pousada": [
    service("Galeria de acomodações", "Fotos e descrição por tipo de quarto"),
    service("Reserva direta por WhatsApp", "Pedido de reserva sem intermediário e sem comissão"),
    service("Página de localização", "Como chegar, mapa e o que fazer na região"),
    optional("Motor de reservas com pagamento", "Reserva confirmada online — exige levantamento à parte")
  ],
  "restaurante e alimentação": [
    service("Cardápio digital", "Atualizável sem depender de terceiros"),
    service("Horários e formas de pagamento", "Informação que hoje é respondida uma a uma no WhatsApp"),
    service("Pedido por WhatsApp", "Link direto com o item escolhido"),
    optional("Reserva de mesa", "Formulário com confirmação por WhatsApp")
  ],
  odontologia: [
    service("Página por especialidade", "Implante, ortodontia, clareamento — o que a clínica realmente faz"),
    service("Corpo clínico", "Profissionais, formação e registro no CRO"),
    service("Convênios atendidos", "Corta a pergunta mais repetida no atendimento"),
    optional("Agendamento online", "Integração com a agenda da clínica")
  ],
  "clínica médica": [
    service("Página por especialidade", "Serviços e procedimentos oferecidos"),
    service("Corpo clínico", "Profissionais, formação e registro no conselho"),
    service("Convênios atendidos", "Corta a pergunta mais repetida no atendimento"),
    optional("Agendamento online", "Integração com a agenda da clínica")
  ],
  advocacia: [
    service("Áreas de atuação", "Especialidades do escritório"),
    service("Perfil dos sócios", "Formação, OAB e trajetória — advocacia vende autoridade"),
    service("Conteúdo para autoridade", "Estrutura pronta para artigos e publicações"),
    optional("Área do cliente", "Acompanhamento processual — exige levantamento à parte")
  ],
  "estética e cuidados com a beleza": [
    service("Catálogo de procedimentos", "Cada tratamento com descrição e indicação"),
    service("Antes e depois", "Galeria de resultados com consentimento"),
    service("Agendamento por WhatsApp", "Link direto por procedimento")
  ]
};

function normalizeNiche(value: string): string {
  return value.trim().toLocaleLowerCase("pt-BR");
}

export function getScopeSuggestion(
  selectedService: RecommendedService,
  niche?: string | null
): ScopeSuggestionDTO {
  const template = TEMPLATES[selectedService];
  const extras = niche ? (NICHE_EXTRAS[normalizeNiche(niche)] ?? []) : [];

  // Extras entram DEPOIS do escopo base: o pacote padrão continua sendo o
  // pacote padrão, e o específico do segmento aparece como acréscimo visível.
  // Nicho desconhecido não inventa item — devolve o template como está.
  return {
    service: selectedService,
    preliminary: template.preliminary,
    warning: template.preliminary ? PRELIMINARY_SCOPE_WARNING : null,
    items: [...template.items, ...extras],
    timeline: template.timeline
  };
}

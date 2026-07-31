/**
 * Catálogo de serviços e política de preço.
 *
 * Fonte: "Modelo de Precificação do Hermes / Ever" (tabela do operador).
 *
 * Princípios que este catálogo codifica:
 *
 *   1. NUNCA fechar preço só pelo tipo do serviço — o escopo real manda.
 *   2. SEM TETO ARTIFICIAL. No lugar de um "máximo", cada serviço tem um
 *      limite de REVISÃO MANUAL: acima dele o Hermes não fecha sozinho.
 *   3. O que o operador NÃO VENDE some da recomendação. O Hermes não pode
 *      empurrar um e-commerce para quem não entrega e-commerce.
 */

export type HoursBasis = "optimistic" | "average" | "pessimistic";

export interface PricingPolicy {
  /** Custo interno da hora. Não é preço de venda — serve para calcular o piso. */
  hourlyRate: number;
  /** Nenhum projeto é recomendado abaixo disto, em nenhuma hipótese. */
  minimumTicket: number;
  /** Cobre reuniões, ajustes e imprevistos. */
  safetyMargin: number;
  /** Desconto automático acima disto exige aprovação humana. */
  maxAutoDiscount: number;
  /** Percentual pago na aprovacao. Protege contra calote e filtra curioso. */
  upfrontPercentage: number;
  /** Maximo de parcelas do saldo. Projeto de 20-30 dias nao comporta 6x. */
  maxInstallments: number;
  /** Desconto para pagamento a vista. */
  cashDiscount: number;
  /** Manutencao mensal recorrente. E o que vira receita previsivel. */
  maintenanceMonthly: number;
  /** Hospedagem mensal. Cobrada junto da manutencao. */
  hostingMonthly: number;
  /**
   * Qual ponta da faixa de horas alimenta o piso.
   *
   * ATENÇÃO — CONFLITO CONHECIDO NA TABELA DE ORIGEM: o texto diz "horas
   * pessimistas", mas todos os "Alvo inicial" foram derivados das horas
   * MÉDIAS (LP simples: 24h × 40 × 1,15 = 1.104 ≈ alvo 1.100). Usar
   * "pessimistic" empurra o piso ACIMA de todos os alvos, tornando-os
   * inalcançáveis; usar "average" reproduz a tabela exatamente, mas deixa o
   * projeto que estoura o prazo sem margem.
   *
   * Decisão do operador. Trocar aqui muda tudo de uma vez.
   */
  hoursBasis: HoursBasis;
}

export const DEFAULT_PRICING_POLICY: PricingPolicy = {
  hourlyRate: 40,
  minimumTicket: 700,
  safetyMargin: 0.15,
  maxAutoDiscount: 0.1,
  upfrontPercentage: 50,
  maxInstallments: 2,
  cashDiscount: 0.05,
  maintenanceMonthly: 250,
  hostingMonthly: 100,
  hoursBasis: "average"
};

export interface ServiceDefinition {
  /** Chave interna, alinhada ao enum RecommendedService quando existir. */
  key: string;
  label: string;
  /** Falso ⇒ o Hermes NUNCA recomenda nem precifica este serviço. */
  sold: boolean;
  hoursMin?: number;
  hoursMax?: number;
  /** "Alvo inicial" da tabela — a âncora antes dos modificadores de escopo. */
  targetPrice?: number;
  /** Piso declarado pelo operador (pode ser sobreposto pelo piso calculado). */
  statedMinimum?: number;
  /** Acima disto o Hermes NÃO fecha sozinho. Não é teto: é gatilho de revisão. */
  manualReviewAbove?: number;
  /** Projetos complexos: valor mínimo para sequer entrar. */
  entryMinimum?: number;
  /** Faixa inicial de projetos complexos (sem máximo — pode ultrapassar). */
  initialRangeMin?: number;
  initialRangeMax?: number;
  /** Escopo é sempre grande demais para automação. */
  alwaysManualReview?: boolean;
  /** O que NÃO está incluso no valor (a saída do Hermes precisa dizer). */
  exclusions?: string[];
  note?: string;
}

const CONTENT_EXCLUSIONS = [
  "Copywriting",
  "Fotografia",
  "Identidade visual",
  "Produção de conteúdo"
];

/**
 * Serviços simples: podem receber recomendação automática quando não houver
 * login, banco de dados ou integração complexa.
 */
export const SERVICE_CATALOG: ServiceDefinition[] = [
  {
    key: "LANDING_PAGE",
    label: "Landing page simples",
    sold: true,
    hoursMin: 18,
    hoursMax: 30,
    statedMinimum: 700,
    targetPrice: 1100,
    manualReviewAbove: 2000,
    exclusions: CONTENT_EXCLUSIONS
  },
  {
    key: "LANDING_PAGE_CUSTOM",
    label: "Landing page personalizada",
    sold: true,
    hoursMin: 28,
    hoursMax: 50,
    statedMinimum: 1100,
    targetPrice: 1700,
    manualReviewAbove: 3000,
    exclusions: CONTENT_EXCLUSIONS
  },
  {
    key: "INSTITUTIONAL_WEBSITE_5",
    label: "Site institucional até 5 páginas",
    sold: true,
    hoursMin: 35,
    hoursMax: 55,
    statedMinimum: 1400,
    targetPrice: 2200,
    manualReviewAbove: 4000,
    exclusions: CONTENT_EXCLUSIONS
  },
  {
    key: "INSTITUTIONAL_WEBSITE",
    label: "Site institucional até 7 páginas",
    sold: true,
    hoursMin: 45,
    hoursMax: 75,
    statedMinimum: 1800,
    targetPrice: 2800,
    manualReviewAbove: 5000,
    exclusions: CONTENT_EXCLUSIONS,
    note: "Página adicional aumenta o preço — nunca absorver em silêncio."
  },
  {
    key: "WEBSITE_REDESIGN",
    label: "Redesign simples",
    sold: true,
    hoursMin: 25,
    hoursMax: 45,
    statedMinimum: 1000,
    targetPrice: 1700,
    manualReviewAbove: 3500,
    exclusions: CONTENT_EXCLUSIONS
  },
  {
    key: "CATALOG",
    label: "Catálogo sem checkout",
    sold: true,
    hoursMin: 40,
    hoursMax: 70,
    statedMinimum: 1600,
    targetPrice: 2700,
    manualReviewAbove: 5000,
    exclusions: CONTENT_EXCLUSIONS
  },
  {
    key: "SEO",
    label: "SEO técnico inicial",
    sold: true,
    hoursMin: 8,
    hoursMax: 20,
    statedMinimum: 400,
    targetPrice: 800,
    manualReviewAbove: 1500,
    note: "Trabalho pontual. SEO recorrente mensal NÃO é vendido."
  },

  // ----- Complexos: faixa inicial, sem teto, revisão obrigatória -----------
  {
    key: "BOOKING_SYSTEM",
    label: "Sistema de agendamento",
    sold: true,
    entryMinimum: 2500,
    initialRangeMin: 3500,
    initialRangeMax: 8000,
    manualReviewAbove: 8000,
    note: "Revisão obrigatória com pagamentos, múltiplos profissionais, notificações ou painel."
  },
  {
    key: "E_COMMERCE",
    label: "E-commerce básico",
    sold: true,
    entryMinimum: 4000,
    initialRangeMin: 5000,
    initialRangeMax: 12000,
    alwaysManualReview: true,
    note: "Sempre revisar escopo. Pode ultrapassar R$ 15.000 conforme catálogo e integrações."
  },
  {
    key: "E_COMMERCE_CUSTOM",
    label: "E-commerce personalizado",
    sold: true,
    entryMinimum: 8000,
    initialRangeMin: 10000,
    alwaysManualReview: true,
    note: "Nunca fechar automaticamente."
  },
  {
    key: "CUSTOM_SYSTEM",
    label: "Sistema sob medida",
    sold: true,
    entryMinimum: 5000,
    initialRangeMin: 8000,
    alwaysManualReview: true,
    note: "Orçamento manual obrigatório. Não precificar por quantidade de telas."
  },

  // ----- NÃO VENDE: o Hermes não pode recomendar ---------------------------
  { key: "SEO_RECURRING", label: "SEO recorrente mensal", sold: false },
  { key: "CRM", label: "CRM", sold: false },
  { key: "REAL_ESTATE_SYSTEM", label: "Sistema imobiliário", sold: false },
  { key: "SOCIAL_MEDIA_PAGE", label: "Página/perfil de rede social", sold: false },
  { key: "CLINIC_SYSTEM", label: "Sistema para clínica", sold: false },
  { key: "AUTOMATION", label: "Automação", sold: false }
];

const BY_KEY = new Map(SERVICE_CATALOG.map((service) => [service.key, service]));

export function findService(key: string): ServiceDefinition | null {
  return BY_KEY.get(key) ?? null;
}

/** O Hermes só pode recomendar o que o operador realmente entrega. */
export function isServiceSold(key: string): boolean {
  return BY_KEY.get(key)?.sold ?? false;
}

export function soldServiceKeys(): string[] {
  return SERVICE_CATALOG.filter((service) => service.sold).map((service) => service.key);
}

/**
 * Modificadores de ESCOPO. Note que todos dependem de informação que só existe
 * DEPOIS da conversa com o cliente — nenhum deles pode ser aplicado no momento
 * da abordagem fria, quando o Hermes ainda não falou com ninguém.
 */
export interface ScopeModifier {
  id: string;
  label: string;
  /** Percentuais (0.1 = +10%). Negativo = desconto. */
  pctMin: number;
  pctMax: number;
  note?: string;
}

// `satisfies` (e não `: Record<string, …>`) preserva as chaves literais — sem
// isso, `keyof typeof SCOPE_MODIFIERS` degenera para `string` e o tipo do
// escopo colide com `extraRevisionRounds: number`.
export const SCOPE_MODIFIERS = {
  contentReady: {
    id: "contentReady",
    label: "Material completo, pronto e organizado",
    pctMin: -0.05,
    pctMax: -0.05,
    note: "Somente quando realmente reduzir trabalho."
  },
  validatedStructure: {
    id: "validatedStructure",
    label: "Uso de estrutura previamente validada",
    pctMin: -0.05,
    pctMax: -0.05,
    note: "Não aplicar se houver personalização relevante."
  },
  fullyCustomDesign: {
    id: "fullyCustomDesign",
    label: "Design totalmente personalizado",
    pctMin: 0.1,
    pctMax: 0.25
  },
  clientHasNoContent: {
    id: "clientHasNoContent",
    label: "Cliente sem textos ou imagens prontos",
    pctMin: 0.1,
    pctMax: 0.2
  },
  urgentDeadline: {
    id: "urgentDeadline",
    label: "Prazo urgente",
    pctMin: 0.15,
    pctMax: 0.3,
    note: "Só quando exigir priorização real."
  },
  advancedAnimations: {
    id: "advancedAnimations",
    label: "Animações e interações avançadas",
    pctMin: 0.1,
    pctMax: 0.3
  },
  simpleIntegration: {
    id: "simpleIntegration",
    label: "Integração externa simples",
    pctMin: 0.1,
    pctMax: 0.15
  },
  complexIntegration: {
    id: "complexIntegration",
    label: "Integração crítica ou complexa",
    pctMin: 0.2,
    pctMax: 0.5
  },
  contentMigration: {
    id: "contentMigration",
    label: "Migração de site ou conteúdo",
    pctMin: 0.1,
    pctMax: 0.3
  },
  adminPanel: {
    id: "adminPanel",
    label: "Painel administrativo",
    pctMin: 0.2,
    pctMax: 0.6
  },
  authAndRoles: {
    id: "authAndRoles",
    label: "Autenticação e níveis de acesso",
    pctMin: 0.15,
    pctMax: 0.4
  }
} satisfies Record<string, ScopeModifier>;

/** Sinais de escopo que EXIGEM revisão humana, independente do valor. */
export const MANUAL_REVIEW_TRIGGERS = [
  "adminPanel",
  "authAndRoles",
  "complexIntegration"
] as const;

/** Planos de recorrência. Hospedagem e domínio ficam por conta do cliente. */
export const RECURRING_PLANS = [
  { key: "SUPPORT", label: "Suporte pós-entrega (30 dias)", min: 0, max: 0, note: "Incluído: correção de defeitos no escopo aprovado." },
  { key: "BASIC", label: "Manutenção básica", min: 100, max: 100, note: "Monitoramento e pequenas correções." },
  { key: "STANDARD", label: "Manutenção com pequenas alterações", min: 150, max: 250, note: "Definir limite mensal de horas." },
  { key: "ACTIVE", label: "Plano mais ativo", min: 300, max: 600, note: "Atualizações frequentes e acompanhamento." }
] as const;

export const PAYMENT_TERMS = {
  standardUpfrontPct: 50,
  largeProjectSchedule: [40, 30, 30],
  maxInstallments: 3,
  maxCashDiscountPct: 5
} as const;

import {
  type ActivityType,
  type OpportunityPriority,
  type OpportunityStatus,
  type ProposalItemType,
  type ProposalStatus,
  type RecommendedService,
  type SearchStatus
} from "@prospectflow/shared";

export const SEARCH_STATUS_LABELS: Record<SearchStatus, string> = {
  DRAFT: "Rascunho",
  QUEUED: "Na fila",
  RUNNING: "Processando",
  COMPLETED: "Concluída",
  FAILED: "Falhou",
  CANCELLED: "Cancelada"
};

export const SEARCH_STATUS_BADGE: Record<SearchStatus, string> = {
  DRAFT: "badge-gray",
  QUEUED: "badge-yellow",
  RUNNING: "badge-blue",
  COMPLETED: "badge-green",
  FAILED: "badge-red",
  CANCELLED: "badge-gray"
};

export const PRIORITY_LABELS: Record<OpportunityPriority, string> = {
  LOW: "Baixa",
  MEDIUM: "Média",
  HIGH: "Alta",
  VERY_HIGH: "Muito alta"
};

export const PRIORITY_BADGE: Record<OpportunityPriority, string> = {
  LOW: "badge-gray",
  MEDIUM: "badge-yellow",
  HIGH: "badge-blue",
  VERY_HIGH: "badge-violet"
};

// Single source shared with the API (activity titles must match the UI).
export { OPPORTUNITY_STATUS_LABELS } from "@prospectflow/shared";

export const OPPORTUNITY_STATUS_BADGE: Record<OpportunityStatus, string> = {
  NEW: "badge-gray",
  REVIEWED: "badge-blue",
  CONTACT_READY: "badge-violet",
  CONTACTED: "badge-yellow",
  REPLIED: "badge-blue",
  MEETING: "badge-violet",
  PROPOSAL: "badge-yellow",
  WON: "badge-green",
  LOST: "badge-red",
  ARCHIVED: "badge-gray"
};

export const SERVICE_LABELS: Record<RecommendedService, string> = {
  LANDING_PAGE: "Landing page",
  INSTITUTIONAL_WEBSITE: "Site institucional",
  E_COMMERCE: "E-commerce",
  CATALOG: "Catálogo digital",
  BOOKING_SYSTEM: "Agendamento",
  CRM: "CRM",
  CUSTOM_SYSTEM: "Sistema sob medida",
  REAL_ESTATE_SYSTEM: "Sistema imobiliário",
  CLINIC_SYSTEM: "Sistema p/ clínicas",
  AUTOMATION: "Automação",
  SEO: "SEO",
  WEBSITE_REDESIGN: "Redesign de site",
  SOCIAL_MEDIA_PAGE: "Presença social",
  UNKNOWN: "A avaliar"
};

export const PROPOSAL_STATUS_LABELS: Record<ProposalStatus, string> = {
  DRAFT: "Rascunho",
  READY: "Pronta",
  SENT: "Enviada",
  VIEWED: "Visualizada",
  NEGOTIATING: "Em negociação",
  ACCEPTED: "Aceita",
  REJECTED: "Recusada",
  EXPIRED: "Expirada",
  CANCELLED: "Cancelada"
};

export const PROPOSAL_STATUS_BADGE: Record<ProposalStatus, string> = {
  DRAFT: "badge-gray",
  READY: "badge-blue",
  SENT: "badge-yellow",
  VIEWED: "badge-yellow",
  NEGOTIATING: "badge-violet",
  ACCEPTED: "badge-green",
  REJECTED: "badge-red",
  EXPIRED: "badge-gray",
  CANCELLED: "badge-gray"
};

export const PROPOSAL_ITEM_TYPE_LABELS: Record<ProposalItemType, string> = {
  SERVICE: "Serviço",
  OPTIONAL: "Opcional",
  MAINTENANCE: "Manutenção",
  HOSTING: "Hospedagem",
  DOMAIN: "Domínio",
  DISCOUNT: "Desconto",
  OTHER: "Outro"
};

export function formatCurrency(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 2
  });
}

export const ACTIVITY_TYPE_LABELS: Record<ActivityType, string> = {
  NOTE: "Nota",
  CALL: "Ligação",
  WHATSAPP: "WhatsApp",
  EMAIL: "Email",
  INSTAGRAM: "Instagram",
  LINKEDIN: "LinkedIn",
  MEETING: "Reunião",
  FOLLOW_UP: "Follow-up",
  STATUS_CHANGE: "Mudança de status",
  PROPOSAL: "Proposta",
  SYSTEM: "Sistema"
};

export function scoreBadgeStyle(score: number): {
  background: string;
  color: string;
} {
  if (score >= 75) return { background: "#edeafa", color: "#4a3aa7" };
  if (score >= 55) return { background: "#e8f1fc", color: "#1c5cab" };
  if (score >= 30) return { background: "#fdf3dd", color: "#b97d02" };
  return { background: "#f0f2f5", color: "#52565e" };
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit"
  });
}

export function formatCurrencyRange(
  min: number | null,
  max: number | null
): string {
  if (!min && !max) return "—";
  const fmt = (value: number) =>
    value.toLocaleString("pt-BR", {
      style: "currency",
      currency: "BRL",
      maximumFractionDigits: 0
    });
  if (min && max) return `${fmt(min)} – ${fmt(max)}`;
  return fmt(min ?? max ?? 0);
}

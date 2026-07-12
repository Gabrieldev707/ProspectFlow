import {
  CONFIDENCE_LABELS,
  type CompanyDTO,
  type ConfidenceLevel,
  type OpportunityDTO
} from "@prospectflow/shared";

export function formatOpportunityLocation(opportunity: OpportunityDTO): string {
  const { district, city, state } = opportunity.company;
  const locality = [city, state].filter(Boolean).join(" · ") || "Local não informado";
  return `${district ?? "Bairro não informado"} · ${locality}`;
}

export function getPrimaryScoreReason(opportunity: OpportunityDTO): string {
  return opportunity.scoreBreakdown[0]?.reason ?? opportunity.reasons[0] ?? "Sem motivo calculado";
}

export function getPrimaryRecommendationReason(
  opportunity: OpportunityDTO
): string {
  return opportunity.recommendationReasons[0] ?? "Levantamento necessário";
}

export function formatConfidence(confidence: ConfidenceLevel): string {
  return CONFIDENCE_LABELS[confidence];
}

export function formatMissingData(items: string[]): string {
  return items.length > 0 ? items.join(", ") : "Nenhum dado essencial ausente";
}

export function formatContactAvailability(company: CompanyDTO): string {
  const channels = [
    company.whatsapp ? "WhatsApp" : null,
    company.phone ? "telefone" : null,
    company.email ? "email" : null,
    company.instagramUrl ? "Instagram" : null
  ].filter((channel): channel is string => Boolean(channel));
  return channels.length > 0 ? channels.join(", ") : "Sem contato disponível";
}

export function formatLastActivity(iso: string | null): string {
  if (!iso) return "Nenhuma atividade registrada";
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

export function formatTimeInStatus(statusReferenceIso: string | null): string {
  if (!statusReferenceIso) return "Tempo no status não informado";
  const elapsedMs = Math.max(0, Date.now() - new Date(statusReferenceIso).getTime());
  const days = Math.floor(elapsedMs / 86_400_000);
  if (days > 0) return `${days} dia${days === 1 ? "" : "s"}`;
  const hours = Math.max(1, Math.floor(elapsedMs / 3_600_000));
  return `${hours} hora${hours === 1 ? "" : "s"}`;
}

export function formatNullableRate(rate: number | null): string {
  return rate === null ? "Ainda não há dados suficientes." : `${rate}%`;
}

import {
  externalHref,
  mailtoHref,
  resolveWhatsappTarget,
  telHref,
  whatsappHref,
  type HermesApprovalDTO,
  type HermesApproveActionInput,
  type HermesRejectActionInput
} from "@prospectflow/shared";
import { api } from "../lib/api.js";

export async function listHermesApprovals(): Promise<HermesApprovalDTO[]> {
  return (await api.get<HermesApprovalDTO[]>("/hermes/approvals")).data;
}

export async function analyzeOpportunity(opportunityId: string): Promise<HermesApprovalDTO> {
  return (await api.post<HermesApprovalDTO>(`/hermes/analyze/${opportunityId}`)).data;
}

export async function approveHermesAction(
  approvalId: string,
  input: HermesApproveActionInput
): Promise<HermesApprovalDTO> {
  return (await api.post<HermesApprovalDTO>(`/hermes/approvals/${approvalId}/approve`, input)).data;
}

export async function rejectHermesAction(
  approvalId: string,
  input: HermesRejectActionInput
): Promise<HermesApprovalDTO> {
  return (await api.post<HermesApprovalDTO>(`/hermes/approvals/${approvalId}/reject`, input)).data;
}

/**
 * Todos os links passam pelos construtores de @prospectflow/shared: eles são os
 * únicos que sabem que um telefone brasileiro precisa do 55 antes de virar um
 * wa.me, e que `tel:(11) 98765-4321` não é uma URI válida.
 */
export function hermesContactHref(approval: HermesApprovalDTO, message: string): string | null {
  const { company } = approval;
  switch (approval.decision.recommendedChannel) {
    case "WHATSAPP": {
      // O mesmo resolvedor que o decision-engine usou para escolher o canal —
      // se ele disse WHATSAPP, existe número aqui (inclusive o celular inferido).
      const target = resolveWhatsappTarget(company);
      return target ? whatsappHref(target.number, message) : null;
    }
    case "INSTAGRAM":
      return externalHref(company.instagramUrl);
    case "EMAIL":
      return mailtoHref(company.email, message);
    case "PHONE":
      return telHref(company.phone);
  }
}

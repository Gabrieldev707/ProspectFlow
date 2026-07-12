import type {
  HermesApprovalDTO,
  HermesApproveActionInput,
  HermesRejectActionInput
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

export function hermesContactHref(approval: HermesApprovalDTO, message: string): string | null {
  const encoded = encodeURIComponent(message);
  switch (approval.decision.recommendedChannel) {
    case "WHATSAPP": {
      const number = (approval.company.whatsapp ?? approval.company.phone ?? "").replace(/\D/g, "");
      return number ? `https://wa.me/${number}?text=${encoded}` : null;
    }
    case "INSTAGRAM":
      return approval.company.instagramUrl;
    case "EMAIL":
      return approval.company.email ? `mailto:${approval.company.email}?body=${encoded}` : null;
    case "PHONE": {
      const phone = approval.company.phone?.replace(/[^\d+]/g, "");
      return phone ? `tel:${phone}` : null;
    }
  }
}

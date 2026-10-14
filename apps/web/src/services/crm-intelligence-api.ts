import type {
  AIAnalysisDTO,
  CRMActivityDTO,
  CRMBoardColumnDTO,
  CompanyDTO,
  CompanyDetailDTO,
  CreateActivityInput,
  DashboardCitySliceDTO,
  DashboardFunnelStageDTO,
  DashboardRecentActivityDTO,
  DashboardServiceSliceDTO,
  DashboardSummaryDTO,
  GeneratedMessageDTO,
  ListActivitiesQuery,
  ListCompaniesQuery,
  ListOpportunitiesQuery,
  MessageChannel,
  MessageTone,
  OpportunityDTO,
  OpportunityDetailDTO,
  OpportunityListDTO,
  OpportunityTransitionOptionDTO,
  PaginatedDTO,
  TransitionOpportunityInput
} from "@prospectflow/shared";
import { api } from "../lib/api.js";

export function compactQueryParams<T extends object>(params: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== undefined && value !== null && value !== ""
    )
  ) as Partial<T>;
}

export async function listOpportunities(
  params: Partial<ListOpportunitiesQuery> = {}
): Promise<OpportunityListDTO> {
  return (
    await api.get<OpportunityListDTO>("/opportunities", {
      params: compactQueryParams(params)
    })
  ).data;
}

export async function getOpportunity(id: string): Promise<OpportunityDetailDTO> {
  return (await api.get<OpportunityDetailDTO>(`/opportunities/${id}`)).data;
}

export async function getOpportunityTransitions(
  id: string
): Promise<OpportunityTransitionOptionDTO[]> {
  return (
    await api.get<OpportunityTransitionOptionDTO[]>(
      `/opportunities/${id}/transitions`
    )
  ).data;
}

export async function updateOpportunityStatus(
  id: string,
  input: TransitionOpportunityInput
): Promise<OpportunityDTO> {
  return (
    await api.post<OpportunityDTO>(`/opportunities/${id}/status`, input)
  ).data;
}

export async function toggleOpportunityFavorite(
  id: string
): Promise<OpportunityDTO> {
  return (
    await api.post<OpportunityDTO>(`/opportunities/${id}/favorite`)
  ).data;
}

export async function getCRMBoard(): Promise<CRMBoardColumnDTO[]> {
  return (await api.get<CRMBoardColumnDTO[]>("/crm/board")).data;
}

export async function listActivities(
  params: Partial<ListActivitiesQuery> = {}
): Promise<PaginatedDTO<CRMActivityDTO>> {
  return (
    await api.get<PaginatedDTO<CRMActivityDTO>>("/crm/activities", {
      params: compactQueryParams(params)
    })
  ).data;
}

export async function createActivity(
  input: CreateActivityInput
): Promise<CRMActivityDTO> {
  return (await api.post<CRMActivityDTO>("/crm/activities", input)).data;
}

export async function listCompanies(
  params: Partial<ListCompaniesQuery> = {}
): Promise<PaginatedDTO<CompanyDTO>> {
  return (
    await api.get<PaginatedDTO<CompanyDTO>>("/companies", {
      params: compactQueryParams(params)
    })
  ).data;
}

export async function getCompany(id: string): Promise<CompanyDetailDTO> {
  return (await api.get<CompanyDetailDTO>(`/companies/${id}`)).data;
}

export async function getDashboardSummary(): Promise<DashboardSummaryDTO> {
  return (await api.get<DashboardSummaryDTO>("/dashboard/summary")).data;
}

export async function getDashboardFunnel(): Promise<DashboardFunnelStageDTO[]> {
  return (await api.get<DashboardFunnelStageDTO[]>("/dashboard/funnel")).data;
}

export async function getDashboardServices(): Promise<DashboardServiceSliceDTO[]> {
  return (await api.get<DashboardServiceSliceDTO[]>("/dashboard/services")).data;
}

export async function getDashboardCities(): Promise<DashboardCitySliceDTO[]> {
  return (await api.get<DashboardCitySliceDTO[]>("/dashboard/cities")).data;
}

export async function getRecentActivities(): Promise<
  DashboardRecentActivityDTO[]
> {
  return (
    await api.get<DashboardRecentActivityDTO[]>("/dashboard/recent-activities")
  ).data;
}

export async function generateOpportunityDiagnosis(
  id: string
): Promise<AIAnalysisDTO> {
  return (
    await api.post<AIAnalysisDTO>(`/opportunities/${id}/generate-analysis`)
  ).data;
}

export async function generateOpportunityMessage(
  id: string,
  input: { channel: MessageChannel; tone: MessageTone }
): Promise<GeneratedMessageDTO> {
  return (
    await api.post<GeneratedMessageDTO>(
      `/opportunities/${id}/generate-message`,
      input
    )
  ).data;
}

export async function generateOpportunityFollowUp(
  id: string,
  channel: MessageChannel
): Promise<{ message: string }> {
  return (
    await api.post<{ message: string }>(
      `/opportunities/${id}/generate-follow-up`,
      { channel }
    )
  ).data;
}

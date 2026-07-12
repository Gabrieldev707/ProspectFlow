import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient
} from "@tanstack/react-query";
import type {
  CreateActivityInput,
  ListActivitiesQuery,
  ListCompaniesQuery,
  ListOpportunitiesQuery,
  TransitionOpportunityInput
} from "@prospectflow/shared";
import {
  createActivity,
  getCompany,
  getCRMBoard,
  getDashboardCities,
  getDashboardFunnel,
  getDashboardServices,
  getDashboardSummary,
  getOpportunity,
  getOpportunityTransitions,
  getRecentActivities,
  listActivities,
  listCompanies,
  listOpportunities,
  updateOpportunityStatus
} from "../services/crm-intelligence-api.js";
import { queryKeys } from "./query-keys.js";

export interface UpdateOpportunityStatusVariables {
  opportunityId: string;
  companyId?: string;
  input: TransitionOpportunityInput;
  activities?: Array<Omit<CreateActivityInput, "opportunityId">>;
}

export async function performOpportunityStatusUpdate({
  opportunityId,
  input,
  activities = []
}: UpdateOpportunityStatusVariables) {
  const opportunity = await updateOpportunityStatus(opportunityId, input);
  try {
    for (const activity of activities) {
      await createActivity({ ...activity, opportunityId });
    }
  } catch {
    throw new Error(
      "O status foi atualizado, mas uma atividade complementar não pôde ser registrada."
    );
  }
  return opportunity;
}

export async function invalidateCRMIntelligence(
  queryClient: QueryClient,
  opportunityId?: string,
  companyId?: string
): Promise<void> {
  const invalidations = [
    queryClient.invalidateQueries({ queryKey: queryKeys.opportunities.all }),
    queryClient.invalidateQueries({ queryKey: queryKeys.crm.all }),
    queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all })
  ];
  if (opportunityId) {
    invalidations.push(
      queryClient.invalidateQueries({
        queryKey: queryKeys.opportunities.detail(opportunityId)
      }),
      queryClient.invalidateQueries({
        queryKey: queryKeys.opportunities.transitions(opportunityId)
      }),
      queryClient.invalidateQueries({
        queryKey: queryKeys.crm.activities({ opportunityId })
      })
    );
  }
  if (companyId) {
    invalidations.push(
      queryClient.invalidateQueries({ queryKey: queryKeys.companies.detail(companyId) })
    );
  }
  await Promise.all(invalidations);
}

export function useDashboardSummary() {
  return useQuery({
    queryKey: queryKeys.dashboard.summary,
    queryFn: getDashboardSummary
  });
}

export function useDashboardFunnel() {
  return useQuery({
    queryKey: queryKeys.dashboard.funnel,
    queryFn: getDashboardFunnel
  });
}

export function useDashboardServices() {
  return useQuery({
    queryKey: queryKeys.dashboard.services,
    queryFn: getDashboardServices
  });
}

export function useDashboardCities() {
  return useQuery({
    queryKey: queryKeys.dashboard.cities,
    queryFn: getDashboardCities
  });
}

export function useRecentActivities() {
  return useQuery({
    queryKey: queryKeys.dashboard.recentActivities,
    queryFn: getRecentActivities
  });
}

export function useOpportunities(params: Partial<ListOpportunitiesQuery>) {
  return useQuery({
    queryKey: queryKeys.opportunities.list(params),
    queryFn: () => listOpportunities(params)
  });
}

export function useOpportunity(id: string) {
  return useQuery({
    queryKey: queryKeys.opportunities.detail(id),
    queryFn: () => getOpportunity(id),
    enabled: Boolean(id)
  });
}

export function useOpportunityTransitions(id: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.opportunities.transitions(id),
    queryFn: () => getOpportunityTransitions(id),
    enabled: Boolean(id) && enabled,
    staleTime: 0
  });
}

export function useUpdateOpportunityStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: performOpportunityStatusUpdate,
    onSettled: async (_data, _error, variables) => {
      await invalidateCRMIntelligence(
        queryClient,
        variables.opportunityId,
        variables.companyId
      );
    }
  });
}

export function useCRMBoard() {
  return useQuery({
    queryKey: queryKeys.crm.board,
    queryFn: getCRMBoard
  });
}

export function useActivities(params: Partial<ListActivitiesQuery>, enabled = true) {
  return useQuery({
    queryKey: queryKeys.crm.activities(params),
    queryFn: () => listActivities(params),
    enabled
  });
}

export function useCompanies(params: Partial<ListCompaniesQuery>) {
  return useQuery({
    queryKey: queryKeys.companies.list(params),
    queryFn: () => listCompanies(params)
  });
}

export function useCompany(id: string) {
  return useQuery({
    queryKey: queryKeys.companies.detail(id),
    queryFn: () => getCompany(id),
    enabled: Boolean(id)
  });
}

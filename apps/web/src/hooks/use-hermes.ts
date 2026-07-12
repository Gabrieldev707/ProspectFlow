import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { HermesApproveActionInput, HermesRejectActionInput } from "@prospectflow/shared";
import {
  analyzeOpportunity,
  approveHermesAction,
  listHermesApprovals,
  rejectHermesAction
} from "../services/hermes-api.js";
import { queryKeys } from "./query-keys.js";

async function invalidateHermesFlow(queryClient: ReturnType<typeof useQueryClient>) {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.hermes.all }),
    queryClient.invalidateQueries({ queryKey: queryKeys.opportunities.all }),
    queryClient.invalidateQueries({ queryKey: queryKeys.crm.all }),
    queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all })
  ]);
}

export function useHermesApprovals() {
  return useQuery({
    queryKey: queryKeys.hermes.approvals,
    queryFn: listHermesApprovals,
    refetchInterval: 30_000
  });
}

export function useAnalyzeOpportunity() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ["hermes", "analyze"],
    mutationFn: analyzeOpportunity,
    onSuccess: async () => invalidateHermesFlow(queryClient)
  });
}

export function useApproveAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ["hermes", "approve"],
    mutationFn: ({ approvalId, input }: { approvalId: string; input: HermesApproveActionInput }) =>
      approveHermesAction(approvalId, input),
    onSuccess: async () => invalidateHermesFlow(queryClient)
  });
}

export function useRejectAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ["hermes", "reject"],
    mutationFn: ({ approvalId, input }: { approvalId: string; input: HermesRejectActionInput }) =>
      rejectHermesAction(approvalId, input),
    onSuccess: async () => invalidateHermesFlow(queryClient)
  });
}

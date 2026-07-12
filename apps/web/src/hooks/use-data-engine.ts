import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { DataEnrichInput, MarketRadarScanInput } from "@prospectflow/shared";
import {
  clearMarketRadarHistory,
  enrichCompany,
  getMarketRadarJobStatus,
  listCompanyEvidence,
  listMarketRadarResults,
  listRadarCompanies,
  startMarketRadarScan
} from "../services/data-engine-api.js";
import { queryKeys } from "./query-keys.js";

export interface RadarDiscoverQuery {
  city: string;
  categories: string[];
  calculatedFrom: Date;
}

export function useRadarResults(
  params: RadarDiscoverQuery | null,
  expectedResults: number,
  keepPolling = false,
  stopPolling = false
) {
  const segment = params?.categories.join("|") ?? "";
  return useQuery({
    queryKey: queryKeys.radar.discover(params?.city ?? "", segment),
    queryFn: () => listMarketRadarResults(params!),
    enabled: Boolean(params),
    staleTime: 0,
    refetchInterval: (query) => {
      const resultCount = query.state.data?.length ?? 0;
      return params && !stopPolling && (resultCount < expectedResults || keepPolling)
        ? 2_500
        : false;
    }
  });
}

export function useRadarJobStatus(jobId: string | null) {
  return useQuery({
    queryKey: ["radar-job", jobId],
    queryFn: () => getMarketRadarJobStatus(jobId!),
    enabled: Boolean(jobId),
    staleTime: 0,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status === "COMPLETED" || status === "FAILED" ? false : 1_500;
    }
  });
}

export function useStartRadarScan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ["radar-scan"],
    mutationFn: (input: MarketRadarScanInput) => startMarketRadarScan(input),
    onSuccess: async (_data, input) => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.radar.discover(input.city, input.categories.join("|"))
      });
      await queryClient.invalidateQueries({ queryKey: queryKeys.credits.all });
    }
  });
}

export function useRadarCompanies(runToken: string | null, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.radar.companies(runToken ?? ""),
    queryFn: () => listRadarCompanies(runToken!),
    enabled: enabled && Boolean(runToken),
    staleTime: 0,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return enabled && status !== "COMPLETED" && status !== "FAILED"
        ? 4_000
        : false;
    }
  });
}

export function useClearRadarHistory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ["radar-clear-history"],
    mutationFn: clearMarketRadarHistory,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.radar.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.companies.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.opportunities.all }),
        queryClient.invalidateQueries({ queryKey: ["searches"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] })
      ]);
    }
  });
}

export function useEnrichCompany() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ["radar-enrich"],
    mutationFn: (input: DataEnrichInput) => enrichCompany(input),
    onSettled: async (_data, _error, input) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.radar.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.companies.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.radar.evidence(input.companyId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.credits.all })
      ]);
    }
  });
}

export function useCompanyEvidence(companyId: string | null) {
  return useQuery({
    queryKey: queryKeys.radar.evidence(companyId ?? ""),
    queryFn: () => listCompanyEvidence(companyId!, { page: 1, perPage: 100 }),
    enabled: Boolean(companyId)
  });
}

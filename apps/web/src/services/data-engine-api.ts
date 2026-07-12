import type {
  CompanyDTO,
  CompanyEvidenceDTO,
  DataDiscoverInput,
  DataEnrichInput,
  ListEvidenceQuery,
  MarketOpportunityDTO,
  MarketRadarJobStatusDTO,
  MarketRadarScanInput,
  PaginatedDTO,
  SearchDTO
} from "@prospectflow/shared";
import { api } from "../lib/api.js";
import { compactQueryParams } from "./crm-intelligence-api.js";

export interface RadarScanResponse {
  enqueued: true;
  jobId: string;
  runToken: string;
}

export interface EnrichmentResponse {
  enqueued: boolean;
  jobId?: string;
}

export interface RadarResultsParams {
  city: string;
  categories: string[];
  calculatedFrom?: Date;
  limit?: number;
}

export interface RadarCompanyResult {
  company: CompanyDTO;
  radarCategory: string;
}

export async function discoverCompanies(
  input: DataDiscoverInput
): Promise<{ search: SearchDTO }> {
  return (await api.post<{ search: SearchDTO }>("/data/discover", input)).data;
}

export async function startMarketRadarScan(
  input: MarketRadarScanInput
): Promise<RadarScanResponse> {
  return (
    await api.post<RadarScanResponse>("/data/market-radar/scan", input)
  ).data;
}

export async function getMarketRadarJobStatus(
  jobId: string
): Promise<MarketRadarJobStatusDTO> {
  return (
    await api.get<MarketRadarJobStatusDTO>(`/data/market-radar/jobs/${jobId}`)
  ).data;
}

export async function listMarketRadarResults(
  params: RadarResultsParams
): Promise<MarketOpportunityDTO[]> {
  return (
    await api.get<MarketOpportunityDTO[]>("/data/market-radar/results", {
      params: {
        city: params.city,
        categories: params.categories.join(","),
        calculatedFrom: params.calculatedFrom?.toISOString(),
        limit: params.limit ?? params.categories.length
      }
    })
  ).data;
}

export async function enrichCompany(
  input: DataEnrichInput
): Promise<EnrichmentResponse> {
  return (await api.post<EnrichmentResponse>("/data/enrich", input)).data;
}

export async function listCompanyEvidence(
  companyId: string,
  params: Partial<ListEvidenceQuery> = {}
): Promise<PaginatedDTO<CompanyEvidenceDTO>> {
  return (
    await api.get<PaginatedDTO<CompanyEvidenceDTO>>(
      `/data/evidence/${companyId}`,
      { params: compactQueryParams(params) }
    )
  ).data;
}

export async function listRadarCompanies(
  city: string,
  categories: string[]
): Promise<RadarCompanyResult[]> {
  const responses = await Promise.all(
    categories.map((category) =>
      api.get<PaginatedDTO<CompanyDTO>>("/companies", {
        params: { city, category, page: 1, perPage: 100, sortBy: "createdAt", sortOrder: "desc" }
      })
    )
  );
  const byId = new Map<string, RadarCompanyResult>();
  for (const [index, response] of responses.entries()) {
    for (const company of response.data.items) {
      if (!byId.has(company.id)) {
        byId.set(company.id, {
          company,
          radarCategory: categories[index] ?? company.category ?? "Categoria vencedora"
        });
      }
    }
  }
  return [...byId.values()];
}

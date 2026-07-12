import { afterEach, describe, expect, it } from "vitest";
import type { AxiosAdapter } from "axios";
import { api } from "../lib/api.js";
import {
  compactQueryParams,
  getCompany,
  getCRMBoard,
  getDashboardFunnel,
  getDashboardSummary,
  getOpportunity,
  getOpportunityTransitions,
  getRecentActivities,
  listCompanies,
  listOpportunities,
  updateOpportunityStatus
} from "./crm-intelligence-api.js";

const originalAdapter = api.defaults.adapter;

afterEach(() => {
  api.defaults.adapter = originalAdapter;
});

describe("CRM intelligence API client", () => {
  it("usa os caminhos reais e remove querystrings vazias", async () => {
    const calls: Array<{ url?: string; method?: string; params?: unknown }> = [];
    const adapter: AxiosAdapter = async (config) => {
      calls.push({ url: config.url, method: config.method, params: config.params });
      const listResponse = { items: [], page: 1, perPage: 20, total: 0, totalPages: 0 };
      return {
        data: config.url?.includes("/transitions") ? [] : config.url === "/opportunities" || config.url === "/companies" ? listResponse : {},
        status: 200,
        statusText: "OK",
        headers: {},
        config
      };
    };
    api.defaults.adapter = adapter;

    await listOpportunities({ page: 1, search: undefined, city: "" });
    await getOpportunity("opp-1");
    await getOpportunityTransitions("opp-1");
    await updateOpportunityStatus("opp-1", { to: "REVIEWED", confirmed: false });
    await getCRMBoard();
    await listCompanies({ page: 1, district: undefined });
    await getCompany("company-1");
    await getDashboardSummary();
    await getDashboardFunnel();
    await getRecentActivities();

    expect(calls.map((call) => call.url)).toEqual([
      "/opportunities",
      "/opportunities/opp-1",
      "/opportunities/opp-1/transitions",
      "/opportunities/opp-1/status",
      "/crm/board",
      "/companies",
      "/companies/company-1",
      "/dashboard/summary",
      "/dashboard/funnel",
      "/dashboard/recent-activities"
    ]);
    expect(calls[0]?.params).toEqual({ page: 1 });
  });

  it("preserva filtros combinados válidos", () => {
    expect(compactQueryParams({
      search: "",
      district: "Moema",
      minScore: 70,
      hasWhatsapp: false,
      confidence: "HIGH",
      optional: undefined
    })).toEqual({
      district: "Moema",
      minScore: 70,
      hasWhatsapp: false,
      confidence: "HIGH"
    });
  });
});

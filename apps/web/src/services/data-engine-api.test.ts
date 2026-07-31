import { afterEach, describe, expect, it } from "vitest";
import type { AxiosAdapter } from "axios";
import { api } from "../lib/api.js";
import {
  clearMarketRadarHistory,
  enrichCompany,
  getMarketRadarJobStatus,
  listCompanyEvidence,
  listMarketRadarResults,
  listRadarCompanies,
  startMarketRadarScan
} from "./data-engine-api.js";

const originalAdapter = api.defaults.adapter;

afterEach(() => {
  api.defaults.adapter = originalAdapter;
});

describe("Data Engine API client", () => {
  it("uses the authenticated Radar, enrichment and evidence routes", async () => {
    const calls: Array<{ url?: string; method?: string; params?: unknown; data?: unknown }> = [];
    const adapter: AxiosAdapter = async (config) => {
      calls.push({ url: config.url, method: config.method, params: config.params, data: config.data });
      return {
        data: config.url?.includes("/evidence/")
          ? { items: [], page: 1, perPage: 100, total: 0, totalPages: 1 }
          : config.url?.includes("/results")
            ? []
            : { enqueued: true, jobId: "job-1", runToken: "run-1" },
        status: 200,
        statusText: "OK",
        headers: {},
        config
      };
    };
    api.defaults.adapter = adapter;

    await startMarketRadarScan({
      country: "Brasil",
      state: "SP",
      city: "São Paulo",
      district: null,
      radiusKm: 10,
      categories: ["Clínicas", "Odontologia"],
      sampleSize: 15,
      deepEnrichmentTopCategories: 0
    });
    await listMarketRadarResults({
      city: "São Paulo",
      categories: ["Clínicas", "Odontologia"],
      calculatedFrom: new Date("2026-07-12T12:00:00.000Z")
    });
    await getMarketRadarJobStatus("radar-job-1");
    await listRadarCompanies("1058f4ba-f5e4-4f35-9ad0-cb20fa3705cf");
    await enrichCompany({ companyId: "company-1" });
    await listCompanyEvidence("company-1", { page: 1, perPage: 100 });
    await clearMarketRadarHistory();

    expect(calls.map((call) => [call.method, call.url])).toEqual([
      ["post", "/data/market-radar/scan"],
      ["get", "/data/market-radar/results"],
      ["get", "/data/market-radar/jobs/radar-job-1"],
      ["get", "/data/market-radar/runs/1058f4ba-f5e4-4f35-9ad0-cb20fa3705cf/companies"],
      ["post", "/data/enrich"],
      ["get", "/data/evidence/company-1"],
      ["delete", "/data/market-radar/history"]
    ]);
    expect(calls[1]?.params).toEqual({
      city: "São Paulo",
      categories: "Clínicas,Odontologia",
      calculatedFrom: "2026-07-12T12:00:00.000Z",
      limit: 2
    });
  });
});

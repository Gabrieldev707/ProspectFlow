import { describe, expect, it } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { invalidateCRMIntelligence } from "./use-crm-intelligence.js";
import { queryKeys } from "./query-keys.js";

describe("CRM intelligence query keys", () => {
  it("mantém chaves determinísticas por recurso e filtro", () => {
    expect(queryKeys.opportunities.list({ page: 2, district: "Moema" })).toEqual([
      "opportunities",
      "list",
      { page: 2, district: "Moema" }
    ]);
    expect(queryKeys.companies.detail("company-1")).toEqual([
      "companies",
      "detail",
      "company-1"
    ]);
    expect(queryKeys.radar.discover("São Paulo", "Clínicas|Odontologia")).toEqual([
      "radar-discover",
      "São Paulo",
      "Clínicas|Odontologia"
    ]);
    expect(queryKeys.radar.companies("São Paulo", ["Odontologia", "Clínicas"])).toEqual([
      "radar",
      "companies",
      "São Paulo",
      ["Clínicas", "Odontologia"]
    ]);
  });

  it("invalida dashboard, CRM, oportunidade, histórico e empresa após status", async () => {
    const client = new QueryClient();
    const keys = [
      queryKeys.dashboard.summary,
      queryKeys.crm.board,
      queryKeys.crm.activities({ opportunityId: "opp-1" }),
      queryKeys.opportunities.detail("opp-1"),
      queryKeys.opportunities.transitions("opp-1"),
      queryKeys.companies.detail("company-1")
    ];
    for (const key of keys) client.setQueryData(key, { ok: true });

    await invalidateCRMIntelligence(client, "opp-1", "company-1");

    for (const key of keys) {
      expect(client.getQueryState(key)?.isInvalidated).toBe(true);
    }
  });
});

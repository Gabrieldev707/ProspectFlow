import { describe, expect, it } from "vitest";
import {
  listCompaniesQuerySchema,
  listOpportunitiesQuerySchema
} from "./schemas.js";

describe("advanced list query schemas", () => {
  it("trata querystrings vazias como filtros ausentes", () => {
    const companies = listCompaniesQuerySchema.parse({
      page: "",
      city: "",
      minRating: "",
      analyzed: ""
    });
    const opportunities = listOpportunitiesQuerySchema.parse({
      minScore: "",
      status: "",
      confidence: "",
      lastActivityFrom: ""
    });

    expect(companies).toMatchObject({ page: 1, perPage: 20 });
    expect(companies.city).toBeUndefined();
    expect(companies.minRating).toBeUndefined();
    expect(opportunities).toMatchObject({
      page: 1,
      perPage: 20,
      sortBy: "score",
      sortOrder: "desc"
    });
    expect(opportunities.status).toBeUndefined();
  });

  it("rejeita intervalo de score invertido", () => {
    const result = listOpportunitiesQuerySchema.safeParse({
      minScore: "80",
      maxScore: "20"
    });

    expect(result.success).toBe(false);
  });
});

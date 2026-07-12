import { describe, expect, it } from "vitest";
import { safeJobId } from "./queues.js";

describe("safeJobId", () => {
  it("removes BullMQ-reserved separators without losing deterministic identity", () => {
    expect(safeJobId("enrich_search_company_uuid:odontologia"))
      .toBe("enrich_search_company_uuid_odontologia");
    expect(safeJobId("finalize/search:run token"))
      .toBe("finalize_search_run_token");
  });
});

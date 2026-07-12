import { describe, expect, it, vi } from "vitest";
import { SerperBudgetGuard } from "./serper-budget.js";

describe("SerperBudgetGuard", () => {
  it("reserves at most the provider budget atomically", async () => {
    const evalMock = vi.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(0);
    const guard = new SerperBudgetGuard({ eval: evalMock });

    await expect(guard.reserve("company-1", 2)).resolves.toBe(true);
    await expect(guard.reserve("company-1", 2)).resolves.toBe(false);
    expect(evalMock).toHaveBeenCalledWith(
      expect.any(String),
      1,
      "prospectflow:serper-budget:company-1",
      "2",
      "2",
      "86400"
    );
  });
});

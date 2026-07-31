import { describe, expect, it, vi } from "vitest";
import { SerperBudgetGuard } from "./serper-budget.js";

describe("SerperBudgetGuard", () => {
  it("reserves at most the provider budget atomically", async () => {
    // Sequência de chamadas ao Redis por reserve(), sem teto global:
    //   1) leitura da chave da empresa (0 = nunca consultada)
    //   2) reserva da chave da empresa
    const evalMock = vi
      .fn()
      .mockResolvedValueOnce("0") // leitura: empresa livre
      .mockResolvedValueOnce(1) //  reserva concedida
      .mockResolvedValueOnce("2"); // leitura: empresa já consumiu
    const guard = new SerperBudgetGuard({ eval: evalMock });

    await expect(guard.reserve("company-1", 2)).resolves.toEqual({
      allowed: true,
      reason: "OK"
    });
    await expect(guard.reserve("company-1", 2)).resolves.toEqual({
      allowed: false,
      reason: "COMPANY_ALREADY_SPENT"
    });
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

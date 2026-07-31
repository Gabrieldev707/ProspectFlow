import { describe, expect, it } from "vitest";
import { SerperBudgetGuard } from "./serper-budget.js";

/**
 * O guard por empresa impede repetir a MESMA empresa, mas nao impedia uma
 * varredura grande consumir a conta inteira do Serper. Credito acabado no meio
 * da operacao e pior que varredura menor: o lead entra sem a confirmacao de
 * ausencia de site, que e o proprio argumento de venda.
 */
class RedisFake {
  private readonly store = new Map<string, number>();

  async eval(script: string, _n: number, key: string, ...args: string[]) {
    if (script.includes("return redis.call('GET'")) {
      return String(this.store.get(key) ?? 0);
    }
    const amount = Number(args[0]);
    const limit = Number(args[1]);
    const current = this.store.get(key) ?? 0;
    if (script.includes("if limit <= 0 then return 1 end") && limit <= 0) return 1;
    if (current + amount > limit) return 0;
    this.store.set(key, current + amount);
    return 1;
  }
}

describe("teto diario global do Serper", () => {
  it("bloqueia quando o orcamento do dia acaba", async () => {
    const guard = new SerperBudgetGuard(new RedisFake(), 86_400, 6);

    // 6 creditos, 2 por empresa => 3 empresas passam.
    expect(await guard.reserve("empresa-1", 2)).toBe(true);
    expect(await guard.reserve("empresa-2", 2)).toBe(true);
    expect(await guard.reserve("empresa-3", 2)).toBe(true);
    expect(await guard.reserve("empresa-4", 2)).toBe(false);
  });

  it("limite 0 mantem o comportamento anterior — sem teto", async () => {
    const guard = new SerperBudgetGuard(new RedisFake(), 86_400, 0);
    for (let i = 0; i < 50; i++) {
      expect(await guard.reserve(`empresa-${i}`, 2)).toBe(true);
    }
  });

  it("empresa ja consultada hoje nao consome credito de novo", async () => {
    const guard = new SerperBudgetGuard(new RedisFake(), 86_400, 100);
    expect(await guard.reserve("mesma-empresa", 2)).toBe(true);
    expect(await guard.reserve("mesma-empresa", 2)).toBe(false);
  });

  it("informa quanto ja foi gasto hoje", async () => {
    const guard = new SerperBudgetGuard(new RedisFake(), 86_400, 100);
    expect(await guard.usedToday()).toBe(0);
    await guard.reserve("empresa-1", 2);
    await guard.reserve("empresa-2", 2);
    expect(await guard.usedToday()).toBe(4);
  });
});

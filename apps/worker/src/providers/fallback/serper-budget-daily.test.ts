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
    expect((await guard.reserve("empresa-1", 2)).allowed).toBe(true);
    expect((await guard.reserve("empresa-2", 2)).allowed).toBe(true);
    expect((await guard.reserve("empresa-3", 2)).allowed).toBe(true);
    expect(await guard.reserve("empresa-4", 2)).toEqual({ allowed: false, reason: "DAILY_LIMIT_REACHED" });
  });

  it("limite 0 mantem o comportamento anterior — sem teto", async () => {
    const guard = new SerperBudgetGuard(new RedisFake(), 86_400, 0);
    for (let i = 0; i < 50; i++) {
      expect((await guard.reserve(`empresa-${i}`, 2)).allowed).toBe(true);
    }
  });

  it("empresa ja consultada hoje nao consome credito de novo", async () => {
    const guard = new SerperBudgetGuard(new RedisFake(), 86_400, 100);
    expect((await guard.reserve("mesma-empresa", 2)).allowed).toBe(true);
    expect(await guard.reserve("mesma-empresa", 2)).toEqual({ allowed: false, reason: "COMPANY_ALREADY_SPENT" });
  });

  it("informa quanto ja foi gasto hoje", async () => {
    const guard = new SerperBudgetGuard(new RedisFake(), 86_400, 100);
    expect(await guard.usedToday()).toBe(0);
    await guard.reserve("empresa-1", 2);
    await guard.reserve("empresa-2", 2);
    expect(await guard.usedToday()).toBe(4);
  });
});

/**
 * O enriquecimento por /places sai da MESMA conta paga que a busca de site,
 * e so a segunda era contada. `--limit` protege UMA rodada; o dia ficava
 * descoberto, e cinco rodadas de 500 passavam de 2.500 sem nada avisar.
 */
describe("reserveGlobal — gasto que nao e busca de site", () => {
  it("consome do mesmo teto do dia que a busca de site", async () => {
    const guard = new SerperBudgetGuard(new RedisFake(), 86_400, 10);

    await guard.reserve("empresa-1", 2); // busca de site: 2
    await guard.reserveGlobal(1); //        places: 1
    await guard.reserveGlobal(1); //        places: 1

    // Um contador que ignora metade do gasto e pior que nenhum: parece
    // controle e nao e.
    expect(await guard.usedToday()).toBe(4);
  });

  it("recusa quando o dia acaba, e diz que foi o dia", async () => {
    const guard = new SerperBudgetGuard(new RedisFake(), 86_400, 2);
    expect((await guard.reserveGlobal(1)).allowed).toBe(true);
    expect((await guard.reserveGlobal(1)).allowed).toBe(true);
    expect(await guard.reserveGlobal(1)).toEqual({
      allowed: false,
      reason: "DAILY_LIMIT_REACHED"
    });
  });

  it("NAO queima a marca da empresa — as duas verificacoes sao diferentes", async () => {
    const guard = new SerperBudgetGuard(new RedisFake(), 86_400, 100);

    await guard.reserveGlobal(1); // enriquecimento por /places

    // A marca por empresa existe para "nao repetir a MESMA busca". Se o
    // /places a queimasse, a empresa nunca mais receberia a busca de site —
    // uma verificacao cancelando a outra.
    expect((await guard.reserve("empresa-1", 2)).allowed).toBe(true);
  });

  it("sem teto configurado, nao bloqueia", async () => {
    const guard = new SerperBudgetGuard(new RedisFake(), 86_400, 0);
    for (let i = 0; i < 30; i++) {
      expect((await guard.reserveGlobal(1)).allowed).toBe(true);
    }
  });
});

/**
 * Regressao do bug que este guard causou ao ser adicionado.
 *
 * O guard antigo era so por empresa, entao a unica recusa possivel significava
 * "ja pesquisei esta empresa" — e o chamador, corretamente, marcava a ausencia
 * de site como verificada. Ao introduzir o teto global, a MESMA recusa passou a
 * significar tambem "o orcamento acabou e ninguem pesquisou", e o chamador
 * seguiu marcando como verificada.
 *
 * Resultado medido em producao: 75 empresas marcadas "sem site confirmado" sem
 * uma unica consulta ao Serper — exatamente a afirmacao falsa que o produto
 * inteiro existe para evitar.
 */
describe("motivo da recusa distingue os dois casos", () => {
  it("orcamento esgotado nao pode ser confundido com empresa ja pesquisada", async () => {
    const guard = new SerperBudgetGuard(new RedisFake(), 86_400, 2);

    const primeira = await guard.reserve("empresa-a", 2);
    expect(primeira).toEqual({ allowed: true, reason: "OK" });

    // Empresa NOVA, recusada por falta de orcamento: nada foi verificado.
    const semOrcamento = await guard.reserve("empresa-b", 2);
    expect(semOrcamento.reason).toBe("DAILY_LIMIT_REACHED");

    // Empresa JA pesquisada: a verificacao existe, so nao se repete.
    const repetida = await guard.reserve("empresa-a", 2);
    expect(repetida.reason).toBe("COMPANY_ALREADY_SPENT");

    expect(semOrcamento.reason).not.toBe(repetida.reason);
  });
});

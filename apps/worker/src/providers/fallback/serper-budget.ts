interface RedisEvalClient {
  eval(script: string, numberOfKeys: number, ...args: string[]): Promise<unknown>;
}

const RESERVE_SCRIPT = `
local current = tonumber(redis.call('GET', KEYS[1]) or '0')
local amount = tonumber(ARGV[1])
local limit = tonumber(ARGV[2])
if current + amount > limit then return 0 end
redis.call('SET', KEYS[1], current + amount, 'EX', ARGV[3])
return 1
`;

/**
 * Teto DIÁRIO GLOBAL, em consultas.
 *
 * O guard por empresa impede repetir a mesma empresa, mas não impede uma
 * varredura de 300 cidades consumir a conta inteira — e crédito de Serper
 * acabado no meio da operação significa lead entrando sem a confirmação de
 * ausência de site, que é justamente o argumento de venda.
 *
 * A chave é por DIA (UTC): o contador zera sozinho e não precisa de manutenção.
 */
const GLOBAL_RESERVE_SCRIPT = `
local current = tonumber(redis.call('GET', KEYS[1]) or '0')
local amount = tonumber(ARGV[1])
local limit = tonumber(ARGV[2])
if limit <= 0 then return 1 end
if current + amount > limit then return 0 end
redis.call('SET', KEYS[1], current + amount, 'EX', ARGV[3])
return 1
`;

function todayKey(): string {
  return `prospectflow:serper-daily:${new Date().toISOString().slice(0, 10)}`;
}

/**
 * POR QUE A RECUSA PRECISA DE MOTIVO, e não de um `false` só.
 *
 * As duas recusas significam coisas OPOSTAS para o consumidor:
 *
 *   COMPANY_ALREADY_SPENT — esta empresa JÁ foi pesquisada (hoje ou antes).
 *     A ausência de site continua verificada; não repetir só evita gasto.
 *
 *   DAILY_LIMIT_REACHED   — o orçamento do dia acabou e esta empresa NUNCA foi
 *     pesquisada. Nada foi verificado, e tratá-la como "sem site" produz o
 *     argumento de venda mais perigoso que existe: afirmar ausência que ninguém
 *     conferiu.
 *
 * Um booleano único fazia o chamador colapsar os dois casos — e foi exatamente
 * isso que marcou 75 empresas como "sem site confirmado" sem nenhuma busca.
 */
export type BudgetRefusal = "COMPANY_ALREADY_SPENT" | "DAILY_LIMIT_REACHED";

export interface BudgetDecision {
  allowed: boolean;
  reason: "OK" | BudgetRefusal;
}

export class SerperBudgetGuard {
  constructor(
    private readonly redis: RedisEvalClient,
    private readonly ttlSeconds = 86_400,
    /** 0 = sem teto global (comportamento anterior). */
    private readonly dailyLimit = 0
  ) {}

  /**
   * Reserva primeiro no teto global, depois no da empresa.
   *
   * A ordem importa: se o global estourou, nem chega a marcar a empresa como
   * consultada — assim ela continua elegível quando o orçamento renovar, em vez
   * de ficar queimada por uma consulta que nunca aconteceu.
   */
  async reserve(companyId: string, amount = 2): Promise<BudgetDecision> {
    const companyKey = `prospectflow:serper-budget:${companyId}`;

    // A empresa é consultada ANTES do teto global, e sem consumir nada.
    //
    // Ordem inversa (global primeiro) fazia uma empresa JÁ PESQUISADA receber
    // DAILY_LIMIT_REACHED quando o orçamento acabava — e o chamador rebaixava
    // para UNKNOWN uma ausência que já estava verificada, perdendo trabalho
    // pago. Saber que ela já foi pesquisada não custa crédito nenhum.
    const alreadySpent = Number(
      await this.redis.eval("return redis.call('GET', KEYS[1]) or '0'", 1, companyKey)
    );
    if (alreadySpent > 0) {
      return { allowed: false, reason: "COMPANY_ALREADY_SPENT" };
    }

    // Só agora o teto global entra: se estourou, a empresa continua sem marca e
    // volta a ser elegível quando o orçamento renovar.
    if (this.dailyLimit > 0) {
      const globalOk = await this.redis.eval(
        GLOBAL_RESERVE_SCRIPT,
        1,
        todayKey(),
        String(amount),
        String(this.dailyLimit),
        String(this.ttlSeconds)
      );
      if (Number(globalOk) !== 1) {
        return { allowed: false, reason: "DAILY_LIMIT_REACHED" };
      }
    }

    const result = await this.redis.eval(
      RESERVE_SCRIPT,
      1,
      companyKey,
      String(amount),
      "2",
      String(this.ttlSeconds)
    );
    return Number(result) === 1
      ? { allowed: true, reason: "OK" }
      : { allowed: false, reason: "COMPANY_ALREADY_SPENT" };
  }

  /**
   * Reserva SÓ no teto do dia, sem marcar a empresa como pesquisada.
   *
   * O enriquecimento por /places e a busca de site por /search saem da MESMA
   * conta paga, e até aqui só a segunda era contada — `usedToday()` respondia
   * um número menor que o gasto real, que é o pior tipo de contador: parece
   * controle e não é.
   *
   * A marca por empresa fica de fora de propósito. Ela existe para "não repetir
   * a mesma busca"; se o /places a queimasse, a empresa nunca mais receberia a
   * busca de site — duas verificações diferentes, uma cancelando a outra.
   */
  async reserveGlobal(amount: number): Promise<BudgetDecision> {
    if (this.dailyLimit <= 0) return { allowed: true, reason: "OK" };

    const ok = await this.redis.eval(
      GLOBAL_RESERVE_SCRIPT,
      1,
      todayKey(),
      String(amount),
      String(this.dailyLimit),
      String(this.ttlSeconds)
    );
    return Number(ok) === 1
      ? { allowed: true, reason: "OK" }
      : { allowed: false, reason: "DAILY_LIMIT_REACHED" };
  }

  /** Quanto já foi consumido hoje — para exibir antes de autorizar uma varredura. */
  async usedToday(): Promise<number> {
    const value = await this.redis.eval(
      "return redis.call('GET', KEYS[1]) or '0'",
      1,
      todayKey()
    );
    return Number(value) || 0;
  }
}

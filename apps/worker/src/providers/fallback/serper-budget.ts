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
  async reserve(companyId: string, amount = 2): Promise<boolean> {
    if (this.dailyLimit > 0) {
      const globalOk = await this.redis.eval(
        GLOBAL_RESERVE_SCRIPT,
        1,
        todayKey(),
        String(amount),
        String(this.dailyLimit),
        String(this.ttlSeconds)
      );
      if (Number(globalOk) !== 1) return false;
    }

    const result = await this.redis.eval(
      RESERVE_SCRIPT,
      1,
      `prospectflow:serper-budget:${companyId}`,
      String(amount),
      "2",
      String(this.ttlSeconds)
    );
    return Number(result) === 1;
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

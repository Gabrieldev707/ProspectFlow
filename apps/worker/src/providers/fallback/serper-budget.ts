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

export class SerperBudgetGuard {
  constructor(
    private readonly redis: RedisEvalClient,
    private readonly ttlSeconds = 86_400
  ) {}

  async reserve(companyId: string, amount = 2): Promise<boolean> {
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
}

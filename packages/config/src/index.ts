import { z } from "zod";

/**
 * Central environment configuration for server-side apps (api and worker).
 * Never import this package from the frontend.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),

  DATABASE_URL: z
    .string()
    .default("postgresql://postgres:postgres@localhost:5432/prospectflow"),
  REDIS_URL: z.string().default("redis://localhost:6379"),

  API_PORT: z.coerce.number().int().positive().default(3333),
  WEB_PORT: z.coerce.number().int().positive().default(5173),

  JWT_SECRET: z.string().min(1).default("change-me"),
  JWT_REFRESH_SECRET: z.string().min(1).default("change-me-too"),
  JWT_EXPIRES_IN: z.string().default("15m"),
  JWT_REFRESH_EXPIRES_IN: z.string().default("30d"),

  /** geoapify (padrão, OSM-based) | google (opcional) | mock (somente testes). */
  PLACES_PROVIDER: z.enum(["receita", "geoapify", "google", "mock"]).default("geoapify"),
  GEOAPIFY_API_KEY: z.string().optional().default(""),
  GOOGLE_PLACES_API_KEY: z.string().optional().default(""),
  SERPER_API_KEY: z.string().optional().default(""),
  /** Mocks are test-only. Real data is mandatory in dev and prod (spec). */
  ALLOW_MOCK_PROVIDERS: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .transform((value) => (typeof value === "boolean" ? value : value === "true"))
    .default(false),
  PLACES_REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().default(15_000),
  PLACES_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(2),
  GEOAPIFY_RATE_LIMIT_COOLDOWN_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(60_000),
  SERPER_REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().default(10_000),
  /**
   * Teto DIARIO GLOBAL de consultas pagas ao Serper. 0 = SEM TETO.
   *
   * O padrao e 500, nao 0. Num servico cobrado por consulta, "esqueci de
   * configurar" nao pode significar "gaste a vontade": quem sobe o worker sem
   * definir a variavel teria gasto ilimitado, e cada empresa descoberta dispara
   * ate 2 consultas automaticamente. Uma varredura de 16 cidades consumiu 1.900
   * consultas em 01/08/2026 sem ninguem pedir.
   *
   * Para tirar o teto de proposito, escreva `SERPER_DAILY_LIMIT=0` no .env —
   * ai a escolha esta registrada, e nao herdada por omissao.
   */
  SERPER_DAILY_LIMIT: z.coerce.number().int().min(0).default(500),
  PROPOSAL_PDF_TIMEOUT_MS: z.coerce.number().int().positive().default(30_000),

  AI_PROVIDER: z.enum(["system", "mock", "openai"]).default("system"),
  OPENAI_API_KEY: z.string().optional().default(""),
  OPENAI_MODEL: z.string().optional().default("gpt-4o-mini"),
  QWEN_API_KEY: z.string().optional().default(""),
  QWEN_MODEL: z.string().optional().default("qwen/qwen3-32b"),
  QWEN_BASE_URL: z.string().url().default("https://openrouter.ai/api/v1/chat/completions"),
  QWEN_TIMEOUT_MS: z.coerce.number().int().positive().default(12_000),
  HERMES_DRAFT_PROVIDER: z.enum(["system", "ollama", "external"]).default("system"),
  OLLAMA_BASE_URL: z.string().url().default("http://localhost:11434"),
  OLLAMA_MODEL: z.string().min(1).default("qwen2.5-coder:7b-instruct"),
  OLLAMA_TIMEOUT_MS: z.coerce.number().int().positive().default(120_000),
  HERMES_EXTERNAL_AI_ENABLED: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .transform((value) => (typeof value === "boolean" ? value : value === "true"))
    .default(false),
  HERMES_EXTERNAL_DAILY_LIMIT: z.coerce.number().int().min(0).default(0),

  WEB_URL: z.string().default("http://localhost:5173"),
  API_URL: z.string().default("http://localhost:3333"),
  CORS_ORIGIN: z.string().default("http://localhost:5173"),

  MAX_SEARCH_RESULTS: z.coerce.number().int().positive().default(60),
  MAX_WEBSITE_RESPONSE_BYTES: z.coerce.number().int().positive().default(3_000_000),
  WEBSITE_ANALYSIS_TIMEOUT_MS: z.coerce.number().int().positive().default(10_000)
});

export type Env = z.infer<typeof envSchema>;

let cachedEnv: Env | null = null;

export function loadEnv(overrides: Partial<Record<string, string>> = {}): Env {
  if (cachedEnv && Object.keys(overrides).length === 0) {
    return cachedEnv;
  }

  const parsed = envSchema.safeParse({ ...process.env, ...overrides });

  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${issues}`);
  }

  const env = parsed.data;

  if (env.NODE_ENV === "production") {
    if (env.JWT_SECRET === "change-me" || env.JWT_REFRESH_SECRET === "change-me-too") {
      throw new Error(
        "JWT_SECRET and JWT_REFRESH_SECRET must be set to strong values in production"
      );
    }
  }

  if (Object.keys(overrides).length === 0) {
    cachedEnv = env;
  }

  return env;
}

export function resetEnvCache(): void {
  cachedEnv = null;
}

import type { HermesContactDecisionDTO, HermesOpportunityContextDTO } from "@prospectflow/shared";
import {
  completionResponseSchema,
  draftMessages,
  HERMES_DRAFT_PROMPT_VERSION,
  parseSafeDraft,
  type HermesDraftHealth,
  type HermesDraftProvider,
  type HermesDraftResult
} from "./draft-provider.js";

export interface OllamaDraftProviderOptions {
  baseUrl?: string;
  model?: string;
  timeoutMs?: number;
  healthTimeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export class OllamaDraftProvider implements HermesDraftProvider {
  readonly name = "OLLAMA" as const;
  readonly model: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly healthTimeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(options: OllamaDraftProviderOptions = {}) {
    this.baseUrl = (options.baseUrl ?? "http://localhost:11434").replace(/\/$/, "");
    this.model = options.model ?? "qwen2.5-coder:7b-instruct";
    this.timeoutMs = options.timeoutMs ?? 120_000;
    this.healthTimeoutMs = options.healthTimeoutMs ?? 2_000;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async generateDrafts(
    context: HermesOpportunityContextDTO,
    decision: HermesContactDecisionDTO
  ): Promise<HermesDraftResult> {
    const startedAt = performance.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetchImpl(`${this.baseUrl}/v1/chat/completions`, {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: this.model,
          temperature: 0.4,
          response_format: { type: "json_object" },
          messages: draftMessages(context, decision)
        })
      });
      if (!response.ok) throw new Error(`OLLAMA_HTTP_${response.status}`);
      const completion = completionResponseSchema.parse(await response.json());
      const content = completion.choices[0]?.message.content;
      if (!content) throw new Error("OLLAMA_EMPTY_RESPONSE");
      return {
        ...parseSafeDraft(content, context),
        provider: this.name,
        model: this.model,
        fallbackUsed: false,
        latencyMs: Math.round(performance.now() - startedAt),
        promptVersion: HERMES_DRAFT_PROMPT_VERSION,
        errorCode: null
      };
    } finally {
      clearTimeout(timer);
    }
  }

  async healthCheck(): Promise<HermesDraftHealth> {
    const startedAt = performance.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.healthTimeoutMs);
    try {
      const response = await this.fetchImpl(`${this.baseUrl}/api/tags`, { signal: controller.signal });
      if (!response.ok) throw new Error(`OLLAMA_HEALTH_${response.status}`);
      const body = await response.json() as { models?: Array<{ name?: string; model?: string }> };
      const installed = (body.models ?? []).some((item) => (item.name ?? item.model) === this.model);
      return {
        provider: this.name,
        healthy: installed,
        model: this.model,
        latencyMs: Math.round(performance.now() - startedAt),
        message: installed ? "Ollama e modelo operacionais" : `Modelo ${this.model} não encontrado no Ollama`
      };
    } catch {
      return {
        provider: this.name,
        healthy: false,
        model: this.model,
        latencyMs: Math.round(performance.now() - startedAt),
        message: "Ollama local indisponível"
      };
    } finally {
      clearTimeout(timer);
    }
  }
}

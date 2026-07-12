import type { HermesContactDecisionDTO, HermesOpportunityContextDTO } from "@prospectflow/shared";
import {
  completionResponseSchema,
  draftMessages,
  HERMES_DRAFT_PROMPT_VERSION,
  HERMES_DRAFT_SYSTEM_PROMPT,
  parseSafeDraft,
  SystemDraftProvider,
  type HermesDraftHealth,
  type HermesDraftProvider,
  type HermesDraftResult
} from "./draft-provider.js";

export { HERMES_DRAFT_SYSTEM_PROMPT as HERMES_QWEN_SYSTEM_PROMPT };
export type { HermesDraftResult } from "./draft-provider.js";

export interface QwenAdapterOptions {
  apiKey?: string;
  model?: string;
  baseUrl?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

/** External OpenAI-compatible Qwen provider. It is never enabled implicitly. */
export class QwenAdapter implements HermesDraftProvider {
  readonly name = "EXTERNAL" as const;
  readonly model: string;
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(options: QwenAdapterOptions = {}) {
    this.apiKey = options.apiKey ?? "";
    this.model = options.model ?? "qwen/qwen3-32b";
    this.baseUrl = options.baseUrl ?? "https://openrouter.ai/api/v1/chat/completions";
    this.timeoutMs = options.timeoutMs ?? 12_000;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async generateDrafts(
    context: HermesOpportunityContextDTO,
    decision: HermesContactDecisionDTO
  ): Promise<HermesDraftResult> {
    if (!this.apiKey) {
      const fallback = await new SystemDraftProvider().generateDrafts(context, decision);
      return { ...fallback, fallbackUsed: true, errorCode: "AI_UNAVAILABLE_FALLBACK" };
    }
    const startedAt = performance.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetchImpl(this.baseUrl, {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.apiKey}` },
        body: JSON.stringify({
          model: this.model,
          temperature: 0.45,
          response_format: { type: "json_object" },
          messages: draftMessages(context, decision)
        })
      });
      if (!response.ok) throw new Error(`QWEN_HTTP_${response.status}`);
      const completion = completionResponseSchema.parse(await response.json());
      const content = completion.choices[0]?.message.content;
      if (!content) throw new Error("QWEN_EMPTY_RESPONSE");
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
    return {
      provider: this.name,
      healthy: Boolean(this.apiKey),
      model: this.model,
      latencyMs: 0,
      message: this.apiKey ? "Provider externo configurado" : "Provider externo sem chave"
    };
  }
}

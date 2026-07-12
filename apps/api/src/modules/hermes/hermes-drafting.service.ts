import {
  createHermesDraftGateway,
  SystemDraftProvider,
  type HermesDraftGateway,
  type HermesDraftHealth,
  type HermesDraftResult
} from "@prospectflow/ai";
import { loadEnv } from "@prospectflow/config";
import { HermesDraftProvider as DbHermesDraftProvider } from "@prospectflow/database";
import type { HermesContactDecisionDTO, HermesOpportunityContextDTO } from "@prospectflow/shared";
import { externalAIQuotaService } from "./external-ai-quota.js";

function providerMode(provider: DbHermesDraftProvider) {
  return provider.toLocaleLowerCase("en-US") as "system" | "ollama" | "external";
}

export class HermesDraftingService {
  private readonly gateways = new Map<string, HermesDraftGateway>();

  async generate(
    organizationId: string,
    provider: DbHermesDraftProvider,
    context: HermesOpportunityContextDTO,
    decision: HermesContactDecisionDTO
  ): Promise<HermesDraftResult> {
    const env = loadEnv();
    if (provider === DbHermesDraftProvider.EXTERNAL) {
      const allowed = await externalAIQuotaService.consume(
        organizationId,
        env.HERMES_EXTERNAL_AI_ENABLED ? env.HERMES_EXTERNAL_DAILY_LIMIT : 0
      );
      if (!allowed) {
        const fallback = await new SystemDraftProvider().generateDrafts(context, decision);
        return {
          ...fallback,
          fallbackUsed: true,
          errorCode: "HERMES_EXTERNAL_BUDGET_EXHAUSTED"
        };
      }
    }
    return this.gateway(provider).generateDrafts(context, decision);
  }

  async health(provider: DbHermesDraftProvider): Promise<HermesDraftHealth> {
    return this.gateway(provider).healthCheck();
  }

  private gateway(provider: DbHermesDraftProvider): HermesDraftGateway {
    const env = loadEnv();
    const key = [provider, env.OLLAMA_BASE_URL, env.OLLAMA_MODEL, env.QWEN_MODEL].join(":");
    const cached = this.gateways.get(key);
    if (cached) return cached;
    const gateway = createHermesDraftGateway({
      mode: providerMode(provider),
      ollamaBaseUrl: env.OLLAMA_BASE_URL,
      ollamaModel: env.OLLAMA_MODEL,
      ollamaTimeoutMs: env.OLLAMA_TIMEOUT_MS,
      externalEnabled: env.HERMES_EXTERNAL_AI_ENABLED,
      externalApiKey: env.QWEN_API_KEY,
      externalModel: env.QWEN_MODEL,
      externalBaseUrl: env.QWEN_BASE_URL,
      externalTimeoutMs: env.QWEN_TIMEOUT_MS
    });
    this.gateways.set(key, gateway);
    return gateway;
  }

}

export const hermesDraftingService = new HermesDraftingService();

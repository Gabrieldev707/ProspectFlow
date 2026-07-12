import { HermesDraftGateway } from "./draft-gateway.js";
import { SystemDraftProvider } from "./draft-provider.js";
import { OllamaDraftProvider } from "./ollama-provider.js";
import { QwenAdapter } from "./qwen-adapter.js";

export type HermesDraftMode = "system" | "ollama" | "external";

export interface HermesDraftFactoryConfig {
  mode: HermesDraftMode;
  ollamaBaseUrl?: string;
  ollamaModel?: string;
  ollamaTimeoutMs?: number;
  externalEnabled?: boolean;
  externalApiKey?: string;
  externalModel?: string;
  externalBaseUrl?: string;
  externalTimeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export function createHermesDraftGateway(config: HermesDraftFactoryConfig): HermesDraftGateway {
  if (config.mode === "ollama") {
    return new HermesDraftGateway(new OllamaDraftProvider({
      baseUrl: config.ollamaBaseUrl,
      model: config.ollamaModel,
      timeoutMs: config.ollamaTimeoutMs,
      fetchImpl: config.fetchImpl
    }));
  }
  if (config.mode === "external" && config.externalEnabled && config.externalApiKey) {
    return new HermesDraftGateway(new QwenAdapter({
      apiKey: config.externalApiKey,
      model: config.externalModel,
      baseUrl: config.externalBaseUrl,
      timeoutMs: config.externalTimeoutMs,
      fetchImpl: config.fetchImpl
    }));
  }
  return new HermesDraftGateway(new SystemDraftProvider());
}

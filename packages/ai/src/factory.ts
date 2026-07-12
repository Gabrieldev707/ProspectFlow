import { type AIProvider } from "@prospectflow/shared";
import { MockAIProvider } from "./mock-provider.js";
import { OpenAIProvider } from "./openai-provider.js";

export interface AIProviderConfig {
  provider: "system" | "mock" | "openai";
  openaiApiKey?: string;
  openaiModel?: string;
}

/**
 * Single entry point for obtaining a content provider.
 *
 * "system" is the default engine of this version: deterministic business
 * rules and templates, no AI dependency and no external calls. The provider
 * abstraction stays ready for a real AI implementation in the future
 * ("openai" is kept as an opt-in for that moment).
 */
export function createAIProvider(config: AIProviderConfig): AIProvider {
  switch (config.provider) {
    case "openai":
      return new OpenAIProvider({
        apiKey: config.openaiApiKey ?? "",
        model: config.openaiModel
      });
    case "system":
    case "mock":
    default:
      return new MockAIProvider();
  }
}

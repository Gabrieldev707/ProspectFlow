import { type AIProvider } from "@prospectflow/shared";
import { MockAIProvider } from "./mock-provider.js";
import { OpenAIProvider } from "./openai-provider.js";

export interface AIProviderConfig {
  provider: "mock" | "openai";
  openaiApiKey?: string;
  openaiModel?: string;
}

/**
 * Single entry point for obtaining an AIProvider (spec section 5:
 * "Não espalhar chamadas de IA pelo código").
 */
export function createAIProvider(config: AIProviderConfig): AIProvider {
  switch (config.provider) {
    case "openai":
      return new OpenAIProvider({
        apiKey: config.openaiApiKey ?? "",
        model: config.openaiModel
      });
    case "mock":
    default:
      return new MockAIProvider();
  }
}

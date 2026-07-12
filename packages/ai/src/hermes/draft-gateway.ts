import type { HermesContactDecisionDTO, HermesOpportunityContextDTO } from "@prospectflow/shared";
import {
  HERMES_DRAFT_PROMPT_VERSION,
  SystemDraftProvider,
  type HermesDraftHealth,
  type HermesDraftProvider,
  type HermesDraftResult
} from "./draft-provider.js";

export interface HermesDraftGatewayOptions {
  failureThreshold?: number;
  circuitCooldownMs?: number;
  now?: () => number;
}

export class HermesDraftGateway {
  private failures = 0;
  private circuitOpenUntil = 0;
  private readonly fallback = new SystemDraftProvider();
  private readonly failureThreshold: number;
  private readonly circuitCooldownMs: number;
  private readonly now: () => number;

  constructor(
    private readonly primary: HermesDraftProvider,
    options: HermesDraftGatewayOptions = {}
  ) {
    this.failureThreshold = options.failureThreshold ?? 3;
    this.circuitCooldownMs = options.circuitCooldownMs ?? 5 * 60_000;
    this.now = options.now ?? Date.now;
  }

  async generateDrafts(
    context: HermesOpportunityContextDTO,
    decision: HermesContactDecisionDTO
  ): Promise<HermesDraftResult> {
    if (this.primary.name === "SYSTEM") {
      return this.primary.generateDrafts(context, decision);
    }
    if (this.circuitOpenUntil > this.now()) {
      return this.fallbackResult(context, decision, "HERMES_DRAFT_CIRCUIT_OPEN");
    }
    try {
      const result = await this.primary.generateDrafts(context, decision);
      this.failures = 0;
      this.circuitOpenUntil = 0;
      return result;
    } catch (error) {
      this.failures += 1;
      if (this.failures >= this.failureThreshold) {
        this.circuitOpenUntil = this.now() + this.circuitCooldownMs;
      }
      const code = error instanceof Error && error.name === "AbortError"
        ? "HERMES_DRAFT_TIMEOUT"
        : "AI_UNAVAILABLE_FALLBACK";
      return this.fallbackResult(context, decision, code);
    }
  }

  async healthCheck(): Promise<HermesDraftHealth> {
    if (this.circuitOpenUntil > this.now()) {
      return {
        provider: this.primary.name,
        healthy: false,
        model: this.primary.model,
        latencyMs: 0,
        circuitOpen: true,
        message: "Circuit breaker ativo; templates locais permanecem operacionais"
      };
    }
    return this.primary.healthCheck();
  }

  private async fallbackResult(
    context: HermesOpportunityContextDTO,
    decision: HermesContactDecisionDTO,
    errorCode: string
  ): Promise<HermesDraftResult> {
    const fallback = await this.fallback.generateDrafts(context, decision);
    return {
      ...fallback,
      fallbackUsed: true,
      promptVersion: HERMES_DRAFT_PROMPT_VERSION,
      errorCode
    };
  }
}

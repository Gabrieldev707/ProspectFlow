import { z } from "zod";
import type {
  HermesContactDecisionDTO,
  HermesOpportunityContextDTO
} from "@prospectflow/shared";

const qwenResponseSchema = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string() }) })).min(1)
});

const draftSchema = z.object({
  messageDraft: z.string().trim().min(1).max(700),
  followUpDraft: z.string().trim().min(1).max(500)
});

export const HERMES_QWEN_SYSTEM_PROMPT = `Você é o redator do Hermes, um assistente comercial B2B brasileiro.
Você NÃO decide prioridade, canal, serviço, preço ou status. Use somente o contexto JSON fornecido.
Retorne apenas JSON válido com messageDraft e followUpDraft.
Primeiro contato: curto, consultivo, sem links, sem preço, desconto ou promessa de resultado, e com uma pergunta simples no CTA.
Follow-up: respeitoso, curto e sem pressão. Nunca invente nome, dado, cliente, resultado ou credencial.`;

export interface QwenAdapterOptions {
  apiKey?: string;
  model?: string;
  baseUrl?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export interface HermesDraftResult {
  messageDraft: string;
  followUpDraft: string;
  provider: "QWEN" | "SYSTEM";
  model: string | null;
  fallbackUsed: boolean;
  errorCode: "AI_UNAVAILABLE_FALLBACK" | null;
}

function deterministicFallback(
  context: HermesOpportunityContextDTO,
  decision: HermesContactDecisionDTO
): Pick<HermesDraftResult, "messageDraft" | "followUpDraft"> {
  const service = decision.recommendedService.toLocaleLowerCase("pt-BR").replaceAll("_", " ");
  return {
    messageDraft: `Olá! Encontrei a ${context.company.name} e percebi uma oportunidade de fortalecer a presença digital de vocês com ${service}. Posso te mostrar uma ideia rápida, sem compromisso?`.slice(0, 700),
    followUpDraft: `Olá! Retomando meu contato sobre a ${context.company.name}. Se fizer sentido, posso compartilhar a ideia em poucos minutos. Se não for prioridade agora, tudo bem.`.slice(0, 500)
  };
}

function cleanJsonContent(content: string): string {
  return content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
}

function isSafeFirstContact(message: string): boolean {
  const hasLink = /https?:\/\/|www\./i.test(message);
  const hasExplicitPrice = /R\$|\b(?:reais|desconto|parcelas?)\b/i.test(message);
  return !hasLink && !hasExplicitPrice;
}

export class QwenAdapter {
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
    const fallback = deterministicFallback(context, decision);
    if (!this.apiKey) {
      return { ...fallback, provider: "SYSTEM", model: null, fallbackUsed: true, errorCode: "AI_UNAVAILABLE_FALLBACK" };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetchImpl(this.baseUrl, {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.apiKey}`
        },
        body: JSON.stringify({
          model: this.model,
          temperature: 0.45,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: HERMES_QWEN_SYSTEM_PROMPT },
            {
              role: "user",
              content: JSON.stringify({
                context,
                fixedDecision: {
                  channel: decision.recommendedChannel,
                  service: decision.recommendedService,
                  tone: decision.approach.tone,
                  mainArgument: decision.approach.mainArgument,
                  cta: decision.approach.cta
                }
              })
            }
          ]
        })
      });
      if (!response.ok) throw new Error(`Qwen request failed: ${response.status}`);
      const completion = qwenResponseSchema.parse(await response.json());
      const content = completion.choices[0]?.message.content;
      if (!content) throw new Error("Qwen returned no content");
      const draft = draftSchema.parse(JSON.parse(cleanJsonContent(content)));
      if (!isSafeFirstContact(draft.messageDraft)) {
        throw new Error("Qwen draft violated first-contact policy");
      }
      return {
        ...draft,
        provider: "QWEN",
        model: this.model,
        fallbackUsed: false,
        errorCode: null
      };
    } catch {
      return { ...fallback, provider: "SYSTEM", model: null, fallbackUsed: true, errorCode: "AI_UNAVAILABLE_FALLBACK" };
    } finally {
      clearTimeout(timer);
    }
  }
}

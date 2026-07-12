import { z } from "zod";
import type {
  HermesContactDecisionDTO,
  HermesOpportunityContextDTO
} from "@prospectflow/shared";

export const HERMES_DRAFT_PROMPT_VERSION = "hermes-draft-v1";

export const HERMES_DRAFT_SYSTEM_PROMPT = `Você é o redator do Hermes, um assistente comercial B2B brasileiro.
Você NÃO decide prioridade, canal, serviço, preço ou status. Use somente o contexto JSON fornecido.
Retorne apenas JSON válido com messageDraft e followUpDraft.
Primeiro contato: curto, consultivo, sem links, sem preço, desconto ou promessa de resultado, e com uma pergunta simples no CTA.
Follow-up: respeitoso, curto e sem pressão. Nunca invente nome, dado, cliente, resultado ou credencial.`;

export const completionResponseSchema = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string() }) })).min(1)
});

const draftSchema = z.object({
  messageDraft: z.string().trim().min(1).max(700),
  followUpDraft: z.string().trim().min(1).max(500)
});

export type HermesDraftProviderName = "SYSTEM" | "OLLAMA" | "EXTERNAL";

export interface HermesDraftResult {
  messageDraft: string;
  followUpDraft: string;
  provider: HermesDraftProviderName;
  model: string | null;
  fallbackUsed: boolean;
  latencyMs: number;
  promptVersion: string;
  errorCode: string | null;
}

export interface HermesDraftHealth {
  provider: HermesDraftProviderName;
  healthy: boolean;
  model: string | null;
  latencyMs: number;
  circuitOpen?: boolean;
  message: string;
}

export interface HermesDraftProvider {
  readonly name: HermesDraftProviderName;
  readonly model: string | null;
  generateDrafts(
    context: HermesOpportunityContextDTO,
    decision: HermesContactDecisionDTO
  ): Promise<HermesDraftResult>;
  healthCheck(): Promise<HermesDraftHealth>;
}

export function deterministicDraft(
  context: HermesOpportunityContextDTO,
  decision: HermesContactDecisionDTO
): Pick<HermesDraftResult, "messageDraft" | "followUpDraft"> {
  const service = decision.recommendedService.toLocaleLowerCase("pt-BR").replaceAll("_", " ");
  return {
    messageDraft: `Olá! Encontrei a ${context.company.name} e percebi uma oportunidade de fortalecer a presença digital de vocês com ${service}. Posso te mostrar uma ideia rápida, sem compromisso?`.slice(0, 700),
    followUpDraft: `Olá! Retomando meu contato sobre a ${context.company.name}. Se fizer sentido, posso compartilhar a ideia em poucos minutos. Se não for prioridade agora, tudo bem.`.slice(0, 500)
  };
}

export function draftMessages(
  context: HermesOpportunityContextDTO,
  decision: HermesContactDecisionDTO
) {
  return [
    { role: "system", content: HERMES_DRAFT_SYSTEM_PROMPT },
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
  ] as const;
}

function normalizeEvidence(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");
}

function assertGroundedDraft(
  draft: z.infer<typeof draftSchema>,
  context: HermesOpportunityContextDTO
): void {
  const fullDraft = `${draft.messageDraft}\n${draft.followUpDraft}`;
  const normalizedDraft = normalizeEvidence(fullDraft);
  const normalizedContext = normalizeEvidence(JSON.stringify(context));
  const extractedContacts = fullDraft.match(/https?:\/\/\S+|www\.\S+|[\w.+-]+@[\w.-]+\.\w+|\+?\d[\d\s().-]{7,}\d/gi) ?? [];

  if (/\bunknown\b/i.test(fullDraft)) {
    throw new Error("HERMES_DRAFT_UNKNOWN_CLAIM");
  }
  if (
    /\b\d+(?:[.,]\d+)?\s*%\b/.test(normalizedDraft)
    || /\b\d+\s+(?:clientes?|pacientes?|empresas?|avaliacoes?|estrelas?)\b/.test(normalizedDraft)
    || /\b(?:resultado garantido|garantimos?|comprovadamente|cases? de sucesso)\b/.test(normalizedDraft)
  ) {
    throw new Error("HERMES_DRAFT_UNVERIFIED_RESULT");
  }
  for (const contact of extractedContacts) {
    if (!normalizedContext.includes(normalizeEvidence(contact))) {
      throw new Error("HERMES_DRAFT_UNGROUNDED_CONTACT");
    }
  }
}

export function parseSafeDraft(content: string, context: HermesOpportunityContextDTO) {
  const clean = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const draft = draftSchema.parse(JSON.parse(clean));
  if (/https?:\/\/|www\./i.test(draft.messageDraft)) {
    throw new Error("HERMES_DRAFT_LINK_NOT_ALLOWED");
  }
  if (/R\$|\b(?:reais|desconto|parcelas?)\b/i.test(`${draft.messageDraft}\n${draft.followUpDraft}`)) {
    throw new Error("HERMES_DRAFT_PRICE_NOT_ALLOWED");
  }
  assertGroundedDraft(draft, context);
  return draft;
}

export class SystemDraftProvider implements HermesDraftProvider {
  readonly name = "SYSTEM" as const;
  readonly model = null;

  async generateDrafts(
    context: HermesOpportunityContextDTO,
    decision: HermesContactDecisionDTO
  ): Promise<HermesDraftResult> {
    const startedAt = performance.now();
    return {
      ...deterministicDraft(context, decision),
      provider: this.name,
      model: null,
      fallbackUsed: false,
      latencyMs: Math.round(performance.now() - startedAt),
      promptVersion: HERMES_DRAFT_PROMPT_VERSION,
      errorCode: null
    };
  }

  async healthCheck(): Promise<HermesDraftHealth> {
    return {
      provider: this.name,
      healthy: true,
      model: null,
      latencyMs: 0,
      message: "Templates determinísticos operacionais"
    };
  }
}

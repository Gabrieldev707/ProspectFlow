import { z } from "zod";
import { completionResponseSchema } from "../hermes/draft-provider.js";

/**
 * Classificador de ESCOPO para orçamento em texto livre.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ FRONTEIRA DE SEGURANÇA — a IA NUNCA escolhe o preço.                     │
 * │                                                                          │
 * │ Ela faz UMA coisa: ler a descrição e dizer QUAL SERVIÇO é e QUAIS ITENS  │
 * │ DE ESCOPO existem (tem painel? tem login? tem pagamento?).               │
 * │                                                                          │
 * │ Nenhum valor monetário atravessa esta fronteira. O número é calculado    │
 * │ depois, pelo motor determinístico, com a tabela do operador.             │
 * │                                                                          │
 * │ Por quê: um LLM alucina números com naturalidade assustadora. Proposta   │
 * │ com preço alucinado é PIOR que proposta nenhuma — você perde o cliente   │
 * │ e a credibilidade de uma vez.                                            │
 * └──────────────────────────────────────────────────────────────────────────┘
 */

export const SCOPE_CLASSIFIER_PROMPT_VERSION = "scope-classifier-v1";

const SERVICES = [
  "LANDING_PAGE",
  "LANDING_PAGE_CUSTOM",
  "INSTITUTIONAL_WEBSITE_5",
  "INSTITUTIONAL_WEBSITE",
  "WEBSITE_REDESIGN",
  "CATALOG",
  "SEO",
  "BOOKING_SYSTEM",
  "E_COMMERCE",
  "E_COMMERCE_CUSTOM",
  "CUSTOM_SYSTEM"
] as const;

const SCOPE_FLAGS = [
  "contentReady",
  "validatedStructure",
  "fullyCustomDesign",
  "clientHasNoContent",
  "urgentDeadline",
  "advancedAnimations",
  "simpleIntegration",
  "complexIntegration",
  "contentMigration",
  "adminPanel",
  "authAndRoles"
] as const;

export const SYSTEM_PROMPT = `Você classifica escopo de projetos de software para orçamento.

REGRA ABSOLUTA: você NUNCA menciona, sugere ou calcula preço, valor, custo ou horas.
Preço é calculado por outro sistema. Se você citar qualquer número em reais, a resposta é inválida.

Sua única tarefa: ler a descrição e responder JSON com:
- "service": um de ${SERVICES.join(", ")}
- "scope": objeto com booleanos para ${SCOPE_FLAGS.join(", ")}
- "interpretation": uma frase curta em português explicando o que você entendeu
- "needsReview": true se a descrição for vaga demais para classificar com segurança

Guia de serviço:
- CUSTOM_SYSTEM: aplicativo, sistema ou plataforma com regras próprias, painel ou login
- BOOKING_SYSTEM: foco em agendamento/reserva de horário
- E_COMMERCE: venda online com carrinho e pagamento
- CATALOG: vitrine de produtos SEM checkout
- INSTITUTIONAL_WEBSITE: site com várias páginas
- LANDING_PAGE: página única de conversão
- WEBSITE_REDESIGN: refazer site existente

Na dúvida entre dois, escolha o mais simples e marque needsReview: true.
Responda APENAS o JSON.`;

export const classifiedScopeSchema = z.object({
  service: z.enum(SERVICES),
  scope: z.object(
    Object.fromEntries(SCOPE_FLAGS.map((flag) => [flag, z.boolean().default(false)])) as Record<
      (typeof SCOPE_FLAGS)[number],
      z.ZodDefault<z.ZodBoolean>
    >
  ),
  interpretation: z.string().trim().min(1).max(400),
  needsReview: z.boolean().default(false)
});

export type ClassifiedScope = z.infer<typeof classifiedScopeSchema>;

export interface ScopeClassifierOptions {
  baseUrl: string;
  model: string;
  apiKey?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

/**
 * Fala OpenAI-compatible: serve tanto para Ollama local quanto para OpenRouter.
 */
export class ScopeClassifier {
  private readonly baseUrl: string;
  private readonly model: string;
  private readonly apiKey?: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(options: ScopeClassifierOptions) {
    this.baseUrl = options.baseUrl;
    this.model = options.model;
    this.apiKey = options.apiKey;
    this.timeoutMs = options.timeoutMs ?? 30_000;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async classify(description: string): Promise<ClassifiedScope> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await this.fetchImpl(this.baseUrl, {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          ...(this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {})
        },
        body: JSON.stringify({
          model: this.model,
          // Temperatura baixa: classificar não é escrever. Queremos consistência.
          temperature: 0.1,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            { role: "user", content: description }
          ]
        })
      });

      if (!response.ok) throw new Error(`SCOPE_CLASSIFIER_HTTP_${response.status}`);

      const completion = completionResponseSchema.parse(await response.json());
      const content = completion.choices[0]?.message.content;
      if (!content) throw new Error("SCOPE_CLASSIFIER_EMPTY");

      const parsed = classifiedScopeSchema.parse(JSON.parse(content));

      // Cinto de segurança: se o modelo desobedecer e citar valor, marcamos
      // para revisão. O preço continua vindo do motor — mas o operador precisa
      // saber que o modelo saiu da linha.
      if (/r\$\s*\d|reais/i.test(parsed.interpretation)) {
        return {
          ...parsed,
          needsReview: true,
          interpretation: "Modelo tentou citar valor — descrição enviada para revisão manual."
        };
      }

      return parsed;
    } finally {
      clearTimeout(timer);
    }
  }
}

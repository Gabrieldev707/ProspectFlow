import { z } from "zod";
import { SCOPE_MODIFIERS } from "./pricing-catalog.js";

/**
 * Contrato do ORÇAMENTO AVULSO.
 *
 * O ponto central: precificar NÃO depende do ramo da empresa. Um app de estúdio
 * de tatuagem com painel administrativo e login custa o mesmo que um app de
 * clínica com painel administrativo e login. O preço nasce de SERVIÇO + ESCOPO.
 *
 * Por isso não existe campo "categoria" aqui — e nunca vai existir. A lista de
 * CNAE serve para DESCOBRIR empresas no Radar; não tem nada a ver com preço.
 */

const scopeShape = Object.fromEntries(
  Object.keys(SCOPE_MODIFIERS).map((key) => [key, z.boolean().optional()])
) as Record<keyof typeof SCOPE_MODIFIERS, z.ZodOptional<z.ZodBoolean>>;

export const quoteScopeSchema = z.object({
  ...scopeShape,
  extraRevisionRounds: z.coerce.number().int().min(0).max(10).optional()
});

export const createQuoteSchema = z.object({
  service: z.string().trim().min(1),
  scope: quoteScopeSchema.default({}),
  /** Só para registro/contexto. NÃO entra na conta. */
  description: z.string().trim().max(2000).optional()
});
export type CreateQuoteInput = z.infer<typeof createQuoteSchema>;

/**
 * Entrada do modo "descreva em texto livre".
 *
 * A IA aqui faz UMA coisa só: classificar o escopo (tem painel? tem login?
 * tem integração?). Ela NUNCA escolhe o número — quem calcula é o motor
 * determinístico. Se a IA pudesse cravar preço, ela alucinaria valores, e
 * proposta com preço alucinado é pior que proposta nenhuma.
 */
export const interpretQuoteSchema = z.object({
  description: z.string().trim().min(10).max(2000)
});
export type InterpretQuoteInput = z.infer<typeof interpretQuoteSchema>;

export interface InterpretedQuoteDTO {
  /** Serviço que a IA identificou. */
  service: string;
  serviceLabel: string;
  /** Flags de escopo que a IA extraiu do texto. */
  scope: Record<string, boolean>;
  /** O que a IA entendeu — para você conferir antes de aceitar. */
  interpretation: string;
  /** true quando o texto foi vago demais para classificar com segurança. */
  needsReview: boolean;
  /** Falso ⇒ nenhum provedor de IA configurado; use o formulário manual. */
  aiAvailable: boolean;
}

import { type FastifyInstance } from "fastify";
import { type ZodTypeProvider } from "fastify-type-provider-zod";
import { createQuoteSchema, interpretQuoteSchema } from "@prospectflow/shared";
import { authenticate } from "../../lib/authenticate.js";
import { quoteService } from "./quote.service.js";

/**
 * Orçamento avulso — precifica qualquer projeto, esteja ou não na lista de
 * prospecção.
 *
 * Não existe campo "categoria" ou "CNAE" aqui, e nunca vai existir: o preço
 * vem de SERVIÇO + ESCOPO. A lista de CNAE serve para DESCOBRIR empresas no
 * Radar — nada a ver com preço.
 */
export async function quoteRoutes(app: FastifyInstance): Promise<void> {
  const router = app.withTypeProvider<ZodTypeProvider>();

  router.addHook("preHandler", authenticate);

  router.get(
    "/catalog",
    { schema: { tags: ["quote"], summary: "Serviços vendidos e itens de escopo" } },
    async () => ({
      services: quoteService.catalog(),
      scopeOptions: quoteService.scopeOptions()
    })
  );

  router.post(
    "/",
    {
      schema: {
        tags: ["quote"],
        summary: "Calcula o orçamento a partir de serviço + escopo",
        body: createQuoteSchema
      }
    },
    async (request) => quoteService.quote(request.body)
  );

  router.post(
    "/interpret",
    {
      schema: {
        tags: ["quote"],
        summary:
          "Lê uma descrição em texto livre e extrai serviço + escopo. " +
          "A IA NUNCA define preço — apenas classifica o escopo.",
        body: interpretQuoteSchema
      }
    },
    async (request) => quoteService.interpret(request.body.description)
  );
}

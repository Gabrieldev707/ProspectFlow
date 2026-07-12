import { type FastifyInstance } from "fastify";
import { type ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  createProposalItemSchema,
  createProposalSchema,
  listProposalsQuerySchema,
  regenerateSectionSchema,
  rejectProposalSchema,
  reorderProposalItemsSchema,
  updateProposalItemSchema,
  updateProposalSchema
} from "@prospectflow/shared";
import { authenticate, requireAuth } from "../../lib/authenticate.js";
import { proposalPdfService } from "./proposal-pdf.service.js";
import { proposalService } from "./proposal.service.js";
import { type ProposalAction } from "./proposal-transitions.js";

const paramsSchema = z.object({ id: z.string().min(1) });
const itemParamsSchema = z.object({
  id: z.string().min(1),
  itemId: z.string().min(1)
});
const generateScopeSchema = z.object({ apply: z.boolean().default(false) });

export async function proposalRoutes(app: FastifyInstance): Promise<void> {
  const router = app.withTypeProvider<ZodTypeProvider>();

  router.addHook("preHandler", authenticate);

  // -------------------------------------------------------------------------
  // CRUD
  // -------------------------------------------------------------------------

  router.post(
    "/",
    {
      schema: {
        tags: ["proposals"],
        summary: "Cria uma proposta em rascunho",
        body: createProposalSchema
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      return proposalService.create(auth.organizationId, auth.userId, request.body);
    }
  );

  router.get(
    "/",
    {
      schema: {
        tags: ["proposals"],
        summary: "Lista propostas",
        querystring: listProposalsQuerySchema
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      return proposalService.list(auth.organizationId, request.query);
    }
  );

  router.get(
    "/:id",
    {
      schema: {
        tags: ["proposals"],
        summary: "Detalhe da proposta",
        params: paramsSchema
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      return proposalService.getById(auth.organizationId, request.params.id);
    }
  );

  router.patch(
    "/:id",
    {
      schema: {
        tags: ["proposals"],
        summary: "Atualiza campos da proposta",
        params: paramsSchema,
        body: updateProposalSchema
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      return proposalService.update(
        auth.organizationId,
        auth.userId,
        request.params.id,
        request.body
      );
    }
  );

  router.delete(
    "/:id",
    {
      schema: {
        tags: ["proposals"],
        summary: "Exclui proposta (rascunho ou cancelada)",
        params: paramsSchema
      }
    },
    async (request, reply) => {
      const auth = requireAuth(request);
      await proposalService.delete(auth.organizationId, request.params.id);
      return reply.status(204).send();
    }
  );

  // -------------------------------------------------------------------------
  // Items
  // -------------------------------------------------------------------------

  router.post(
    "/:id/items",
    {
      schema: {
        tags: ["proposals"],
        summary: "Adiciona item ao escopo",
        params: paramsSchema,
        body: createProposalItemSchema
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      return proposalService.addItem(
        auth.organizationId,
        request.params.id,
        request.body
      );
    }
  );

  router.patch(
    "/:id/items/:itemId",
    {
      schema: {
        tags: ["proposals"],
        summary: "Atualiza item do escopo",
        params: itemParamsSchema,
        body: updateProposalItemSchema
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      return proposalService.updateItem(
        auth.organizationId,
        request.params.id,
        request.params.itemId,
        request.body
      );
    }
  );

  router.delete(
    "/:id/items/:itemId",
    {
      schema: {
        tags: ["proposals"],
        summary: "Remove item do escopo",
        params: itemParamsSchema
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      return proposalService.deleteItem(
        auth.organizationId,
        request.params.id,
        request.params.itemId
      );
    }
  );

  router.post(
    "/:id/items/reorder",
    {
      schema: {
        tags: ["proposals"],
        summary: "Reordena itens do escopo",
        params: paramsSchema,
        body: reorderProposalItemsSchema
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      return proposalService.reorderItems(
        auth.organizationId,
        request.params.id,
        request.body
      );
    }
  );

  // -------------------------------------------------------------------------
  // Sistema (templates internos — sem IA)
  // -------------------------------------------------------------------------

  router.post(
    "/:id/generate-scope",
    {
      schema: {
        tags: ["proposals"],
        summary:
          "Sugere escopo por templates. apply=false retorna a sugestão; apply=true substitui itens e cronograma.",
        params: paramsSchema,
        body: generateScopeSchema
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      return proposalService.generateScope(
        auth.organizationId,
        auth.userId,
        request.params.id,
        request.body.apply
      );
    }
  );

  router.post(
    "/:id/generate-content",
    {
      schema: {
        tags: ["proposals"],
        summary: "Gera o conteúdo textual da proposta a partir dos dados coletados",
        params: paramsSchema
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      return proposalService.generateContent(
        auth.organizationId,
        auth.userId,
        request.params.id
      );
    }
  );

  router.post(
    "/:id/regenerate-section",
    {
      schema: {
        tags: ["proposals"],
        summary: "Regenera uma seção específica do conteúdo",
        params: paramsSchema,
        body: regenerateSectionSchema
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      return proposalService.regenerateSection(
        auth.organizationId,
        auth.userId,
        request.params.id,
        request.body
      );
    }
  );

  // -------------------------------------------------------------------------
  // Status transitions
  // -------------------------------------------------------------------------

  const simpleTransitions: { path: string; action: ProposalAction; summary: string }[] = [
    { path: "/:id/mark-ready", action: "mark-ready", summary: "Marca como pronta" },
    { path: "/:id/mark-sent", action: "mark-sent", summary: "Marca como enviada (move oportunidade para PROPOSAL)" },
    { path: "/:id/mark-negotiating", action: "mark-negotiating", summary: "Marca como em negociação" },
    { path: "/:id/accept", action: "accept", summary: "Marca como aceita (move oportunidade para WON)" },
    { path: "/:id/cancel", action: "cancel", summary: "Cancela a proposta" }
  ];

  for (const { path, action, summary } of simpleTransitions) {
    router.post(
      path,
      { schema: { tags: ["proposals"], summary, params: paramsSchema } },
      async (request) => {
        const auth = requireAuth(request);
        return proposalService.transition(
          auth.organizationId,
          auth.userId,
          request.params.id,
          action
        );
      }
    );
  }

  router.post(
    "/:id/reject",
    {
      schema: {
        tags: ["proposals"],
        summary:
          "Marca como recusada. markOpportunityLost=true também move a oportunidade para LOST.",
        params: paramsSchema,
        body: rejectProposalSchema
      }
    },
    async (request) => {
      const auth = requireAuth(request);
      return proposalService.transition(
        auth.organizationId,
        auth.userId,
        request.params.id,
        "reject",
        request.body
      );
    }
  );

  // -------------------------------------------------------------------------
  // Preview & PDF
  // -------------------------------------------------------------------------

  router.get(
    "/:id/preview",
    {
      schema: {
        tags: ["proposals"],
        summary: "Preview HTML da proposta",
        params: paramsSchema
      }
    },
    async (request, reply) => {
      const auth = requireAuth(request);
      const html = await proposalPdfService.renderPreviewHtml(
        auth.organizationId,
        request.params.id
      );
      return reply.type("text/html; charset=utf-8").send(html);
    }
  );

  router.get(
    "/:id/pdf",
    {
      schema: {
        tags: ["proposals"],
        summary: "Exporta a proposta em PDF (1 crédito, cobrado uma única vez)",
        params: paramsSchema
      }
    },
    async (request, reply) => {
      const auth = requireAuth(request);
      const proposal = await proposalService.getById(
        auth.organizationId,
        request.params.id
      );
      const pdf = await proposalPdfService.renderPdf(
        auth.organizationId,
        request.params.id
      );
      return reply
        .type("application/pdf")
        .header(
          "Content-Disposition",
          `attachment; filename="${proposal.number}.pdf"`
        )
        .send(pdf);
    }
  );
}

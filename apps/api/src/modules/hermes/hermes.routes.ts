import { type FastifyInstance } from "fastify";
import { type ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { hermesApproveActionSchema, hermesRejectActionSchema } from "@prospectflow/shared";
import { authenticate, requireAuth } from "../../lib/authenticate.js";
import { approvalManager } from "./approval-manager.js";
import { hermesService } from "./hermes.service.js";

const opportunityParams = z.object({ opportunityId: z.string().trim().min(1) });
const approvalParams = z.object({ id: z.string().trim().min(1) });

export async function hermesRoutes(app: FastifyInstance): Promise<void> {
  const router = app.withTypeProvider<ZodTypeProvider>();
  router.addHook("preHandler", authenticate);

  router.post("/analyze/:opportunityId", {
    schema: { tags: ["hermes"], summary: "Analisa uma oportunidade e cria aprovação pendente", security: [{ bearerAuth: [] }], params: opportunityParams }
  }, async (request, reply) => {
    const auth = requireAuth(request);
    return reply.code(201).send(await hermesService.analyze(auth.organizationId, request.params.opportunityId));
  });

  router.get("/approvals", {
    schema: { tags: ["hermes"], summary: "Lista aprovações pendentes da organização", security: [{ bearerAuth: [] }] }
  }, async (request) => {
    const auth = requireAuth(request);
    return hermesService.pendingApprovals(auth.organizationId);
  });

  router.post("/approvals/:id/approve", {
    schema: { tags: ["hermes"], summary: "Aprova ação Hermes e registra o contato", security: [{ bearerAuth: [] }], params: approvalParams, body: hermesApproveActionSchema }
  }, async (request) => {
    const auth = requireAuth(request);
    return approvalManager.approve(auth.organizationId, auth.userId, request.params.id, request.body.editedMessage);
  });

  router.post("/approvals/:id/reject", {
    schema: { tags: ["hermes"], summary: "Rejeita uma ação Hermes pendente", security: [{ bearerAuth: [] }], params: approvalParams, body: hermesRejectActionSchema }
  }, async (request) => {
    const auth = requireAuth(request);
    return approvalManager.reject(auth.organizationId, request.params.id, request.body.rejectionReason);
  });
}

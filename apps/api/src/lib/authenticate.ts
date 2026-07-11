import { type FastifyReply, type FastifyRequest } from "fastify";
import { loadEnv } from "@prospectflow/config";
import { type OrgRole } from "@prospectflow/shared";
import { UnauthorizedError } from "./errors.js";
import { verifyAccessToken } from "./jwt.js";

export interface AuthContext {
  userId: string;
  organizationId: string;
  role: OrgRole;
}

declare module "fastify" {
  interface FastifyRequest {
    auth?: AuthContext;
  }
}

/**
 * preHandler for protected routes. Every query downstream MUST filter by
 * request.auth.organizationId (multi-tenant isolation, spec section 22).
 */
export async function authenticate(
  request: FastifyRequest,
  _reply: FastifyReply
): Promise<void> {
  const header = request.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    throw new UnauthorizedError("Token de acesso ausente");
  }

  const token = header.slice("Bearer ".length).trim();
  const env = loadEnv();
  const payload = verifyAccessToken(token, env.JWT_SECRET);

  request.auth = {
    userId: payload.sub,
    organizationId: payload.orgId,
    role: payload.role
  };
}

/** Returns the auth context or throws — for use inside protected handlers. */
export function requireAuth(request: FastifyRequest): AuthContext {
  if (!request.auth) {
    throw new UnauthorizedError("Não autenticado");
  }
  return request.auth;
}

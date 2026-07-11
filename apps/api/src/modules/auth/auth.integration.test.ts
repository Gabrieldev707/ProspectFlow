import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type FastifyInstance } from "fastify";
import { loadEnv } from "@prospectflow/config";
import { disconnectPrisma, getPrisma } from "@prospectflow/database";
import { buildApp } from "../../app.js";

/**
 * Integration tests against the real dev database (Docker Postgres).
 * Each run uses a unique random email, so reruns never collide.
 */

const email = `teste-${Date.now()}-${Math.floor(Math.random() * 10_000)}@exemplo.dev`;
const password = "senha-super-secreta";

let app: FastifyInstance;

beforeAll(async () => {
  process.env.NODE_ENV = "test";
  app = await buildApp(loadEnv({ NODE_ENV: "test" }));
});

afterAll(async () => {
  const prisma = getPrisma();
  // A organização referencia o dono (ownerId), então ela sai primeiro.
  const user = await prisma.user.findUnique({ where: { email } });
  if (user) {
    await prisma.organization.deleteMany({ where: { ownerId: user.id } });
    await prisma.user.delete({ where: { id: user.id } });
  }
  await app.close();
  await disconnectPrisma();
});

describe("auth flow", () => {
  let accessToken = "";
  let refreshToken = "";

  it("registra usuário e organização com créditos iniciais", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: {
        name: "Usuário Integração",
        email,
        password,
        organizationName: "Org Integração"
      }
    });

    expect(response.statusCode).toBe(201);
    const body = response.json();
    expect(body.user.email).toBe(email);
    expect(body.organization.credits).toBeGreaterThan(0);
    expect(body.accessToken).toBeTruthy();
    expect(body.refreshToken).toBeTruthy();
  });

  it("bloqueia registro duplicado", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: {
        name: "Duplicado",
        email,
        password,
        organizationName: "Outra Org"
      }
    });

    expect(response.statusCode).toBe(409);
  });

  it("faz login com credenciais corretas", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { email, password }
    });

    expect(response.statusCode).toBe(200);
    const body = response.json();
    accessToken = body.accessToken;
    refreshToken = body.refreshToken;
  });

  it("rejeita senha errada com 401", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { email, password: "senha-errada-123" }
    });

    expect(response.statusCode).toBe(401);
  });

  it("retorna o perfil autenticado em /auth/me", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/v1/auth/me",
      headers: { authorization: `Bearer ${accessToken}` }
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().user.email).toBe(email);
  });

  it("bloqueia /auth/me sem token", async () => {
    const response = await app.inject({ method: "GET", url: "/api/v1/auth/me" });
    expect(response.statusCode).toBe(401);
  });

  it("renova tokens via refresh e revoga o antigo (rotação)", async () => {
    const first = await app.inject({
      method: "POST",
      url: "/api/v1/auth/refresh",
      payload: { refreshToken }
    });
    expect(first.statusCode).toBe(200);
    const rotated = first.json().refreshToken;
    expect(rotated).not.toBe(refreshToken);

    // O refresh token antigo não pode ser reutilizado.
    const replay = await app.inject({
      method: "POST",
      url: "/api/v1/auth/refresh",
      payload: { refreshToken }
    });
    expect(replay.statusCode).toBe(401);

    refreshToken = rotated;
  });

  it("logout revoga o refresh token", async () => {
    const logout = await app.inject({
      method: "POST",
      url: "/api/v1/auth/logout",
      payload: { refreshToken }
    });
    expect(logout.statusCode).toBe(204);

    const after = await app.inject({
      method: "POST",
      url: "/api/v1/auth/refresh",
      payload: { refreshToken }
    });
    expect(after.statusCode).toBe(401);
  });

  it("valida corpo da requisição com zod (400)", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: { name: "x", email: "não-é-email", password: "123" }
    });
    expect(response.statusCode).toBe(400);
  });
});

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { loadEnv } from "@prospectflow/config";
import { disconnectPrisma, getPrisma } from "@prospectflow/database";
import { buildApp } from "../../app.js";

const suffix = `${Date.now()}-${Math.floor(Math.random() * 10_000)}`;
let app: FastifyInstance;
let accessToken = "";
let organizationId = "";
let userId = "";

beforeAll(async () => {
  process.env.NODE_ENV = "test";
  process.env.HERMES_EXTERNAL_AI_ENABLED = "false";
  app = await buildApp(loadEnv({ NODE_ENV: "test", HERMES_EXTERNAL_AI_ENABLED: "false" }));
  const registration = await app.inject({
    method: "POST",
    url: "/api/v1/auth/register",
    payload: {
      name: "Hermes Settings",
      email: `hermes-settings-${suffix}@example.dev`,
      password: "senha-settings-123",
      organizationName: "Hermes Settings"
    }
  });
  const body = registration.json();
  accessToken = body.accessToken;
  organizationId = body.organization.id;
  userId = body.user.id;
});

afterAll(async () => {
  await getPrisma().organization.deleteMany({ where: { id: organizationId } });
  await getPrisma().user.deleteMany({ where: { id: userId } });
  await app.close();
  await disconnectPrisma();
});

describe("Hermes settings API", () => {
  it("persists the selected provider per organization", async () => {
    const auth = { authorization: `Bearer ${accessToken}` };
    const initial = await app.inject({ method: "GET", url: "/api/v1/settings/runtime", headers: auth });
    expect(initial.statusCode).toBe(200);
    expect(initial.json().hermes).toMatchObject({ provider: "system", fallbackProvider: "system" });

    const updated = await app.inject({
      method: "POST",
      url: "/api/v1/settings/hermes",
      headers: auth,
      payload: { provider: "ollama" }
    });
    expect(updated.statusCode).toBe(200);
    expect(updated.json()).toMatchObject({ provider: "ollama", model: "qwen2.5-coder:7b-instruct" });
    expect((await getPrisma().organization.findUniqueOrThrow({ where: { id: organizationId } })).hermesDraftProvider).toBe("OLLAMA");

    const external = await app.inject({ method: "POST", url: "/api/v1/settings/hermes", headers: auth, payload: { provider: "external" } });
    expect(external.statusCode).toBe(400);
  });

  it("tests the deterministic fallback without an external dependency", async () => {
    const auth = { authorization: `Bearer ${accessToken}` };
    await app.inject({ method: "POST", url: "/api/v1/settings/hermes", headers: auth, payload: { provider: "system" } });
    const response = await app.inject({ method: "POST", url: "/api/v1/settings/hermes/test", headers: auth });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ provider: "SYSTEM", healthy: true, fallbackOperational: true });
  });
});

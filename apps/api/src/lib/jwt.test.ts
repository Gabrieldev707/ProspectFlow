import { describe, expect, it } from "vitest";
import { UnauthorizedError } from "./errors.js";
import {
  generateRefreshToken,
  hashRefreshToken,
  parseDurationSeconds,
  signAccessToken,
  verifyAccessToken
} from "./jwt.js";

const SECRET = "test-secret";

describe("parseDurationSeconds", () => {
  it("converte sufixos s/m/h/d", () => {
    expect(parseDurationSeconds("45s")).toBe(45);
    expect(parseDurationSeconds("15m")).toBe(900);
    expect(parseDurationSeconds("12h")).toBe(43_200);
    expect(parseDurationSeconds("30d")).toBe(2_592_000);
  });

  it("aceita número puro como segundos", () => {
    expect(parseDurationSeconds("60")).toBe(60);
  });

  it("rejeita formatos inválidos", () => {
    expect(() => parseDurationSeconds("abc")).toThrow();
    expect(() => parseDurationSeconds("10w")).toThrow();
  });
});

describe("access token", () => {
  it("assina e verifica o payload completo", () => {
    const token = signAccessToken(
      { sub: "user-1", orgId: "org-1", role: "OWNER" },
      SECRET,
      "15m"
    );
    const payload = verifyAccessToken(token, SECRET);

    expect(payload.sub).toBe("user-1");
    expect(payload.orgId).toBe("org-1");
    expect(payload.role).toBe("OWNER");
  });

  it("rejeita token com segredo errado", () => {
    const token = signAccessToken(
      { sub: "user-1", orgId: "org-1", role: "MEMBER" },
      SECRET,
      "15m"
    );
    expect(() => verifyAccessToken(token, "outro-segredo")).toThrow(UnauthorizedError);
  });

  it("rejeita token adulterado", () => {
    const token = signAccessToken(
      { sub: "user-1", orgId: "org-1", role: "MEMBER" },
      SECRET,
      "15m"
    );
    expect(() => verifyAccessToken(`${token}x`, SECRET)).toThrow(UnauthorizedError);
  });

  it("rejeita lixo aleatório", () => {
    expect(() => verifyAccessToken("not-a-token", SECRET)).toThrow(UnauthorizedError);
  });
});

describe("refresh token", () => {
  it("gera token opaco com hash SHA-256 estável", () => {
    const { token, tokenHash } = generateRefreshToken();

    expect(token).toHaveLength(96);
    expect(tokenHash).toBe(hashRefreshToken(token));
    expect(tokenHash).not.toBe(token);
  });

  it("tokens gerados são únicos", () => {
    const first = generateRefreshToken();
    const second = generateRefreshToken();
    expect(first.token).not.toBe(second.token);
  });
});

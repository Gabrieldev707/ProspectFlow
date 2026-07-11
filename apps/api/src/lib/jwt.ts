import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { type OrgRole } from "@prospectflow/shared";
import { UnauthorizedError } from "./errors.js";

export interface AccessTokenPayload {
  sub: string;
  orgId: string;
  role: OrgRole;
}

/** Converts "15m" / "30d" / "12h" / "45s" (or plain seconds) into seconds. */
export function parseDurationSeconds(value: string): number {
  const match = /^(\d+)([smhd])?$/.exec(value.trim());
  if (!match || !match[1]) {
    throw new Error(`Invalid duration: ${value}`);
  }
  const amount = Number(match[1]);
  const unit = match[2] ?? "s";
  const multipliers: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86400 };
  return amount * (multipliers[unit] ?? 1);
}

export function signAccessToken(
  payload: AccessTokenPayload,
  secret: string,
  expiresIn: string
): string {
  return jwt.sign(payload, secret, {
    expiresIn: parseDurationSeconds(expiresIn)
  });
}

export function verifyAccessToken(token: string, secret: string): AccessTokenPayload {
  try {
    const decoded = jwt.verify(token, secret);
    if (
      typeof decoded !== "object" ||
      decoded === null ||
      typeof decoded.sub !== "string"
    ) {
      throw new UnauthorizedError("Token inválido");
    }
    const { sub, orgId, role } = decoded as AccessTokenPayload & jwt.JwtPayload;
    if (typeof orgId !== "string" || typeof role !== "string") {
      throw new UnauthorizedError("Token inválido");
    }
    return { sub, orgId, role: role as OrgRole };
  } catch (error) {
    if (error instanceof UnauthorizedError) throw error;
    throw new UnauthorizedError("Token inválido ou expirado");
  }
}

/** Opaque refresh token: random value handed to the client, SHA-256 hash stored in DB. */
export function generateRefreshToken(): { token: string; tokenHash: string } {
  const token = crypto.randomBytes(48).toString("hex");
  return { token, tokenHash: hashRefreshToken(token) };
}

export function hashRefreshToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

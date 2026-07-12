import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { loadEnv } from "@prospectflow/config";
import { getPrisma, HermesDraftProvider } from "@prospectflow/database";
import {
  SEED_CREDITS,
  type AuthResponseDTO,
  type LoginInput,
  type OrgRole,
  type OrganizationDTO,
  type PlanType,
  type RegisterInput
} from "@prospectflow/shared";
import { ConflictError, NotFoundError, UnauthorizedError } from "../../lib/errors.js";
import {
  generateRefreshToken,
  hashRefreshToken,
  parseDurationSeconds,
  signAccessToken
} from "../../lib/jwt.js";
import { serializeUser } from "../../lib/serializers.js";

const BCRYPT_ROUNDS = 10;
const HERMES_PROVIDER_BY_MODE = {
  system: HermesDraftProvider.SYSTEM,
  ollama: HermesDraftProvider.OLLAMA,
  external: HermesDraftProvider.EXTERNAL
} as const;

function slugify(value: string): string {
  const base = value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 40);
  const suffix = crypto.randomBytes(3).toString("hex");
  return `${base || "org"}-${suffix}`;
}

export class AuthService {
  private get prisma() {
    return getPrisma();
  }

  async register(input: RegisterInput): Promise<AuthResponseDTO> {
    const env = loadEnv();
    const existing = await this.prisma.user.findUnique({
      where: { email: input.email.toLowerCase() }
    });
    if (existing) {
      throw new ConflictError("Já existe uma conta com este email");
    }

    const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);

    const user = await this.prisma.user.create({
      data: {
        name: input.name,
        email: input.email.toLowerCase(),
        passwordHash
      }
    });

    const organization = await this.prisma.organization.create({
      data: {
        name: input.organizationName,
        slug: slugify(input.organizationName),
        ownerId: user.id,
        plan: "FREE",
        credits: SEED_CREDITS,
        hermesDraftProvider: HERMES_PROVIDER_BY_MODE[env.HERMES_DRAFT_PROVIDER],
        members: { create: { userId: user.id, role: "OWNER" } },
        creditTransactions: {
          create: {
            type: "CREDIT",
            amount: SEED_CREDITS,
            description: "Créditos iniciais"
          }
        }
      }
    });

    return this.buildAuthResponse(user.id, organization.id, "OWNER");
  }

  async login(input: LoginInput): Promise<AuthResponseDTO> {
    const user = await this.prisma.user.findUnique({
      where: { email: input.email.toLowerCase() },
      include: {
        memberships: {
          include: { organization: true },
          // Deterministic active org for multi-org users: oldest membership.
          orderBy: { createdAt: "asc" }
        }
      }
    });

    if (!user) {
      throw new UnauthorizedError("Email ou senha incorretos");
    }

    const passwordOk = await bcrypt.compare(input.password, user.passwordHash);
    if (!passwordOk) {
      throw new UnauthorizedError("Email ou senha incorretos");
    }

    const membership = user.memberships[0];
    if (!membership) {
      throw new UnauthorizedError("Usuário sem organização ativa");
    }

    return this.buildAuthResponse(
      user.id,
      membership.organizationId,
      membership.role as OrgRole
    );
  }

  async refresh(refreshToken: string): Promise<AuthResponseDTO> {
    const tokenHash = hashRefreshToken(refreshToken);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: {
        user: { include: { memberships: { orderBy: { createdAt: "asc" } } } }
      }
    });

    if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
      throw new UnauthorizedError("Sessão expirada, faça login novamente");
    }

    // Rotate atomically: the conditional update guarantees a single winner
    // when the same token is redeemed concurrently (stolen-token replay).
    const revoked = await this.prisma.refreshToken.updateMany({
      where: { id: stored.id, revokedAt: null },
      data: { revokedAt: new Date() }
    });
    if (revoked.count === 0) {
      throw new UnauthorizedError("Sessão expirada, faça login novamente");
    }

    const membership = stored.user.memberships[0];
    if (!membership) {
      throw new UnauthorizedError("Usuário sem organização ativa");
    }

    return this.buildAuthResponse(
      stored.userId,
      membership.organizationId,
      membership.role as OrgRole
    );
  }

  async logout(refreshToken: string): Promise<void> {
    const tokenHash = hashRefreshToken(refreshToken);
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() }
    });
  }

  async me(userId: string, organizationId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundError("Usuário");
    }

    const membership = await this.prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: { organizationId, userId }
      },
      include: { organization: true }
    });
    if (!membership) {
      throw new UnauthorizedError("Usuário não pertence a esta organização");
    }

    return {
      user: serializeUser(user),
      organization: this.serializeOrganization(membership.organization, membership.role as OrgRole)
    };
  }

  private async buildAuthResponse(
    userId: string,
    organizationId: string,
    role: OrgRole
  ): Promise<AuthResponseDTO> {
    const env = loadEnv();

    const [user, organization] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({ where: { id: userId } }),
      this.prisma.organization.findUniqueOrThrow({ where: { id: organizationId } })
    ]);

    const accessToken = signAccessToken(
      { sub: userId, orgId: organizationId, role },
      env.JWT_SECRET,
      env.JWT_EXPIRES_IN
    );

    const { token: refreshToken, tokenHash } = generateRefreshToken();
    const expiresAt = new Date(
      Date.now() + parseDurationSeconds(env.JWT_REFRESH_EXPIRES_IN) * 1000
    );

    await this.prisma.refreshToken.create({
      data: { userId, tokenHash, expiresAt }
    });

    return {
      user: serializeUser(user),
      organization: this.serializeOrganization(organization, role),
      accessToken,
      refreshToken
    };
  }

  private serializeOrganization(
    organization: { id: string; name: string; slug: string; plan: string; credits: number },
    role: OrgRole
  ): OrganizationDTO {
    return {
      id: organization.id,
      name: organization.name,
      slug: organization.slug,
      plan: organization.plan as PlanType,
      credits: organization.credits,
      role
    };
  }
}

export const authService = new AuthService();

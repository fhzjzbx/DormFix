import { AccountStatus } from "../../generated/prisma/client";
import { prisma } from "../../config/database";
import { env } from "../../config/env";
import type { RequestActor } from "../../types/auth";
import { HttpError } from "../../utils/http-error";
import { verifyPassword } from "./password";
import {
  createAccessToken,
  createRefreshToken,
  hashSessionToken,
  isRefreshTokenShape,
} from "./token";
import type { LoginInput } from "./auth.schema";
import { LoginRateLimiter, loginRateLimitKey } from "./login-rate-limiter";

const DUMMY_PASSWORD_HASH =
  "scrypt-v1$RG9ybUZpeER1bW15U2FsdA$_wljRmLttYZx4-geK0R3MXOlGEYSl-IDu3CYUKR-Ox9ISC_IILI1uvSrSXZpUjSzMXB8JrpjnhXyBVofw_Tg9Q";
const loginRateLimiter = new LoginRateLimiter({
  maxAttempts: env.authLoginMaxAttempts,
  windowMilliseconds: env.authLoginWindowMinutes * 60_000,
  blockMilliseconds: env.authLoginBlockMinutes * 60_000,
});

interface ClientContext {
  userAgent?: string;
  ipAddress?: string;
}

function publicUser(user: {
  id: string;
  email: string;
  displayName: string;
  role: string;
  studentNumber: string | null;
}) {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    studentNumber: user.studentNumber,
  };
}

function expiryFromNow(milliseconds: number): Date {
  return new Date(Date.now() + milliseconds);
}

function buildTokenPair() {
  const accessToken = createAccessToken();
  const refreshToken = createRefreshToken();
  return {
    accessToken,
    refreshToken,
    accessTokenHash: hashSessionToken(accessToken),
    refreshTokenHash: hashSessionToken(refreshToken),
    accessExpiresAt: expiryFromNow(env.authAccessTtlMinutes * 60 * 1000),
    refreshExpiresAt: expiryFromNow(env.authRefreshTtlDays * 24 * 60 * 60 * 1000),
  };
}

export async function login(input: LoginInput, client: ClientContext) {
  const rateLimitKey = loginRateLimitKey(input.email, client.ipAddress);
  const retryAfterSeconds = loginRateLimiter.retryAfterSeconds(rateLimitKey);
  if (retryAfterSeconds > 0) {
    throw new HttpError(
      429,
      "LOGIN_RATE_LIMITED",
      `Too many failed login attempts. Try again in ${retryAfterSeconds} seconds.`,
    );
  }
  const user = await prisma.user.findUnique({
    where: { email: input.email },
    select: {
      id: true,
      email: true,
      passwordHash: true,
      displayName: true,
      role: true,
      status: true,
      studentNumber: true,
    },
  });

  const passwordMatches = await verifyPassword(
    input.password,
    user?.passwordHash ?? DUMMY_PASSWORD_HASH,
  );
  if (!user || !passwordMatches || user.status !== AccountStatus.ACTIVE) {
    loginRateLimiter.recordFailure(rateLimitKey);
    throw new HttpError(401, "INVALID_CREDENTIALS", "Email or password is incorrect.");
  }

  loginRateLimiter.recordSuccess(rateLimitKey);

  const tokens = buildTokenPair();
  const session = await prisma.$transaction(async (tx) => {
    const created = await tx.authSession.create({
      data: {
        userId: user.id,
        accessTokenHash: tokens.accessTokenHash,
        refreshTokenHash: tokens.refreshTokenHash,
        accessExpiresAt: tokens.accessExpiresAt,
        refreshExpiresAt: tokens.refreshExpiresAt,
        userAgent: client.userAgent,
        ipAddress: client.ipAddress,
      },
    });

    await tx.auditEvent.create({
      data: {
        actorId: user.id,
        action: "AUTH_LOGIN",
        entityType: "AuthSession",
        entityId: created.id,
        metadata: {
          userAgent: client.userAgent ?? null,
          ipAddress: client.ipAddress ?? null,
        },
      },
    });

    return created;
  });

  return {
    tokenType: "Bearer" as const,
    accessToken: tokens.accessToken,
    accessExpiresAt: session.accessExpiresAt,
    refreshToken: tokens.refreshToken,
    refreshExpiresAt: session.refreshExpiresAt,
    user: publicUser(user),
  };
}

export async function refreshSession(refreshToken: string, client: ClientContext) {
  if (!isRefreshTokenShape(refreshToken)) {
    throw new HttpError(401, "INVALID_REFRESH_TOKEN", "The refresh token is invalid.");
  }

  const refreshTokenHash = hashSessionToken(refreshToken);
  const existing = await prisma.authSession.findUnique({
    where: { refreshTokenHash },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          displayName: true,
          role: true,
          status: true,
          studentNumber: true,
        },
      },
    },
  });

  const now = new Date();
  if (
    !existing ||
    existing.revokedAt ||
    existing.refreshExpiresAt <= now ||
    existing.user.status !== AccountStatus.ACTIVE
  ) {
    throw new HttpError(401, "INVALID_REFRESH_TOKEN", "The refresh token is invalid or expired.");
  }

  const tokens = buildTokenPair();

  const rotated = await prisma.$transaction(async (tx) => {
    const revoked = await tx.authSession.updateMany({
      where: {
        id: existing.id,
        revokedAt: null,
        refreshExpiresAt: { gt: now },
      },
      data: { revokedAt: now },
    });

    if (revoked.count !== 1) {
      throw new HttpError(
        401,
        "REFRESH_TOKEN_REUSED",
        "The refresh token has already been rotated.",
      );
    }

    const created = await tx.authSession.create({
      data: {
        userId: existing.userId,
        accessTokenHash: tokens.accessTokenHash,
        refreshTokenHash: tokens.refreshTokenHash,
        accessExpiresAt: tokens.accessExpiresAt,
        refreshExpiresAt: tokens.refreshExpiresAt,
        userAgent: client.userAgent,
        ipAddress: client.ipAddress,
      },
    });

    await tx.auditEvent.create({
      data: {
        actorId: existing.userId,
        action: "AUTH_REFRESH",
        entityType: "AuthSession",
        entityId: created.id,
        metadata: { replacedSessionId: existing.id },
      },
    });

    return created;
  });

  return {
    tokenType: "Bearer" as const,
    accessToken: tokens.accessToken,
    accessExpiresAt: rotated.accessExpiresAt,
    refreshToken: tokens.refreshToken,
    refreshExpiresAt: rotated.refreshExpiresAt,
    user: publicUser(existing.user),
  };
}

export async function logout(actor: RequestActor) {
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.authSession.updateMany({
      where: { id: actor.sessionId, userId: actor.id, revokedAt: null },
      data: { revokedAt: now },
    });
    await tx.auditEvent.create({
      data: {
        actorId: actor.id,
        action: "AUTH_LOGOUT",
        entityType: "AuthSession",
        entityId: actor.sessionId,
      },
    });
  });
}

export async function logoutAll(actor: RequestActor) {
  const now = new Date();
  const result = await prisma.authSession.updateMany({
    where: { userId: actor.id, revokedAt: null },
    data: { revokedAt: now },
  });

  await prisma.auditEvent.create({
    data: {
      actorId: actor.id,
      action: "AUTH_LOGOUT_ALL",
      entityType: "User",
      entityId: actor.id,
      metadata: { revokedSessionCount: result.count },
    },
  });

  return { revokedSessionCount: result.count };
}

export async function currentUser(actor: RequestActor) {
  const user = await prisma.user.findUnique({
    where: { id: actor.id },
    select: {
      id: true,
      email: true,
      displayName: true,
      role: true,
      status: true,
      studentNumber: true,
      phone: true,
    },
  });

  if (!user || user.status !== AccountStatus.ACTIVE) {
    throw new HttpError(401, "ACCOUNT_UNAVAILABLE", "The authenticated account is unavailable.");
  }

  return user;
}

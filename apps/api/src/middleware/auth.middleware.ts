import type { NextFunction, Request, Response } from "express";
import { AccountStatus } from "../generated/prisma/client";
import { prisma } from "../config/database";
import { env } from "../config/env";
import { hashSessionToken, isAccessTokenShape } from "../modules/auth/token";
import type { AuthenticatedRequest } from "../types/auth";
import { HttpError } from "../utils/http-error";

function bearerToken(request: Request): string {
  const authorization = request.headers.authorization;
  if (!authorization) {
    throw new HttpError(401, "AUTH_REQUIRED", "Authorization: Bearer <access token> is required.");
  }

  const match = /^Bearer\s+(.+)$/i.exec(authorization.trim());
  const token = match?.[1]?.trim();
  if (!token || !isAccessTokenShape(token)) {
    throw new HttpError(401, "INVALID_ACCESS_TOKEN", "The access token is invalid.");
  }
  return token;
}

export async function authMiddleware(request: Request, _response: Response, next: NextFunction) {
  const token = bearerToken(request);
  const session = await prisma.authSession.findUnique({
    where: { accessTokenHash: hashSessionToken(token) },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          displayName: true,
          role: true,
          status: true,
        },
      },
    },
  });

  const now = new Date();
  if (
    !session ||
    session.revokedAt ||
    session.accessExpiresAt <= now ||
    session.user.status !== AccountStatus.ACTIVE
  ) {
    throw new HttpError(
      401,
      "ACCESS_TOKEN_EXPIRED_OR_REVOKED",
      "The access token is expired or revoked.",
    );
  }

  (request as AuthenticatedRequest).actor = {
    id: session.user.id,
    email: session.user.email,
    displayName: session.user.displayName,
    role: session.user.role,
    sessionId: session.id,
  };

  const lastUsedCutoff = new Date(now.getTime() - env.authLastUsedWriteIntervalMinutes * 60_000);
  await prisma.authSession.updateMany({
    where: {
      id: session.id,
      OR: [{ lastUsedAt: null }, { lastUsedAt: { lt: lastUsedCutoff } }],
    },
    data: { lastUsedAt: now },
  });

  next();
}

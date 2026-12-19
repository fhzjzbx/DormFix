import type { Request } from "express";
import type { UserRole } from "../generated/prisma/client";
import { HttpError } from "../utils/http-error";

export interface RequestActor {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  sessionId: string;
}

export type AuthenticatedRequest = Request & {
  actor?: RequestActor;
};

export function getActor(request: Request): RequestActor {
  const actor = (request as AuthenticatedRequest).actor;
  if (!actor) {
    throw new HttpError(401, "AUTH_REQUIRED", "An authenticated DormFix user is required.");
  }
  return actor;
}

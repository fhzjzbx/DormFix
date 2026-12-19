import type { NextFunction, Request, Response } from "express";
import type { UserRole } from "../generated/prisma/client";
import { getActor } from "../types/auth";
import { HttpError } from "../utils/http-error";

export function requireRole(...allowedRoles: UserRole[]) {
  return function roleGuard(request: Request, _response: Response, next: NextFunction) {
    const actor = getActor(request);

    if (!allowedRoles.includes(actor.role)) {
      throw new HttpError(403, "ROLE_FORBIDDEN", "Your DormFix role cannot perform this action.");
    }

    next();
  };
}

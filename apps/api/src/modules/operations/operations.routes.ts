import { Router } from "express";
import { UserRole } from "../../generated/prisma/client";
import { authMiddleware } from "../../middleware/auth.middleware";
import { requireRole } from "../../middleware/role.middleware";
import {
  operationalExceptionsController,
  scanOperationalExceptionsController,
} from "./operations.controller";

export const operationsRouter = Router();
operationsRouter.use(authMiddleware, requireRole(UserRole.HOUSING_ADMIN, UserRole.SYSTEM_ADMIN));
operationsRouter.get("/exceptions", operationalExceptionsController);
operationsRouter.post("/scan", scanOperationalExceptionsController);

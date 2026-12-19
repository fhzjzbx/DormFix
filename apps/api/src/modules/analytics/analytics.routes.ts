import { Router } from "express";
import { UserRole } from "../../generated/prisma/client";
import { authMiddleware } from "../../middleware/auth.middleware";
import { requireRole } from "../../middleware/role.middleware";
import { analyticsSummaryController } from "./analytics.controller";
export const analyticsRouter = Router();
analyticsRouter.use(authMiddleware, requireRole(UserRole.HOUSING_ADMIN, UserRole.SYSTEM_ADMIN));
analyticsRouter.get("/summary", analyticsSummaryController);

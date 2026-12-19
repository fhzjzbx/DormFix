import { Router } from "express";
import { UserRole } from "../../generated/prisma/client";
import { authMiddleware } from "../../middleware/auth.middleware";
import { requireRole } from "../../middleware/role.middleware";
import { auditEventDetailController, listAuditEventsController } from "./audit.controller";

export const auditRouter = Router();
auditRouter.use(authMiddleware, requireRole(UserRole.SYSTEM_ADMIN));
auditRouter.get("/", listAuditEventsController);
auditRouter.get("/:auditEventId", auditEventDetailController);

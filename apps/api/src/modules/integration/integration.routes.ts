import { Router } from "express";
import { UserRole } from "../../generated/prisma/client";
import { authMiddleware } from "../../middleware/auth.middleware";
import { requireRole } from "../../middleware/role.middleware";
import {
  integrationOverviewController,
  listSyncJobsController,
  runIntegrationSyncController,
  syncJobDetailController,
} from "./integration.controller";

export const integrationRouter = Router();

integrationRouter.use(authMiddleware, requireRole(UserRole.SYSTEM_ADMIN));
integrationRouter.get("/overview", integrationOverviewController);
integrationRouter.get("/jobs", listSyncJobsController);
integrationRouter.get("/jobs/:jobId", syncJobDetailController);
integrationRouter.post("/:system/sync", runIntegrationSyncController);

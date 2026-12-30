import { Router } from "express";
import { UserRole } from "../../generated/prisma/client";
import { authMiddleware } from "../../middleware/auth.middleware";
import { requireRole } from "../../middleware/role.middleware";
import { workerRepairExecutionRouter } from "../repair-execution/repair-execution.routes";
import {
  rosterController,
  assignWorkOrderController,
  generateDispatchRecommendationsController,
  latestDispatchRecommendationController,
  workerTasksController,
} from "./dispatch.controller";

export const adminDispatchRouter = Router({ mergeParams: true });
adminDispatchRouter.use(authMiddleware, requireRole(UserRole.HOUSING_ADMIN));
adminDispatchRouter.post("/roster", rosterController);
adminDispatchRouter.post("/recommendations", generateDispatchRecommendationsController);
adminDispatchRouter.get("/recommendations/latest", latestDispatchRecommendationController);
adminDispatchRouter.post("/assignments", assignWorkOrderController);

export const workerTaskRouter = Router();
workerTaskRouter.use(authMiddleware, requireRole(UserRole.MAINTENANCE_WORKER));
workerTaskRouter.get("/", workerTasksController);
workerTaskRouter.use("/:id/execution", workerRepairExecutionRouter);

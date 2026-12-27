import { Router } from "express";
import { UserRole } from "../../generated/prisma/client";
import { authMiddleware } from "../../middleware/auth.middleware";
import { requireRole } from "../../middleware/role.middleware";
import {
  cancelRequestController,
  adminMaintenanceRequestsController,
  createMaintenanceRequestController,
  duplicateCandidatesController,
  myMaintenanceRequestsController,
  maintenanceRequestDetailController,
  reviewMaintenanceRequestController,
} from "./maintenance-request.controller";

export const studentMaintenanceRequestRouter = Router();
studentMaintenanceRequestRouter.use(authMiddleware, requireRole(UserRole.STUDENT));
studentMaintenanceRequestRouter.post("/", createMaintenanceRequestController);
studentMaintenanceRequestRouter.get("/mine", myMaintenanceRequestsController);
studentMaintenanceRequestRouter.get("/duplicate-candidates", duplicateCandidatesController);
studentMaintenanceRequestRouter.patch("/:id/cancel", cancelRequestController);
studentMaintenanceRequestRouter.get("/:id", maintenanceRequestDetailController);

export const adminMaintenanceRequestRouter = Router();
adminMaintenanceRequestRouter.use(authMiddleware, requireRole(UserRole.HOUSING_ADMIN));
adminMaintenanceRequestRouter.get("/", adminMaintenanceRequestsController);
adminMaintenanceRequestRouter.patch("/:id/review", reviewMaintenanceRequestController);

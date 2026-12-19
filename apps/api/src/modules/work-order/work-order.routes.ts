import { Router } from "express";
import { UserRole } from "../../generated/prisma/client";
import { authMiddleware } from "../../middleware/auth.middleware";
import { requireRole } from "../../middleware/role.middleware";
import { adminDispatchRouter } from "../dispatch/dispatch.routes";
import { adminVerificationRouter } from "../verification/verification.routes";
import { adminRepairPlanningRouter } from "../repair-planning/repair-planning.routes";
import {
  createWorkOrderController,
  workOrderDetailController,
  workOrdersListController,
} from "./work-order.controller";

export const adminWorkOrderRouter = Router();

adminWorkOrderRouter.use(authMiddleware, requireRole(UserRole.HOUSING_ADMIN));
adminWorkOrderRouter.get("/", workOrdersListController);
adminWorkOrderRouter.post("/", createWorkOrderController);
adminWorkOrderRouter.get("/:id", workOrderDetailController);
adminWorkOrderRouter.use("/:id/plan", adminRepairPlanningRouter);
adminWorkOrderRouter.use("/:id/dispatch", adminDispatchRouter);
adminWorkOrderRouter.use("/:id/verification", adminVerificationRouter);

import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import { requireRole } from "../../middleware/role.middleware";
import { UserRole } from "../../generated/prisma/client";
import {
  adminPartsCatalogController,
  studentFormContextController,
} from "./master-data.controller";

export const masterDataRouter = Router();

masterDataRouter.use(authMiddleware);
masterDataRouter.get("/student-form", requireRole(UserRole.STUDENT), studentFormContextController);
masterDataRouter.get(
  "/parts",
  requireRole(UserRole.HOUSING_ADMIN, UserRole.SYSTEM_ADMIN),
  adminPartsCatalogController,
);

import { Router } from "express";
import { replaceWorkOrderPartsController } from "./repair-planning.controller";

export const adminRepairPlanningRouter = Router({ mergeParams: true });
adminRepairPlanningRouter.put("/parts", replaceWorkOrderPartsController);

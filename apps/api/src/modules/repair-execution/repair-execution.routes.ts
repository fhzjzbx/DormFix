import { Router } from "express";
import {
  completeRepairController,
  pauseRepairController,
  resumeRepairController,
  startRepairController,
  waitForPartsController,
  workerExecutionDetailController,
} from "./repair-execution.controller";

export const workerRepairExecutionRouter = Router({ mergeParams: true });

workerRepairExecutionRouter.get("/", workerExecutionDetailController);
workerRepairExecutionRouter.post("/start", startRepairController);
workerRepairExecutionRouter.post("/pause", pauseRepairController);
workerRepairExecutionRouter.post("/resume", resumeRepairController);
workerRepairExecutionRouter.post("/waiting-parts", waitForPartsController);
workerRepairExecutionRouter.post("/complete", completeRepairController);

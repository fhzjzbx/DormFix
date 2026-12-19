import { Router } from "express";
import { verificationDetailController, verifyWorkOrderController } from "./verification.controller";

export const adminVerificationRouter = Router({ mergeParams: true });

adminVerificationRouter.get("/", verificationDetailController);
adminVerificationRouter.post("/", verifyWorkOrderController);

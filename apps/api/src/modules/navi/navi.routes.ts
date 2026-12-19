import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import { naviCapabilitiesController, resolveNaviController } from "./navi.controller";

export const naviRouter = Router();
naviRouter.use(authMiddleware);
naviRouter.get("/capabilities", naviCapabilitiesController);
naviRouter.post("/resolve", resolveNaviController);

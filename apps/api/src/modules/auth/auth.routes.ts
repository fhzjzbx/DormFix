import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import {
  loginController,
  logoutAllController,
  logoutController,
  meController,
  refreshController,
} from "./auth.controller";

export const authRouter = Router();

authRouter.post("/login", loginController);
authRouter.post("/refresh", refreshController);
authRouter.get("/me", authMiddleware, meController);
authRouter.post("/logout", authMiddleware, logoutController);
authRouter.post("/logout-all", authMiddleware, logoutAllController);

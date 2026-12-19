import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import {
  listNotificationsController,
  markAllNotificationsReadController,
  markNotificationReadController,
  unreadNotificationCountController,
} from "./notification.controller";

export const notificationRouter = Router();
notificationRouter.use(authMiddleware);
notificationRouter.get("/", listNotificationsController);
notificationRouter.get("/unread-count", unreadNotificationCountController);
notificationRouter.patch("/:notificationId/read", markNotificationReadController);
notificationRouter.post("/read-all", markAllNotificationsReadController);

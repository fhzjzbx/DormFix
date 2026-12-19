import type { Request, Response } from "express";
import { getActor } from "../../types/auth";
import { requireRouteParam } from "../../utils/route-param";
import { parseNotificationQuery } from "./notification.schema";
import {
  getUnreadNotificationCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "./notification.service";

export async function listNotificationsController(request: Request, response: Response) {
  response.json(
    await listNotifications(
      getActor(request),
      parseNotificationQuery(request.query as Record<string, unknown>),
    ),
  );
}

export async function unreadNotificationCountController(request: Request, response: Response) {
  response.json(await getUnreadNotificationCount(getActor(request)));
}

export async function markNotificationReadController(request: Request, response: Response) {
  const notificationId = requireRouteParam(request.params.notificationId, "notificationId");
  response.json({ notification: await markNotificationRead(getActor(request), notificationId) });
}

export async function markAllNotificationsReadController(request: Request, response: Response) {
  response.json(await markAllNotificationsRead(getActor(request)));
}

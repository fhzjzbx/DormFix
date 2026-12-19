import { NotificationType } from "../../generated/prisma/client";
import { prisma } from "../../config/database";
import type { RequestActor } from "../../types/auth";
import { HttpError } from "../../utils/http-error";

export interface NotificationQuery {
  page: number;
  limit: number;
  unreadOnly: boolean;
  type?: NotificationType;
}

export async function listNotifications(actor: RequestActor, query: NotificationQuery) {
  const where = {
    recipientId: actor.id,
    ...(query.unreadOnly ? { readAt: null } : {}),
    ...(query.type ? { type: query.type } : {}),
  };

  const [items, total, unreadCount] = await prisma.$transaction([
    prisma.notification.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    }),
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { recipientId: actor.id, readAt: null } }),
  ]);

  return {
    items,
    page: query.page,
    limit: query.limit,
    total,
    unreadCount,
    totalPages: Math.max(1, Math.ceil(total / query.limit)),
  };
}

export async function getUnreadNotificationCount(actor: RequestActor) {
  const unreadCount = await prisma.notification.count({
    where: { recipientId: actor.id, readAt: null },
  });
  return { unreadCount };
}

export async function markNotificationRead(actor: RequestActor, notificationId: string) {
  const notification = await prisma.notification.findFirst({
    where: { id: notificationId, recipientId: actor.id },
  });

  if (!notification) {
    throw new HttpError(
      404,
      "NOTIFICATION_NOT_FOUND",
      "The notification does not exist for this user.",
    );
  }

  if (notification.readAt) {
    return notification;
  }

  return prisma.notification.update({
    where: { id: notification.id },
    data: { readAt: new Date() },
  });
}

export async function markAllNotificationsRead(actor: RequestActor) {
  const readAt = new Date();
  const result = await prisma.notification.updateMany({
    where: { recipientId: actor.id, readAt: null },
    data: { readAt },
  });

  return {
    updatedCount: result.count,
    readAt,
  };
}

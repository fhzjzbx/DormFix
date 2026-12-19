import { prisma } from "../../config/database";
import { HttpError } from "../../utils/http-error";

export interface AuditQuery {
  page: number;
  limit: number;
  action?: string;
  entityType?: string;
  entityId?: string;
  actorId?: string;
}

export async function listAuditEvents(query: AuditQuery) {
  const where = {
    ...(query.action ? { action: query.action } : {}),
    ...(query.entityType ? { entityType: query.entityType } : {}),
    ...(query.entityId ? { entityId: query.entityId } : {}),
    ...(query.actorId ? { actorId: query.actorId } : {}),
  };

  const [items, total] = await prisma.$transaction([
    prisma.auditEvent.findMany({
      where,
      include: {
        actor: {
          select: { id: true, email: true, displayName: true, role: true },
        },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    }),
    prisma.auditEvent.count({ where }),
  ]);

  return {
    items,
    page: query.page,
    limit: query.limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / query.limit)),
  };
}

export async function getAuditEvent(auditEventId: string) {
  const event = await prisma.auditEvent.findUnique({
    where: { id: auditEventId },
    include: {
      actor: {
        select: { id: true, email: true, displayName: true, role: true },
      },
    },
  });

  if (!event) {
    throw new HttpError(404, "AUDIT_EVENT_NOT_FOUND", "The audit event does not exist.");
  }
  return event;
}

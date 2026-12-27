import { randomBytes } from "node:crypto";
import {
  MaintenanceRequestStatus,
  NotificationType,
  Priority,
  WorkOrderStatus,
} from "../../generated/prisma/client";
import { prisma } from "../../config/database";
import type { RequestActor } from "../../types/auth";
import { HttpError } from "../../utils/http-error";
import { retryUniqueNumber } from "../../utils/unique-number";
import { prepareRepairPlan } from "../repair-planning/repair-planning.service";
import type { CreateWorkOrderInput } from "./work-order.schema";
import { findWorkOrderDetail, listWorkOrders } from "./work-order.repository";

function createWorkOrderNumber() {
  const date = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  const suffix = randomBytes(4).toString("hex").toUpperCase();
  return `WO-${date}-${suffix}`;
}

export function targetHours(priority: Priority) {
  switch (priority) {
    case Priority.EMERGENCY:
      return 2;
    case Priority.HIGH:
      return 24;
    case Priority.MEDIUM:
      return 48;
    case Priority.LOW:
      return 72;
  }
}

function locationKey(request: { roomId: string | null; publicAreaId: string | null }) {
  return request.roomId ? `ROOM:${request.roomId}` : `PUBLIC:${request.publicAreaId ?? "NONE"}`;
}

export async function createWorkOrderFromRequests(
  actor: RequestActor,
  input: CreateWorkOrderInput,
) {
  const requests = await prisma.maintenanceRequest.findMany({
    where: { id: { in: input.requestIds } },
    include: {
      repairType: true,
      room: { include: { floor: { include: { dormitory: true } } } },
      publicArea: { include: { dormitory: true, floor: true } },
      workOrderLinks: { where: { active: true } },
    },
  });

  if (requests.length !== input.requestIds.length) {
    throw new HttpError(404, "REQUEST_NOT_FOUND", "One or more maintenance requests do not exist.");
  }

  for (const request of requests) {
    if (request.status !== MaintenanceRequestStatus.ACCEPTED) {
      throw new HttpError(
        409,
        "REQUEST_NOT_ACCEPTED",
        `${request.requestNo} must be ACCEPTED before it can be linked to a WorkOrder.`,
      );
    }
    if (request.workOrderLinks.length > 0) {
      throw new HttpError(
        409,
        "REQUEST_ALREADY_LINKED",
        `${request.requestNo} is already linked to an active WorkOrder.`,
      );
    }
    if (!request.repairTypeId) {
      throw new HttpError(
        409,
        "REQUEST_REPAIR_TYPE_REQUIRED",
        `${request.requestNo} does not have a confirmed repair type.`,
      );
    }
  }

  const firstRequest = requests[0];
  if (!firstRequest) {
    throw new HttpError(400, "REQUEST_IDS_REQUIRED", "At least one request is required.");
  }

  const uniqueRepairTypes = new Set(requests.map((request) => request.repairTypeId));
  if (uniqueRepairTypes.size !== 1) {
    throw new HttpError(
      409,
      "REPAIR_TYPE_CONFLICT",
      "All requests linked to one WorkOrder must use the same confirmed repair type.",
    );
  }

  const uniqueLocations = new Set(requests.map(locationKey));
  if (uniqueLocations.size !== 1) {
    throw new HttpError(
      409,
      "LOCATION_CONFLICT",
      "All requests linked to one WorkOrder must refer to the same room or public area.",
    );
  }

  const repairTypeId = firstRequest.repairTypeId;
  if (!repairTypeId) {
    throw new HttpError(409, "REQUEST_REPAIR_TYPE_REQUIRED", "A repair type is required.");
  }

  const repairType = await prisma.repairType.findUnique({
    where: { id: repairTypeId },
    include: { timeProfile: true },
  });

  if (!repairType || !repairType.active) {
    throw new HttpError(404, "REPAIR_TYPE_NOT_FOUND", "The confirmed repair type is unavailable.");
  }

  const initialEstimate =
    repairType.timeProfile?.currentEstimateMinutes ??
    repairType.timeProfile?.initialEstimateMinutes;
  if (!initialEstimate) {
    throw new HttpError(
      409,
      "REPAIR_TIME_PROFILE_REQUIRED",
      "The repair type must have a RepairTimeProfile before a WorkOrder can be created.",
    );
  }

  const targetCompletionAt = new Date(Date.now() + targetHours(input.priority) * 60 * 60 * 1000);
  const title = input.title ?? `${repairType.name}维修任务`;

  const workOrder = await retryUniqueNumber("workOrderNo", () =>
    prisma.$transaction(async (transaction) => {
      for (const id of [...input.requestIds].sort()) {
        const claimed = await transaction.maintenanceRequest.updateMany({
          where: { id, status: "ACCEPTED" },
          data: { status: "LINKED" },
        });
        if (!claimed.count)
          throw new HttpError(409, "REQUEST_ALREADY_LINKED", "申请状态已改变，请刷新后再试。");
      }
      const created = await transaction.workOrder.create({
        data: {
          workOrderNo: createWorkOrderNumber(),
          createdById: actor.id,
          roomId: firstRequest.roomId,
          publicAreaId: firstRequest.publicAreaId,
          repairTypeId,
          title,
          description: input.description ?? firstRequest.description,
          priority: input.priority,
          status: WorkOrderStatus.CREATED,
          estimatedDurationMinutes: initialEstimate,
          targetCompletionAt,
        },
      });

      const planning = await prepareRepairPlan(transaction, {
        workOrderId: created.id,
        repairTypeId,
        plannedById: actor.id,
        parts: input.parts,
        notes: input.planNotes,
      });

      await transaction.workOrder.update({
        where: { id: created.id },
        data: {
          estimatedDurationMinutes: planning.estimatedDurationMinutes,
          scheduledDurationMinutes: planning.scheduledDurationMinutes,
        },
      });

      for (const request of requests) {
        await transaction.requestWorkOrder.create({
          data: {
            requestId: request.id,
            workOrderId: created.id,
            linkedById: actor.id,
            reason:
              requests.length > 1
                ? "Administrator confirmed multiple reports refer to the same repair task."
                : "Administrator created a repair task for the accepted request.",
          },
        });

        await transaction.requestStatusHistory.create({
          data: {
            requestId: request.id,
            fromStatus: request.status,
            toStatus: MaintenanceRequestStatus.LINKED,
            changedById: actor.id,
            reason: `Linked to ${created.workOrderNo}.`,
          },
        });

        await transaction.notification.create({
          data: {
            recipientId: request.requesterId,
            type: NotificationType.REQUEST_UPDATE,
            title: "报修申请已进入维修计划",
            body: `申请已关联至维修任务 ${created.workOrderNo}。`,
            route: `/student/requests/${request.id}`,
          },
        });
      }

      await transaction.workOrderStatusHistory.create({
        data: {
          workOrderId: created.id,
          toStatus: WorkOrderStatus.CREATED,
          changedById: actor.id,
          reason: "WorkOrder created and repair plan generated.",
        },
      });

      await transaction.auditEvent.create({
        data: {
          actorId: actor.id,
          action: "WORK_ORDER_CREATED",
          entityType: "WorkOrder",
          entityId: created.id,
          afterData: {
            workOrderNo: created.workOrderNo,
            requestIds: input.requestIds,
            priority: input.priority,
            repairTypeId,
            estimatedDurationMinutes: planning.estimatedDurationMinutes,
            scheduledDurationMinutes: planning.scheduledDurationMinutes,
            partsReady: planning.partsReady,
            skillsReady: planning.skillsReady,
          },
        },
      });

      return created;
    }),
  );

  return findWorkOrderDetail(workOrder.id);
}

export async function getAdminWorkOrderDetail(workOrderId: string) {
  const result = await findWorkOrderDetail(workOrderId);
  if (!result) {
    throw new HttpError(404, "WORK_ORDER_NOT_FOUND", "The WorkOrder does not exist.");
  }
  return result;
}

export function getAdminWorkOrders() {
  return listWorkOrders();
}

export async function attachAcceptedRequest(
  actor: RequestActor,
  workOrderId: string,
  requestId: string,
) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "WorkOrder" WHERE id=${workOrderId} FOR UPDATE`;
    const order = await tx.workOrder.findUnique({
      where: { id: workOrderId },
      include: { assignments: { where: { status: "ACTIVE" }, include: { workerProfile: true } } },
    });
    const request = await tx.maintenanceRequest.findUnique({ where: { id: requestId } });
    if (!order || !request) throw new HttpError(404, "LINK_MISSING", "申请或工单不存在。");
    if (
      !["CREATED", "ASSIGNED", "SCHEDULED", "IN_PROGRESS", "WAITING_FOR_PARTS"].includes(
        order.status,
      ) ||
      !request.repairTypeId ||
      order.repairTypeId !== request.repairTypeId ||
      order.roomId !== request.roomId ||
      order.publicAreaId !== request.publicAreaId
    )
      throw new HttpError(
        409,
        "LINK_INCOMPATIBLE",
        "请核对位置和维修类型，仅可关联尚未完工的同类工单。",
      );
    const result = await tx.maintenanceRequest.updateMany({
      where: { id: requestId, status: "ACCEPTED", workOrderLinks: { none: { active: true } } },
      data: { status: "LINKED" },
    });
    if (!result.count)
      throw new HttpError(409, "LINK_CONFLICT", "该申请状态已变化，请刷新审核列表。");
    const reason = "管理员核实为同一故障，关联已有工单";
    await tx.requestWorkOrder.create({
      data: { requestId, workOrderId, linkedById: actor.id, reason },
    });
    await tx.requestStatusHistory.create({
      data: {
        requestId,
        fromStatus: "ACCEPTED",
        toStatus: "LINKED",
        changedById: actor.id,
        reason,
      },
    });
    await tx.auditEvent.create({
      data: {
        entityType: "WorkOrder",
        entityId: workOrderId,
        actorId: actor.id,
        action: "REQUEST_LINKED_TO_WORK_ORDER",
        afterData: { requestId },
      },
    });
    await tx.notification.create({
      data: {
        recipientId: request.requesterId,
        type: "REQUEST_UPDATE",
        title: "报修已关联现有工单",
        body: "同一故障由原工单统一处理，可查看最新进度。",
        route: "/student/requests/" + requestId,
      },
    });
    for (const assignment of order.assignments)
      await tx.notification.create({
        data: {
          recipientId: assignment.workerProfile.userId,
          type: "ASSIGNMENT",
          title: "工单新增报修线索",
          body: order.workOrderNo + " 有新的同类报修，请核对故障说明。",
          route: "/worker/tasks/" + workOrderId,
        },
      });
  });
}

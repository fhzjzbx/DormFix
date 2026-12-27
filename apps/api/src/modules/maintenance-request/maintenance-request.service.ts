import { locationOptions } from "../master-data/location-options";
import { randomBytes } from "node:crypto";
import {
  MaintenanceRequestStatus,
  NotificationType,
  UserRole,
} from "../../generated/prisma/client";
import { prisma } from "../../config/database";
import type { RequestActor } from "../../types/auth";
import { HttpError } from "../../utils/http-error";
import { retryUniqueNumber } from "../../utils/unique-number";
import {
  findActiveOccupancy,
  findSubmissionOccupancy,
  findRequestById,
  listAdminRequests,
  listStudentRequests,
} from "./maintenance-request.repository";
import type {
  CreateMaintenanceRequestInput,
  ReviewMaintenanceRequestInput,
} from "./maintenance-request.schema";

function createRequestNumber() {
  const date = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  const suffix = randomBytes(4).toString("hex").toUpperCase();
  return `MR-${date}-${suffix}`;
}

export async function createMaintenanceRequest(
  actor: RequestActor,
  input: CreateMaintenanceRequestInput,
) {
  if (actor.role !== UserRole.STUDENT) {
    throw new HttpError(403, "ROLE_FORBIDDEN", "Only students can submit maintenance requests.");
  }

  const occupancy = await findSubmissionOccupancy(actor.id, Boolean(input.roomId));
  if (!occupancy) {
    throw new HttpError(409, "ACTIVE_OCCUPANCY_NOT_FOUND", "An active occupancy is required.");
  }

  if (input.roomId && input.roomId !== occupancy.roomId) {
    throw new HttpError(
      403,
      "ROOM_NOT_AUTHORIZED",
      "Students can only submit private-room requests for their active room.",
    );
  }

  const [area, category, repairType] = await Promise.all([
    input.publicAreaId
      ? prisma.publicArea.findUnique({
          where: { id: input.publicAreaId },
          include: { dormitory: true, floor: true },
        })
      : null,
    prisma.repairCategory.findUnique({ where: { id: input.categoryId } }),
    input.repairTypeId
      ? prisma.repairType.findUnique({
          where: { id: input.repairTypeId },
          include: { timeProfile: true },
        })
      : null,
  ]);
  let options = locationOptions();
  if (input.publicAreaId) {
    if (!area || !area.active) {
      throw new HttpError(404, "PUBLIC_AREA_NOT_FOUND", "The selected public area is unavailable.");
    }

    options = locationOptions(area);
    if (area.dormitoryId !== occupancy.room.floor.dormitoryId) {
      throw new HttpError(
        403,
        "PUBLIC_AREA_NOT_AUTHORIZED",
        "Students can only submit public-area requests for their current dormitory.",
      );
    }
  }

  if (!category || !category.active) {
    throw new HttpError(404, "CATEGORY_NOT_FOUND", "The selected repair category is unavailable.");
  }

  if (!options.trades.includes(category.code))
    throw new HttpError(400, "LOCATION_CATEGORY_MISMATCH", "该位置不适用此维修类别，请重新选择。");
  if (input.repairTypeId) {
    if (!repairType || !repairType.active || repairType.categoryId !== input.categoryId) {
      throw new HttpError(
        400,
        "REPAIR_TYPE_MISMATCH",
        "The selected repair type does not belong to the selected category.",
      );
    }
    if (!options.codes.includes(repairType.code))
      throw new HttpError(400, "LOCATION_TYPE_MISMATCH", "该位置不适用此具体问题，请重新选择。");
  }

  return retryUniqueNumber("requestNo", () =>
    prisma.$transaction(async (transaction) => {
      const created = await transaction.maintenanceRequest.create({
        data: {
          requestNo: createRequestNumber(),
          requesterId: actor.id,
          roomId: input.roomId,
          publicAreaId: input.publicAreaId,
          categoryId: input.categoryId,
          repairTypeId: input.repairTypeId,
          title: input.title,
          description: input.description,
          reportedUrgency: input.reportedUrgency,
          preferredStartAt: input.preferredStartAt,
          preferredEndAt: input.preferredEndAt,
        },
      });

      const initialStatus = await transaction.requestStatusHistory.create({
        data: {
          requestId: created.id,
          toStatus: MaintenanceRequestStatus.SUBMITTED,
          changedById: actor.id,
          reason: "Student submitted a maintenance request.",
        },
      });

      await transaction.auditEvent.create({
        data: {
          actorId: actor.id,
          action: "MAINTENANCE_REQUEST_CREATED",
          entityType: "MaintenanceRequest",
          entityId: created.id,
          afterData: {
            requestNo: created.requestNo,
            status: created.status,
            roomId: created.roomId,
            publicAreaId: created.publicAreaId,
          },
        },
      });

      // The creation receipt reflects this transaction. Later uploads and work orders
      // are read through the detail endpoint, not part of the initial submission.
      return {
        ...created,
        requester: occupancy.student,
        room: input.roomId ? occupancy.room : null,
        publicArea: area,
        category,
        repairType,
        attachments: [],
        statusHistory: [initialStatus],
        workOrderLinks: [],
      };
    }),
  );
}

export async function cancelRequest(actor: RequestActor, requestId: string) {
  await prisma.$transaction(async (tx) => {
    const changed = await tx.maintenanceRequest.updateMany({
      where: { id: requestId, requesterId: actor.id, status: MaintenanceRequestStatus.SUBMITTED },
      data: { status: MaintenanceRequestStatus.CANCELLED, cancelledAt: new Date() },
    });
    if (!changed.count)
      throw new HttpError(
        409,
        "REQUEST_NOT_CANCELLABLE",
        "只能撤销本人尚未审核的报修，请刷新查看最新状态。",
      );
    await tx.requestStatusHistory.create({
      data: {
        requestId,
        fromStatus: "SUBMITTED",
        toStatus: "CANCELLED",
        changedById: actor.id,
        reason: "学生已撤销报修。",
      },
    });
    await tx.auditEvent.create({
      data: {
        actorId: actor.id,
        action: "REQUEST_CANCELLED",
        entityType: "MaintenanceRequest",
        entityId: requestId,
      },
    });
  });
}
export async function getMyMaintenanceRequests(actor: RequestActor) {
  const occupancy = await findActiveOccupancy(actor.id);
  if (!occupancy) {
    throw new HttpError(
      403,
      "OCCUPANCY_REQUIRED",
      "An active occupancy is required to access maintenance history.",
    );
  }
  return listStudentRequests(actor.id, occupancy.roomId, occupancy.room.floor.dormitoryId);
}

export async function getMyMaintenanceRequestDetail(actor: RequestActor, requestId: string) {
  const request = await findRequestById(requestId);
  if (!request || request.requesterId !== actor.id) {
    throw new HttpError(
      404,
      "REQUEST_NOT_FOUND",
      "The maintenance request is unavailable for this user.",
    );
  }
  const occupancy = await findActiveOccupancy(actor.id);
  if (!occupancy)
    throw new HttpError(
      403,
      "OCCUPANCY_REQUIRED",
      "An active occupancy is required to access maintenance history.",
    );
  const authorized = request.roomId
    ? request.roomId === occupancy.roomId
    : request.publicArea?.dormitoryId === occupancy.room.floor.dormitoryId;
  if (!authorized)
    throw new HttpError(
      403,
      "REQUEST_ACCESS_EXPIRED",
      "This request belongs to a previous accommodation context.",
    );
  return request;
}

export async function getStudentDuplicateCandidates(
  actor: RequestActor,
  publicAreaId: string,
  repairTypeId: string,
) {
  const occupancy = await findActiveOccupancy(actor.id);
  if (!occupancy) {
    throw new HttpError(409, "ACTIVE_OCCUPANCY_NOT_FOUND", "An active occupancy is required.");
  }

  const area = await prisma.publicArea.findUnique({
    where: { id: publicAreaId },
    select: { id: true, dormitoryId: true, active: true },
  });

  if (!area || !area.active || area.dormitoryId !== occupancy.room.floor.dormitoryId) {
    throw new HttpError(
      403,
      "PUBLIC_AREA_NOT_AUTHORIZED",
      "The public area is outside the student's current dormitory.",
    );
  }

  // Duplicate hints are deliberately broader than a single workflow status.
  // A report remains a useful candidate while the request itself is active and
  // any linked repair task has not already reached a terminal state.
  const candidates = await prisma.maintenanceRequest.findMany({
    where: {
      publicAreaId,
      repairTypeId,
      createdAt: { gte: new Date(Date.now() - 30 * 86400000) },
      status: {
        notIn: [MaintenanceRequestStatus.REJECTED, MaintenanceRequestStatus.CANCELLED],
      },
    },
    include: {
      workOrderLinks: {
        where: { active: true },
        include: {
          workOrder: {
            select: { status: true },
          },
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 20,
  });

  return candidates
    .filter(
      (candidate) =>
        !candidate.workOrderLinks.some((link) =>
          ["CLOSED", "CANCELLED"].includes(link.workOrder.status),
        ),
    )
    .map((candidate) => ({
      title:
        candidate.title
          .replace(/\s*[[【][a-f\d]{8,}[\]】]/gi, "")
          .replace(/\b(?:WO|MR)-[\w-]+/gi, "")
          .trim() || "同类故障",
      status: candidate.workOrderLinks.length
        ? "处理中"
        : candidate.status === "ACCEPTED"
          ? "已受理"
          : "待处理",
      createdAt: candidate.createdAt,
    }));
}

export function getAdminMaintenanceRequests(status?: MaintenanceRequestStatus) {
  return listAdminRequests(status);
}

export async function reviewMaintenanceRequest(
  actor: RequestActor,
  requestId: string,
  input: ReviewMaintenanceRequestInput,
) {
  const existing = await prisma.maintenanceRequest.findUnique({ where: { id: requestId } });
  if (!existing) {
    throw new HttpError(404, "REQUEST_NOT_FOUND", "The maintenance request does not exist.");
  }

  if (
    existing.status !== MaintenanceRequestStatus.SUBMITTED &&
    existing.status !== MaintenanceRequestStatus.UNDER_REVIEW
  ) {
    throw new HttpError(
      409,
      "REQUEST_NOT_REVIEWABLE",
      `A request in ${existing.status} status cannot be reviewed again.`,
    );
  }

  const repairTypeId = input.repairTypeId ?? existing.repairTypeId ?? undefined;
  if (input.decision === "ACCEPT") {
    if (!repairTypeId) {
      throw new HttpError(
        400,
        "REPAIR_TYPE_REQUIRED",
        "An accepted request must have a repairTypeId before a WorkOrder can be created.",
      );
    }

    const repairType = await prisma.repairType.findUnique({ where: { id: repairTypeId } });
    if (!repairType || !repairType.active || repairType.categoryId !== existing.categoryId) {
      throw new HttpError(
        400,
        "REPAIR_TYPE_MISMATCH",
        "The selected repair type does not belong to the request category.",
      );
    }
  }

  const nextStatus =
    input.decision === "ACCEPT"
      ? MaintenanceRequestStatus.ACCEPTED
      : MaintenanceRequestStatus.REJECTED;

  await prisma.$transaction(async (transaction) => {
    const reviewed = await transaction.maintenanceRequest.updateMany({
      where: {
        id: requestId,
        status: {
          in: [MaintenanceRequestStatus.SUBMITTED, MaintenanceRequestStatus.UNDER_REVIEW],
        },
      },
      data: {
        status: nextStatus,
        reviewerId: actor.id,
        reviewedAt: new Date(),
        repairTypeId: input.decision === "ACCEPT" ? repairTypeId : existing.repairTypeId,
        rejectionReason: input.decision === "REJECT" ? input.reason : null,
      },
    });
    if (reviewed.count !== 1) {
      throw new HttpError(
        409,
        "REQUEST_REVIEW_CONFLICT",
        "The maintenance request was reviewed by another operation. Refresh and try again.",
      );
    }

    await transaction.requestStatusHistory.create({
      data: {
        requestId,
        fromStatus: existing.status,
        toStatus: nextStatus,
        changedById: actor.id,
        reason:
          input.decision === "ACCEPT"
            ? (input.reason ?? "Housing administrator accepted the request.")
            : input.reason,
      },
    });

    await transaction.notification.create({
      data: {
        recipientId: existing.requesterId,
        type: NotificationType.REQUEST_UPDATE,
        title: input.decision === "ACCEPT" ? "报修申请已受理" : "报修申请未受理",
        body:
          input.decision === "ACCEPT"
            ? "管理员已完成审核，维修任务将进入计划与派工阶段。"
            : `管理员未受理该申请：${input.reason ?? "未提供原因"}`,
        route: `/student/requests/${requestId}`,
      },
    });

    await transaction.auditEvent.create({
      data: {
        actorId: actor.id,
        action: input.decision === "ACCEPT" ? "REQUEST_ACCEPTED" : "REQUEST_REJECTED",
        entityType: "MaintenanceRequest",
        entityId: requestId,
        beforeData: { status: existing.status, repairTypeId: existing.repairTypeId },
        afterData: { status: nextStatus, repairTypeId, reason: input.reason ?? null },
      },
    });
  });

  return findRequestById(requestId);
}

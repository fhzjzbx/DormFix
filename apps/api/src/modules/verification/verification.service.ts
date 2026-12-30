import {
  AssignmentStatus,
  NotificationType,
  VerificationResult,
  WorkOrderStatus,
} from "../../generated/prisma/client";
import { prisma } from "../../config/database";
import type { RequestActor } from "../../types/auth";
import { HttpError } from "../../utils/http-error";
import { updateRepairTimeProfileFromVerifiedWorkOrder } from "../repair-planning/repair-time-profile.service";
import { findWorkOrderDetail } from "../work-order/work-order.repository";
import type { VerifyWorkOrderInput } from "./verification.schema";

async function getCompletedWorkOrder(workOrderId: string) {
  const workOrder = await prisma.workOrder.findUnique({
    where: { id: workOrderId },
    include: {
      assignments: {
        where: { status: AssignmentStatus.ACTIVE },
        include: {
          workerProfile: {
            include: {
              user: { select: { id: true, email: true, displayName: true } },
            },
          },
        },
      },
      requestLinks: {
        where: { active: true },
        include: {
          request: { select: { id: true, requesterId: true } },
        },
      },
      repairType: { include: { timeProfile: true } },
      verifications: { orderBy: { verifiedAt: "desc" } },
    },
  });

  if (!workOrder) {
    throw new HttpError(404, "WORK_ORDER_NOT_FOUND", "The WorkOrder does not exist.");
  }
  return workOrder;
}

export async function getVerificationDetail(workOrderId: string) {
  const detail = await findWorkOrderDetail(workOrderId);
  if (!detail) {
    throw new HttpError(404, "WORK_ORDER_NOT_FOUND", "The WorkOrder does not exist.");
  }
  return detail;
}

export async function verifyWorkOrder(
  actor: RequestActor,
  workOrderId: string,
  input: VerifyWorkOrderInput,
) {
  const workOrder = await getCompletedWorkOrder(workOrderId);
  if (workOrder.status !== WorkOrderStatus.COMPLETED) {
    throw new HttpError(
      409,
      "WORK_ORDER_NOT_AWAITING_VERIFICATION",
      `A WorkOrder in ${workOrder.status} status cannot be verified. Only COMPLETED WorkOrders are eligible.`,
    );
  }

  const actualDurationMinutes = workOrder.actualRepairDurationMinutes;
  if (!actualDurationMinutes || actualDurationMinutes <= 0) {
    throw new HttpError(
      409,
      "ACTUAL_REPAIR_DURATION_REQUIRED",
      "Administrator verification requires a positive actual repair duration.",
    );
  }

  const verifiedAt = input.verifiedAt ?? new Date();

  const transactionResult = await prisma.$transaction(async (transaction) => {
    const locked = await transaction.workOrder.updateMany({
      where: {
        id: workOrderId,
        status: WorkOrderStatus.COMPLETED,
        version: workOrder.version,
      },
      data: {
        status:
          input.result === VerificationResult.PASSED
            ? WorkOrderStatus.CLOSED
            : WorkOrderStatus.IN_PROGRESS,
        closedAt: input.result === VerificationResult.PASSED ? verifiedAt : null,
        version: { increment: 1 },
      },
    });

    if (locked.count !== 1) {
      throw new HttpError(
        409,
        "WORK_ORDER_VERSION_CONFLICT",
        "The WorkOrder changed before verification was saved. Refresh and retry.",
      );
    }

    const verification = await transaction.verificationRecord.create({
      data: {
        workOrderId,
        verifierId: actor.id,
        result: input.result,
        notes: input.notes,
        verifiedAt,
      },
    });

    if (input.result === VerificationResult.FAILED) {
      await transaction.workOrderStatusHistory.create({
        data: {
          workOrderId,
          fromStatus: WorkOrderStatus.COMPLETED,
          toStatus: WorkOrderStatus.IN_PROGRESS,
          changedById: actor.id,
          reason:
            input.notes ?? "Administrator verification failed; additional repair work is required.",
        },
      });

      for (const assignment of workOrder.assignments) {
        await transaction.notification.create({
          data: {
            recipientId: assignment.workerProfile.user.id,
            type: NotificationType.VERIFICATION,
            title: "维修验收未通过",
            body: `${workOrder.workOrderNo} 需要继续维修：${input.notes ?? "请查看管理员验收记录。"}`,
            route: `/worker/tasks/${workOrderId}`,
          },
        });
      }

      for (const link of workOrder.requestLinks) {
        await transaction.notification.create({
          data: {
            recipientId: link.request.requesterId,
            type: NotificationType.REPAIR_UPDATE,
            title: "维修任务继续处理中",
            body: `${workOrder.workOrderNo} 现场验收未通过，维修人员将继续处理。`,
            route: `/student/requests/${link.request.id}`,
          },
        });
      }

      await transaction.auditEvent.create({
        data: {
          actorId: actor.id,
          action: "VERIFICATION_FAILED",
          entityType: "WorkOrder",
          entityId: workOrderId,
          beforeData: { status: WorkOrderStatus.COMPLETED },
          afterData: {
            status: WorkOrderStatus.IN_PROGRESS,
            verificationId: verification.id,
            notes: input.notes,
          },
        },
      });

      return { verification, timeProfileUpdate: null };
    }

    const timeProfileUpdate = await updateRepairTimeProfileFromVerifiedWorkOrder(transaction, {
      workOrderId,
      repairTypeId: workOrder.repairTypeId,
      actualDurationMinutes,
      workerReportedMinutes: workOrder.workerReportedMinutes,
      verifiedAt,
    });

    await transaction.workAssignment.updateMany({
      where: { workOrderId, status: AssignmentStatus.ACTIVE },
      data: {
        status: AssignmentStatus.COMPLETED,
        endedAt: verifiedAt,
      },
    });

    await transaction.workOrderStatusHistory.create({
      data: {
        workOrderId,
        fromStatus: WorkOrderStatus.COMPLETED,
        toStatus: WorkOrderStatus.CLOSED,
        changedById: actor.id,
        reason: "Administrator verified the repair result and closed the WorkOrder.",
      },
    });

    for (const assignment of workOrder.assignments) {
      await transaction.notification.create({
        data: {
          recipientId: assignment.workerProfile.user.id,
          type: NotificationType.VERIFICATION,
          title: "维修任务已通过验收",
          body: `${workOrder.workOrderNo} 已通过管理员现场验收并关闭。`,
          route: `/worker/tasks/${workOrderId}`,
        },
      });
    }

    for (const link of workOrder.requestLinks) {
      await transaction.notification.create({
        data: {
          recipientId: link.request.requesterId,
          type: NotificationType.REPAIR_UPDATE,
          title: "维修任务已完成",
          body: `${workOrder.workOrderNo} 已通过管理员验收并关闭。`,
          route: `/student/requests/${link.request.id}`,
        },
      });
    }

    await transaction.auditEvent.create({
      data: {
        actorId: actor.id,
        action: "VERIFICATION_PASSED",
        entityType: "WorkOrder",
        entityId: workOrderId,
        beforeData: {
          status: WorkOrderStatus.COMPLETED,
          estimatedDurationMinutes: workOrder.estimatedDurationMinutes,
          actualRepairDurationMinutes: actualDurationMinutes,
        },
        afterData: {
          status: WorkOrderStatus.CLOSED,
          verificationId: verification.id,
          oldProfileEstimateMinutes: timeProfileUpdate.update.oldEstimateMinutes,
          newProfileEstimateMinutes: timeProfileUpdate.update.newEstimateMinutes,
          profileSampleCountAfter: timeProfileUpdate.update.sampleCountAfter,
        },
      },
    });

    return { verification, timeProfileUpdate };
  });

  const detail = await findWorkOrderDetail(workOrderId);
  if (!detail) {
    throw new HttpError(
      404,
      "WORK_ORDER_NOT_FOUND",
      "The WorkOrder does not exist after verification.",
    );
  }

  return {
    workOrder: detail,
    verification: transactionResult.verification,
    timeProfileUpdate: transactionResult.timeProfileUpdate,
  };
}

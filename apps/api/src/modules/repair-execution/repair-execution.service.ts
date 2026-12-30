import {
  AssignmentStatus,
  NotificationType,
  RepairRecordResult,
  ReservationStatus,
  WorkOrderStatus,
  type Prisma,
} from "../../generated/prisma/client";
import { prisma } from "../../config/database";
import type { RequestActor } from "../../types/auth";
import { HttpError } from "../../utils/http-error";
import { findWorkOrderDetail } from "../work-order/work-order.repository";
import type {
  CompleteRepairInput,
  PauseRepairInput,
  ResumeRepairInput,
  StartRepairInput,
  WaitForPartsInput,
} from "./repair-execution.schema";

function minutesBetween(startedAt: Date, endedAt: Date) {
  const milliseconds = endedAt.getTime() - startedAt.getTime();
  if (milliseconds <= 0) {
    throw new HttpError(
      400,
      "INVALID_REPAIR_TIME_RANGE",
      "The repair end time must be later than the start time.",
    );
  }
  return Math.max(1, Math.round(milliseconds / 60_000));
}

async function getWorkerContext(actor: RequestActor, workOrderId: string) {
  const profile = await prisma.maintenanceWorkerProfile.findUnique({
    where: { userId: actor.id },
  });
  if (!profile || !profile.active) {
    throw new HttpError(404, "WORKER_PROFILE_NOT_FOUND", "The worker profile is unavailable.");
  }

  const assignment = await prisma.workAssignment.findFirst({
    where: {
      workOrderId,
      workerProfileId: profile.id,
      status: AssignmentStatus.ACTIVE,
    },
    include: {
      workOrder: {
        include: {
          repairPlan: true,
          repairRecords: {
            orderBy: { startedAt: "asc" },
          },
          partReservations: {
            where: { status: ReservationStatus.RESERVED },
            include: {
              stock: { include: { part: true } },
            },
          },
          requestLinks: {
            where: { active: true },
            include: {
              request: { select: { id: true, requesterId: true } },
            },
          },
        },
      },
      assignedBy: {
        select: { id: true, email: true, displayName: true },
      },
    },
  });

  if (!assignment) {
    throw new HttpError(
      403,
      "WORK_ORDER_NOT_ASSIGNED_TO_WORKER",
      "Only the currently assigned maintenance worker may execute this WorkOrder.",
    );
  }

  return { profile, assignment, workOrder: assignment.workOrder };
}

function getOpenRecord(
  records: Array<{
    id: string;
    startedAt: Date;
    endedAt: Date | null;
    result: RepairRecordResult;
    workDescription: string;
  }>,
) {
  return records.find((record) => record.endedAt === null) ?? null;
}

async function updateActualRepairTotal(transaction: Prisma.TransactionClient, workOrderId: string) {
  const records = await transaction.repairRecord.findMany({
    where: {
      workOrderId,
      endedAt: { not: null },
      actualRepairMinutes: { not: null },
    },
    select: { actualRepairMinutes: true },
  });
  const total = records.reduce((sum, row) => sum + (row.actualRepairMinutes ?? 0), 0);
  await transaction.workOrder.update({
    where: { id: workOrderId },
    data: { actualRepairDurationMinutes: total },
  });
  return total;
}

async function notifyLinkedRequesters(
  transaction: Prisma.TransactionClient,
  workOrderId: string,
  params: { title: string; body: string },
) {
  const links = await transaction.requestWorkOrder.findMany({
    where: { workOrderId, active: true },
    include: { request: { select: { id: true, requesterId: true } } },
  });

  for (const link of links) {
    await transaction.notification.create({
      data: {
        recipientId: link.request.requesterId,
        type: NotificationType.REPAIR_UPDATE,
        title: params.title,
        body: params.body,
        route: `/student/requests/${link.request.id}`,
      },
    });
  }
}

async function closeOpenRecord(
  transaction: Prisma.TransactionClient,
  record: {
    id: string;
    startedAt: Date;
    workDescription: string;
  },
  params: {
    endedAt: Date;
    result: RepairRecordResult;
    workDescription?: string;
    pauseReason?: string;
  },
) {
  const actualRepairMinutes = minutesBetween(record.startedAt, params.endedAt);
  return transaction.repairRecord.update({
    where: { id: record.id },
    data: {
      endedAt: params.endedAt,
      actualRepairMinutes,
      result: params.result,
      workDescription: params.workDescription ?? record.workDescription,
      pauseReason: params.pauseReason,
    },
  });
}

async function consumeReservedParts(
  transaction: Prisma.TransactionClient,
  workOrderId: string,
  repairRecordId: string,
  consumptions: CompleteRepairInput["consumptions"],
) {
  const consumed: Array<{ partId: string; stockId: string; quantity: number }> = [];

  for (const requested of consumptions) {
    let remaining = requested.quantity;
    const reservations = await transaction.partReservation.findMany({
      where: {
        workOrderId,
        status: ReservationStatus.RESERVED,
        stock: { partId: requested.partId },
      },
      include: { stock: true },
      orderBy: { reservedAt: "asc" },
    });

    const totalReserved = reservations.reduce((sum, row) => sum + row.quantity, 0);
    if (totalReserved < requested.quantity) {
      throw new HttpError(
        409,
        "PART_CONSUMPTION_EXCEEDS_RESERVATION",
        "The requested part consumption exceeds the quantity reserved for this WorkOrder.",
        {
          partId: requested.partId,
          requestedQuantity: requested.quantity,
          reservedQuantity: totalReserved,
        },
      );
    }

    for (const reservation of reservations) {
      if (remaining <= 0) break;
      const quantity = Math.min(remaining, reservation.quantity);

      const stockUpdated = await transaction.inventoryStock.updateMany({
        where: {
          id: reservation.stockId,
          quantityOnHand: { gte: quantity },
          quantityReserved: { gte: quantity },
        },
        data: {
          quantityOnHand: { decrement: quantity },
          quantityReserved: { decrement: quantity },
        },
      });
      if (stockUpdated.count !== 1) {
        throw new HttpError(
          409,
          "INVENTORY_CHANGED",
          "Inventory changed while parts were being consumed. Refresh and retry.",
        );
      }

      await transaction.partConsumption.create({
        data: {
          repairRecordId,
          partId: requested.partId,
          stockId: reservation.stockId,
          quantity,
        },
      });

      if (quantity === reservation.quantity) {
        await transaction.partReservation.update({
          where: { id: reservation.id },
          data: {
            status: ReservationStatus.CONSUMED,
            releasedAt: new Date(),
          },
        });
      } else {
        await transaction.partReservation.update({
          where: { id: reservation.id },
          data: { quantity: { decrement: quantity } },
        });
      }

      consumed.push({
        partId: requested.partId,
        stockId: reservation.stockId,
        quantity,
      });
      remaining -= quantity;
    }
  }

  return consumed;
}

async function releaseUnusedReservations(
  transaction: Prisma.TransactionClient,
  workOrderId: string,
) {
  const reservations = await transaction.partReservation.findMany({
    where: { workOrderId, status: ReservationStatus.RESERVED },
  });

  for (const reservation of reservations) {
    const stockUpdated = await transaction.inventoryStock.updateMany({
      where: {
        id: reservation.stockId,
        quantityReserved: { gte: reservation.quantity },
      },
      data: { quantityReserved: { decrement: reservation.quantity } },
    });
    if (stockUpdated.count !== 1) {
      throw new HttpError(
        409,
        "INVENTORY_CHANGED",
        "Inventory changed while unused reservations were being released.",
      );
    }
    await transaction.partReservation.update({
      where: { id: reservation.id },
      data: {
        status: ReservationStatus.RELEASED,
        releasedAt: new Date(),
      },
    });
  }
}

export async function getWorkerExecutionDetail(actor: RequestActor, workOrderId: string) {
  const profile = await prisma.maintenanceWorkerProfile.findUnique({
    where: { userId: actor.id },
    select: { id: true, active: true },
  });
  if (!profile || !profile.active) {
    throw new HttpError(404, "WORKER_PROFILE_NOT_FOUND", "The worker profile is unavailable.");
  }

  // Historical tasks remain visible to the worker who owned the assignment.
  // Mutation methods still call getWorkerContext and require an ACTIVE assignment.
  const assignment = await prisma.workAssignment.findFirst({
    where: {
      workOrderId,
      workerProfileId: profile.id,
      status: { in: [AssignmentStatus.ACTIVE, AssignmentStatus.COMPLETED] },
    },
    select: { id: true },
  });
  if (!assignment) {
    throw new HttpError(
      403,
      "WORK_ORDER_NOT_ASSIGNED_TO_WORKER",
      "Only a worker assigned to this WorkOrder may view its details.",
    );
  }

  const detail = await findWorkOrderDetail(workOrderId);
  if (!detail) {
    throw new HttpError(404, "WORK_ORDER_NOT_FOUND", "The WorkOrder does not exist.");
  }
  return detail;
}

export async function startRepair(
  actor: RequestActor,
  workOrderId: string,
  input: StartRepairInput,
) {
  const { profile, workOrder } = await getWorkerContext(actor, workOrderId);
  if (
    workOrder.status !== WorkOrderStatus.SCHEDULED &&
    workOrder.status !== WorkOrderStatus.ASSIGNED
  ) {
    throw new HttpError(
      409,
      "WORK_ORDER_NOT_STARTABLE",
      `A WorkOrder in ${workOrder.status} status cannot be started.`,
    );
  }
  if (getOpenRecord(workOrder.repairRecords)) {
    throw new HttpError(409, "REPAIR_SESSION_ALREADY_OPEN", "A repair session is already active.");
  }

  const startedAt = input.startedAt ?? new Date();
  await prisma.$transaction(async (transaction) => {
    const claim = await transaction.workOrder.updateMany({
      where: {
        id: workOrderId,
        version: workOrder.version,
        status: workOrder.status,
        assignments: { some: { status: "ACTIVE", workerProfile: { userId: actor.id } } },
      },
      data: { workerEstimateMinutes: input.workerEstimateMinutes, version: { increment: 1 } },
    });
    if (!claim.count) throw new HttpError(409, "ORDER_CHANGED", "工单或派工已变化，请刷新后重试。");
    await transaction.repairRecord.create({
      data: {
        workOrderId,
        workerProfileId: profile.id,
        startedAt,
        result: RepairRecordResult.IN_PROGRESS,
        workDescription: input.workDescription ?? "Repair work started.",
      },
    });
    await transaction.workOrder.update({
      where: { id: workOrderId },
      data: { status: WorkOrderStatus.IN_PROGRESS },
    });
    await transaction.workOrderStatusHistory.create({
      data: {
        workOrderId,
        fromStatus: workOrder.status,
        toStatus: WorkOrderStatus.IN_PROGRESS,
        changedById: actor.id,
        reason: "Assigned worker started repair work.",
      },
    });
    await notifyLinkedRequesters(transaction, workOrderId, {
      title: "维修已开始",
      body: `${workOrder.workOrderNo} 已开始维修。`,
    });
    await transaction.auditEvent.create({
      data: {
        actorId: actor.id,
        action: "REPAIR_STARTED",
        entityType: "WorkOrder",
        entityId: workOrderId,
        metadata: { startedAt: startedAt.toISOString() },
      },
    });
  });

  return getWorkerExecutionDetail(actor, workOrderId);
}

export async function pauseRepair(
  actor: RequestActor,
  workOrderId: string,
  input: PauseRepairInput,
) {
  const { workOrder } = await getWorkerContext(actor, workOrderId);
  if (workOrder.status !== WorkOrderStatus.IN_PROGRESS) {
    throw new HttpError(
      409,
      "WORK_ORDER_NOT_IN_PROGRESS",
      "Only an in-progress WorkOrder can be paused.",
    );
  }
  const openRecord = getOpenRecord(workOrder.repairRecords);
  if (!openRecord) {
    throw new HttpError(
      409,
      "NO_ACTIVE_REPAIR_SESSION",
      "There is no active repair session to pause.",
    );
  }
  const endedAt = input.endedAt ?? new Date();

  await prisma.$transaction(async (transaction) => {
    const claim = await transaction.workOrder.updateMany({
      where: {
        id: workOrderId,
        version: workOrder.version,
        status: workOrder.status,
        assignments: { some: { status: "ACTIVE", workerProfile: { userId: actor.id } } },
      },
      data: { version: { increment: 1 } },
    });
    if (!claim.count) throw new HttpError(409, "ORDER_CHANGED", "工单或派工已变化，请刷新后重试。");
    await closeOpenRecord(transaction, openRecord, {
      endedAt,
      result: RepairRecordResult.PAUSED,
      workDescription: input.workDescription,
      pauseReason: input.reason,
    });
    const total = await updateActualRepairTotal(transaction, workOrderId);
    await transaction.auditEvent.create({
      data: {
        actorId: actor.id,
        action: "REPAIR_PAUSED",
        entityType: "WorkOrder",
        entityId: workOrderId,
        metadata: { endedAt: endedAt.toISOString(), reason: input.reason, activeMinutes: total },
      },
    });
  });

  return getWorkerExecutionDetail(actor, workOrderId);
}

export async function resumeRepair(
  actor: RequestActor,
  workOrderId: string,
  input: ResumeRepairInput,
) {
  const { profile, workOrder } = await getWorkerContext(actor, workOrderId);
  if (
    workOrder.status !== WorkOrderStatus.IN_PROGRESS &&
    workOrder.status !== WorkOrderStatus.WAITING_FOR_PARTS
  ) {
    throw new HttpError(
      409,
      "WORK_ORDER_NOT_RESUMABLE",
      `A WorkOrder in ${workOrder.status} status cannot be resumed.`,
    );
  }
  if (getOpenRecord(workOrder.repairRecords)) {
    throw new HttpError(409, "REPAIR_SESSION_ALREADY_OPEN", "A repair session is already active.");
  }
  const startedAt = input.startedAt ?? new Date();

  await prisma.$transaction(async (transaction) => {
    const claim = await transaction.workOrder.updateMany({
      where: {
        id: workOrderId,
        version: workOrder.version,
        status: workOrder.status,
        assignments: { some: { status: "ACTIVE", workerProfile: { userId: actor.id } } },
      },
      data: { version: { increment: 1 } },
    });
    if (!claim.count) throw new HttpError(409, "ORDER_CHANGED", "工单或派工已变化，请刷新后重试。");
    await transaction.repairRecord.create({
      data: {
        workOrderId,
        workerProfileId: profile.id,
        startedAt,
        result: RepairRecordResult.IN_PROGRESS,
        workDescription: input.workDescription ?? "Repair work resumed.",
      },
    });
    if (workOrder.status === WorkOrderStatus.WAITING_FOR_PARTS) {
      await transaction.workOrder.update({
        where: { id: workOrderId },
        data: { status: WorkOrderStatus.IN_PROGRESS },
      });
      await transaction.workOrderStatusHistory.create({
        data: {
          workOrderId,
          fromStatus: WorkOrderStatus.WAITING_FOR_PARTS,
          toStatus: WorkOrderStatus.IN_PROGRESS,
          changedById: actor.id,
          reason: "Repair work resumed after the waiting period.",
        },
      });
    }
    await transaction.auditEvent.create({
      data: {
        actorId: actor.id,
        action: "REPAIR_RESUMED",
        entityType: "WorkOrder",
        entityId: workOrderId,
        metadata: { startedAt: startedAt.toISOString() },
      },
    });
  });

  return getWorkerExecutionDetail(actor, workOrderId);
}

export async function waitForParts(
  actor: RequestActor,
  workOrderId: string,
  input: WaitForPartsInput,
) {
  const { workOrder } = await getWorkerContext(actor, workOrderId);
  if (workOrder.status !== WorkOrderStatus.IN_PROGRESS) {
    throw new HttpError(
      409,
      "WORK_ORDER_NOT_IN_PROGRESS",
      "Only an in-progress WorkOrder can enter WAITING_FOR_PARTS.",
    );
  }
  const openRecord = getOpenRecord(workOrder.repairRecords);
  if (!openRecord) {
    throw new HttpError(409, "NO_ACTIVE_REPAIR_SESSION", "There is no active repair session.");
  }
  const endedAt = input.endedAt ?? new Date();

  await prisma.$transaction(async (transaction) => {
    const claim = await transaction.workOrder.updateMany({
      where: {
        id: workOrderId,
        version: workOrder.version,
        status: workOrder.status,
        assignments: { some: { status: "ACTIVE", workerProfile: { userId: actor.id } } },
      },
      data: { version: { increment: 1 } },
    });
    if (!claim.count) throw new HttpError(409, "ORDER_CHANGED", "工单或派工已变化，请刷新后重试。");
    await closeOpenRecord(transaction, openRecord, {
      endedAt,
      result: RepairRecordResult.WAITING_FOR_PARTS,
      workDescription: input.workDescription,
      pauseReason: input.reason,
    });
    const total = await updateActualRepairTotal(transaction, workOrderId);
    await transaction.workOrder.update({
      where: { id: workOrderId },
      data: { status: WorkOrderStatus.WAITING_FOR_PARTS },
    });
    await transaction.workOrderStatusHistory.create({
      data: {
        workOrderId,
        fromStatus: WorkOrderStatus.IN_PROGRESS,
        toStatus: WorkOrderStatus.WAITING_FOR_PARTS,
        changedById: actor.id,
        reason: input.reason,
      },
    });
    await notifyLinkedRequesters(transaction, workOrderId, {
      title: "维修等待配件",
      body: `${workOrder.workOrderNo} 暂停维修，正在等待所需配件。`,
    });
    await transaction.auditEvent.create({
      data: {
        actorId: actor.id,
        action: "REPAIR_WAITING_FOR_PARTS",
        entityType: "WorkOrder",
        entityId: workOrderId,
        metadata: { endedAt: endedAt.toISOString(), reason: input.reason, activeMinutes: total },
      },
    });
  });

  return getWorkerExecutionDetail(actor, workOrderId);
}

export async function completeRepair(
  actor: RequestActor,
  workOrderId: string,
  input: CompleteRepairInput,
) {
  const { assignment, workOrder } = await getWorkerContext(actor, workOrderId);
  if (workOrder.status !== WorkOrderStatus.IN_PROGRESS) {
    throw new HttpError(
      409,
      "WORK_ORDER_NOT_IN_PROGRESS",
      "Only an in-progress WorkOrder can be completed by a worker.",
    );
  }
  const openRecord = getOpenRecord(workOrder.repairRecords);
  if (!openRecord) {
    throw new HttpError(409, "NO_ACTIVE_REPAIR_SESSION", "There is no active repair session.");
  }
  const endedAt = input.endedAt ?? new Date();

  await prisma.$transaction(async (transaction) => {
    await transaction.$queryRaw`SELECT id FROM "WorkOrder" WHERE id = ${workOrderId} FOR UPDATE`;
    if (await transaction.partRequest.count({ where: { workOrderId, status: "PENDING" } }))
      throw new HttpError(409, "PART_PENDING", "还有配件申请待审批，请先联系管理员处理。");
    const current = await transaction.workOrder.findUniqueOrThrow({ where: { id: workOrderId } });
    if (
      current.status !== "IN_PROGRESS" ||
      current.version !== (input.version ?? workOrder.version)
    )
      throw new HttpError(409, "ORDER_CHANGED", "工单已变化，请刷新核对配件用量。");
    const finalRecord = await closeOpenRecord(transaction, openRecord, {
      endedAt,
      result: RepairRecordResult.WORK_COMPLETED,
      workDescription: input.workDescription,
    });
    const consumed = await consumeReservedParts(
      transaction,
      workOrderId,
      finalRecord.id,
      input.consumptions,
    );
    await releaseUnusedReservations(transaction, workOrderId);
    const total = await updateActualRepairTotal(transaction, workOrderId);

    await transaction.workOrder.update({
      where: { id: workOrderId },
      data: {
        status: WorkOrderStatus.COMPLETED,
        actualRepairDurationMinutes: total,
        workerReportedMinutes: input.workerReportedMinutes ?? null,
        version: { increment: 1 },
      },
    });
    await transaction.workOrderStatusHistory.create({
      data: {
        workOrderId,
        fromStatus: WorkOrderStatus.IN_PROGRESS,
        toStatus: WorkOrderStatus.COMPLETED,
        changedById: actor.id,
        reason:
          "Assigned worker reported repair work completed; administrator verification is required.",
      },
    });
    await notifyLinkedRequesters(transaction, workOrderId, {
      title: "维修人员已完成作业",
      body: `${workOrder.workOrderNo} 已由维修人员报告完成，等待管理员现场验收。`,
    });
    await transaction.notification.create({
      data: {
        recipientId: assignment.assignedById,
        type: NotificationType.VERIFICATION,
        title: "维修任务等待验收",
        body: `${workOrder.workOrderNo} 已完成维修，请安排现场验收。`,
        route: `/admin/work-orders/${workOrderId}`,
      },
    });
    await transaction.auditEvent.create({
      data: {
        actorId: actor.id,
        action: "REPAIR_COMPLETED",
        entityType: "WorkOrder",
        entityId: workOrderId,
        beforeData: { status: WorkOrderStatus.IN_PROGRESS },
        afterData: {
          status: WorkOrderStatus.COMPLETED,
          actualRepairDurationMinutes: total,
          consumptions: consumed,
        },
      },
    });
  });

  return getWorkerExecutionDetail(actor, workOrderId);
}

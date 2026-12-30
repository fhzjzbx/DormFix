import { targetHours } from "../work-order/work-order.service";
import { ensureCalendar } from "../../integrations/calendar/mock-calendar.adapter";
import { determinePartsReady } from "../repair-planning/repair-planning.service";
import {
  AccountStatus,
  AssignmentStatus,
  AvailabilityStatus,
  NotificationType,
  ReservationStatus,
  UserRole,
  WorkOrderStatus,
  type Prisma,
} from "../../generated/prisma/client";
import { prisma } from "../../config/database";
import { env } from "../../config/env";
import type { RequestActor } from "../../types/auth";
import { HttpError } from "../../utils/http-error";
import { dayRangeInTimeZone } from "../../utils/time-zone";
import { findWorkOrderDetail } from "../work-order/work-order.repository";
import type { AssignWorkOrderInput, GenerateDispatchRecommendationInput } from "./dispatch.schema";

import { scoreDispatch, SCORE_WEIGHTS } from "./score";

function addMinutes(value: Date, minutes: number) {
  return new Date(value.getTime() + minutes * 60_000);
}

function roundScore(value: number) {
  return Math.round(value * 100) / 100;
}

async function getDispatchableWorkOrder(workOrderId: string) {
  await ensureCalendar(prisma);
  const workOrder = await prisma.workOrder.findUnique({
    where: { id: workOrderId },
    include: {
      repairPlan: true,
      room: { include: { floor: true } },
      publicArea: true,
      skillRequirements: { include: { skill: true } },
      partRequirements: { include: { part: true } },
      assignments: { where: { status: AssignmentStatus.ACTIVE } },
    },
  });

  if (!workOrder) {
    throw new HttpError(404, "WORK_ORDER_NOT_FOUND", "The WorkOrder does not exist.");
  }

  if (!workOrder.repairPlan) {
    throw new HttpError(409, "REPAIR_PLAN_REQUIRED", "A RepairPlan is required before dispatch.");
  }

  if (
    workOrder.status !== WorkOrderStatus.CREATED &&
    workOrder.status !== WorkOrderStatus.ASSIGNED &&
    workOrder.status !== WorkOrderStatus.SCHEDULED
  ) {
    throw new HttpError(
      409,
      "WORK_ORDER_NOT_DISPATCHABLE",
      `A WorkOrder in ${workOrder.status} status cannot be dispatched.`,
    );
  }

  if (!workOrder.assignments.length)
    workOrder.repairPlan.partsReady = await determinePartsReady(prisma, workOrder.partRequirements);
  return workOrder;
}

function targetDormitoryId(workOrder: Awaited<ReturnType<typeof getDispatchableWorkOrder>>) {
  return workOrder.room?.floor.dormitoryId ?? workOrder.publicArea?.dormitoryId ?? null;
}

function calculateSkillScore(
  requiredSkillIds: string[],
  workerSkills: Array<{
    skillId: string;
    proficiency: number;
    certified: boolean;
    validUntil: Date | null;
  }>,
  at: Date,
) {
  if (requiredSkillIds.length === 0) {
    return { score: 100, missingSkillIds: [] as string[] };
  }

  const validSkills = workerSkills.filter(
    (entry) => entry.certified && (!entry.validUntil || entry.validUntil >= at),
  );
  const bySkill = new Map(validSkills.map((entry) => [entry.skillId, entry]));
  const missingSkillIds = requiredSkillIds.filter((skillId) => !bySkill.has(skillId));

  if (missingSkillIds.length > 0) {
    const coverage = (requiredSkillIds.length - missingSkillIds.length) / requiredSkillIds.length;
    return { score: roundScore(coverage * 50), missingSkillIds };
  }

  const averageProficiency =
    requiredSkillIds.reduce((sum, skillId) => sum + (bySkill.get(skillId)?.proficiency ?? 1), 0) /
    requiredSkillIds.length;

  return {
    // Proficiency 1/2/3 maps to 80/90/100 while still requiring certification.
    score: roundScore(Math.min(100, 70 + averageProficiency * 10)),
    missingSkillIds,
  };
}

function calculateAvailabilityScore(
  slots: Array<{ startAt: Date; endAt: Date; status: AvailabilityStatus }>,
  assignmentConflicts: number,
  desiredStartAt: Date,
  desiredEndAt: Date,
) {
  const hasCoveringAvailableSlot = slots.some(
    (slot) =>
      slot.status === AvailabilityStatus.AVAILABLE &&
      slot.startAt <= desiredStartAt &&
      slot.endAt >= desiredEndAt,
  );

  const hasBlockingSlot = slots.some(
    (slot) =>
      slot.status !== AvailabilityStatus.AVAILABLE &&
      slot.startAt < desiredEndAt &&
      slot.endAt > desiredStartAt,
  );

  if (!hasCoveringAvailableSlot || hasBlockingSlot || assignmentConflicts > 0) return 0;
  return 100;
}

async function calculateWorkloadScore(
  workerProfileId: string,
  maxDailyMinutes: number,
  desiredStartAt: Date,
) {
  const { start, end } = dayRangeInTimeZone(desiredStartAt, env.businessTimeZone);
  const assignments = await prisma.workAssignment.findMany({
    where: {
      workerProfileId,
      status: AssignmentStatus.ACTIVE,
      scheduledStartAt: { gte: start, lt: end },
    },
    include: {
      workOrder: {
        select: {
          scheduledDurationMinutes: true,
          estimatedDurationMinutes: true,
        },
      },
    },
  });

  const assignedMinutes = assignments.reduce(
    (sum, assignment) =>
      sum +
      (assignment.workOrder.scheduledDurationMinutes ??
        assignment.workOrder.estimatedDurationMinutes),
    0,
  );
  const safeCapacity = Math.max(1, maxDailyMinutes);
  const utilization = Math.min(1, assignedMinutes / safeCapacity);

  return {
    assignedMinutes,
    score: roundScore((1 - utilization) * 100),
  };
}

async function loadRoster(workOrderId: string, input: GenerateDispatchRecommendationInput) {
  const workOrder = await getDispatchableWorkOrder(workOrderId);
  const durationMinutes = workOrder.scheduledDurationMinutes ?? workOrder.estimatedDurationMinutes;
  const desiredEndAt = addMinutes(input.desiredStartAt, durationMinutes);
  const requiredSkillIds = workOrder.skillRequirements
    .filter((entry) => entry.required)
    .map((entry) => entry.skillId);
  const dormitoryId = targetDormitoryId(workOrder);

  const workers = await prisma.maintenanceWorkerProfile.findMany({
    where: {
      active: true,
      user: {
        role: UserRole.MAINTENANCE_WORKER,
        status: AccountStatus.ACTIVE,
      },
    },
    include: {
      user: {
        select: { id: true, email: true, displayName: true },
      },
      homeDormitory: {
        select: { id: true, code: true, name: true },
      },
      skills: {
        include: { skill: true },
      },
      availability: {
        where: {
          startAt: { lt: desiredEndAt },
          endAt: { gt: input.desiredStartAt },
        },
      },
      assignments: {
        where: {
          status: AssignmentStatus.ACTIVE,
          scheduledStartAt: { lt: desiredEndAt },
          scheduledEndAt: { gt: input.desiredStartAt },
        },
        select: { id: true },
      },
    },
  });

  if (workers.length === 0) {
    throw new HttpError(409, "NO_ACTIVE_WORKERS", "No active maintenance workers are available.");
  }

  return { workers, workOrder, durationMinutes, desiredEndAt, requiredSkillIds, dormitoryId };
}
export async function directRoster(
  workOrderId: string,
  input: GenerateDispatchRecommendationInput,
) {
  const { workers, workOrder, desiredEndAt, requiredSkillIds, dormitoryId } = await loadRoster(
    workOrderId,
    input,
  );
  const active = await prisma.workAssignment.findFirst({
    where: { workOrderId, status: "ACTIVE" },
  });
  return workers
    .map((w) => {
      const local = !!dormitoryId && w.homeDormitoryId === dormitoryId;
      const qualified = requiredSkillIds.every((id) =>
        w.skills.some(
          (s) =>
            s.skillId === id &&
            s.certified &&
            (!s.validUntil || s.validUntil >= input.desiredStartAt),
        ),
      );
      const reason =
        active?.workerProfileId === w.id
          ? "当前负责人"
          : !qualified
            ? "缺少所需资质"
            : w.assignments.length
              ? "已有任务"
              : !calculateAvailabilityScore(w.availability, 0, input.desiredStartAt, desiredEndAt)
                ? "不在班"
                : !workOrder.repairPlan?.partsReady
                  ? "配件待备齐"
                  : "";
      return { workerProfileId: w.id, worker: { displayName: w.user.displayName }, local, reason };
    })
    .sort(
      (a, b) =>
        Number(!!a.reason) - Number(!!b.reason) ||
        Number(b.local) - Number(a.local) ||
        a.worker.displayName.localeCompare(b.worker.displayName, "zh"),
    );
}
export async function generateDispatchRecommendations(
  actor: RequestActor,
  workOrderId: string,
  input: GenerateDispatchRecommendationInput,
) {
  const { workers, workOrder, durationMinutes, desiredEndAt, requiredSkillIds, dormitoryId } =
    await loadRoster(workOrderId, input);
  const scored = await Promise.all(
    workers.map(async (worker) => {
      const skill = calculateSkillScore(requiredSkillIds, worker.skills, input.desiredStartAt);
      const availabilityScore = calculateAvailabilityScore(
        worker.availability,
        worker.assignments.length,
        input.desiredStartAt,
        desiredEndAt,
      );
      const workload = await calculateWorkloadScore(
        worker.id,
        worker.maxDailyMinutes,
        input.desiredStartAt,
      );
      const locationScore = dormitoryId
        ? worker.homeDormitoryId === dormitoryId
          ? 100
          : worker.homeDormitoryId
            ? 25
            : 50
        : 75;
      const partsReadinessScore = workOrder.repairPlan?.partsReady ? 100 : 0;

      const totalScore = scoreDispatch({
        skill: skill.score,
        availability: availabilityScore,
        workload: workload.score,
        location: locationScore,
        partsReadiness: partsReadinessScore,
      });

      const eligible =
        skill.missingSkillIds.length === 0 &&
        availabilityScore > 0 &&
        Boolean(workOrder.repairPlan?.partsReady);

      return {
        workerProfileId: worker.id,
        worker: worker.user,
        homeDormitory: worker.homeDormitory,
        skillScore: skill.score,
        availabilityScore,
        workloadScore: workload.score,
        locationScore,
        partsReadinessScore,
        totalScore,
        eligible,
        explanation: {
          missingRequiredSkillIds: skill.missingSkillIds,
          assignmentConflicts: worker.assignments.length,
          assignedMinutesOnDay: workload.assignedMinutes,
          maxDailyMinutes: worker.maxDailyMinutes,
          desiredStartAt: input.desiredStartAt.toISOString(),
          desiredEndAt: desiredEndAt.toISOString(),
          businessTimeZone: env.businessTimeZone,
          partsReady: Boolean(workOrder.repairPlan?.partsReady),
        },
      };
    }),
  );

  scored.sort((a, b) => {
    if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
    return b.totalScore - a.totalScore;
  });

  const ranked = scored.map((candidate, index) => ({ ...candidate, rank: index + 1 }));

  const run = await prisma.$transaction(async (transaction) => {
    const created = await transaction.dispatchRecommendationRun.create({
      data: {
        workOrderId,
        generatedById: actor.id,
        algorithmVersion: "RULES_V1",
        contextSnapshot: {
          desiredStartAt: input.desiredStartAt.toISOString(),
          desiredEndAt: desiredEndAt.toISOString(),
          durationMinutes,
          targetDormitoryId: dormitoryId,
          partsReady: Boolean(workOrder.repairPlan?.partsReady),
          weights: SCORE_WEIGHTS,
        },
      },
    });

    await transaction.dispatchCandidate.createMany({
      data: ranked.map((candidate) => ({
        recommendationRunId: created.id,
        workerProfileId: candidate.workerProfileId,
        rank: candidate.rank,
        skillScore: candidate.skillScore,
        availabilityScore: candidate.availabilityScore,
        workloadScore: candidate.workloadScore,
        locationScore: candidate.locationScore,
        partsReadinessScore: candidate.partsReadinessScore,
        totalScore: candidate.totalScore,
        explanation: candidate.explanation,
      })),
    });

    await transaction.auditEvent.create({
      data: {
        actorId: actor.id,
        action: "DISPATCH_RECOMMENDATIONS_GENERATED",
        entityType: "WorkOrder",
        entityId: workOrderId,
        metadata: {
          recommendationRunId: created.id,
          desiredStartAt: input.desiredStartAt.toISOString(),
          candidateCount: ranked.length,
        },
      },
    });

    return created;
  });

  return {
    runId: run.id,
    workOrderId,
    workOrderNo: workOrder.workOrderNo,
    desiredStartAt: input.desiredStartAt,
    desiredEndAt,
    scheduledDurationMinutes: durationMinutes,
    partsReady: Boolean(workOrder.repairPlan?.partsReady),
    weights: SCORE_WEIGHTS,
    candidates: ranked,
  };
}

async function validateWorkerForSchedule(
  workerProfileId: string,
  workOrder: Awaited<ReturnType<typeof getDispatchableWorkOrder>>,
  scheduledStartAt: Date,
  scheduledEndAt: Date,
) {
  const worker = await prisma.maintenanceWorkerProfile.findUnique({
    where: { id: workerProfileId },
    include: {
      user: true,
      skills: true,
      availability: {
        where: {
          startAt: { lt: scheduledEndAt },
          endAt: { gt: scheduledStartAt },
        },
      },
      assignments: {
        where: {
          status: AssignmentStatus.ACTIVE,
          scheduledStartAt: { lt: scheduledEndAt },
          scheduledEndAt: { gt: scheduledStartAt },
        },
      },
    },
  });

  if (
    !worker ||
    !worker.active ||
    worker.user.role !== UserRole.MAINTENANCE_WORKER ||
    worker.user.status !== AccountStatus.ACTIVE
  ) {
    throw new HttpError(404, "WORKER_NOT_FOUND", "The maintenance worker is unavailable.");
  }

  const requiredSkillIds = workOrder.skillRequirements
    .filter((entry) => entry.required)
    .map((entry) => entry.skillId);
  const validSkillIds = new Set(
    worker.skills
      .filter(
        (entry) => entry.certified && (!entry.validUntil || entry.validUntil >= scheduledStartAt),
      )
      .map((entry) => entry.skillId),
  );
  const missingSkillIds = requiredSkillIds.filter((skillId) => !validSkillIds.has(skillId));

  if (missingSkillIds.length > 0) {
    throw new HttpError(
      409,
      "WORKER_SKILL_MISMATCH",
      "The selected worker does not satisfy all required certified skills.",
      { missingSkillIds },
    );
  }

  const availabilityScore = calculateAvailabilityScore(
    worker.availability,
    worker.assignments.length,
    scheduledStartAt,
    scheduledEndAt,
  );
  if (availabilityScore === 0) {
    throw new HttpError(
      409,
      "WORKER_NOT_AVAILABLE",
      "The selected worker is unavailable or already assigned during the requested time window.",
    );
  }

  return worker;
}

export async function reserveRequiredParts(
  transaction: Prisma.TransactionClient,
  workOrderId: string,
  dormitoryId: string | null,
  requirements: Array<{
    partId: string;
    quantityRequired: number;
    required: boolean;
  }>,
  additional = false,
) {
  const existing = await transaction.partReservation.findMany({
    where: {
      workOrderId,
      status: ReservationStatus.RESERVED,
    },
  });
  if (!additional && existing.length > 0) return existing;

  const createdReservations = [];

  for (const requirement of requirements.filter((entry) => entry.required)) {
    let remaining = requirement.quantityRequired;
    const stocks = await transaction.inventoryStock.findMany({
      where: { partId: requirement.partId },
      include: { inventoryLocation: true },
    });

    stocks.sort((a, b) => {
      const aLocal = dormitoryId && a.inventoryLocation.dormitoryId === dormitoryId ? 1 : 0;
      const bLocal = dormitoryId && b.inventoryLocation.dormitoryId === dormitoryId ? 1 : 0;
      return bLocal - aLocal;
    });

    for (const stock of stocks) {
      if (remaining <= 0) break;
      const available = Math.max(0, stock.quantityOnHand - stock.quantityReserved);
      if (available <= 0) continue;

      const quantity = Math.min(remaining, available);
      const claim = await transaction.inventoryStock.updateMany({
        where: {
          id: stock.id,
          quantityReserved: stock.quantityReserved,
          quantityOnHand: { gte: stock.quantityReserved + quantity },
        },
        data: { quantityReserved: { increment: quantity } },
      });
      if (!claim.count) throw new HttpError(409, "INVENTORY_CHANGED", "库存已变化，请刷新后重试。");
      const reservation = await transaction.partReservation.create({
        data: {
          workOrderId,
          stockId: stock.id,
          quantity,
          status: ReservationStatus.RESERVED,
        },
      });
      createdReservations.push(reservation);
      remaining -= quantity;
    }

    if (remaining > 0) {
      throw new HttpError(
        409,
        "PARTS_NOT_READY_FOR_SCHEDULE",
        "Required parts are no longer available in sufficient quantity.",
        { partId: requirement.partId, missingQuantity: remaining },
      );
    }
  }

  return createdReservations;
}

export async function assignAndScheduleWorkOrder(
  actor: RequestActor,
  workOrderId: string,
  input: AssignWorkOrderInput,
) {
  const workOrder = await getDispatchableWorkOrder(workOrderId);

  const priority = input.priority ?? workOrder.priority;
  const urgency = { LOW: "低", MEDIUM: "中", HIGH: "高", EMERGENCY: "紧急" }[priority];
  const targetCompletionAt =
    priority === workOrder.priority
      ? workOrder.targetCompletionAt
      : new Date(workOrder.createdAt.getTime() + targetHours(priority) * 3600000);
  const previous = workOrder.assignments[0];
  if (previous && !input.replaceAssignmentId)
    throw new HttpError(409, "ACTIVE_ASSIGNMENT_EXISTS", "该工单已有派工，请刷新后选择改派。");
  if (previous?.id !== input.replaceAssignmentId)
    throw new HttpError(409, "ASSIGNMENT_CHANGED", "派工记录已变更，请刷新后重试。");
  if (previous?.workerProfileId === input.workerProfileId)
    throw new HttpError(409, "SAME_WORKER", "请选择另一位维修人员。");

  if (!workOrder.repairPlan?.partsReady) {
    throw new HttpError(
      409,
      "PARTS_NOT_READY_FOR_SCHEDULE",
      "Required parts must be ready before this WorkOrder can be scheduled.",
    );
  }

  const durationMinutes = workOrder.scheduledDurationMinutes ?? workOrder.estimatedDurationMinutes;
  const scheduledEndAt = addMinutes(input.scheduledStartAt, durationMinutes);
  const worker = await validateWorkerForSchedule(
    input.workerProfileId,
    workOrder,
    input.scheduledStartAt,
    scheduledEndAt,
  );
  const dormitoryId = targetDormitoryId(workOrder);

  await prisma.$transaction(async (transaction) => {
    const claimedWorkOrder = await transaction.workOrder.updateMany({
      where: {
        id: workOrderId,
        version: workOrder.version,
        status: {
          in: [WorkOrderStatus.CREATED, WorkOrderStatus.ASSIGNED, WorkOrderStatus.SCHEDULED],
        },
      },
      data: { version: { increment: 1 } },
    });
    if (claimedWorkOrder.count !== 1) {
      throw new HttpError(
        409,
        "WORK_ORDER_DISPATCH_CONFLICT",
        "The WorkOrder changed while it was being dispatched. Refresh and try again.",
      );
    }

    await transaction.$queryRaw`SELECT id FROM "MaintenanceWorkerProfile" WHERE id=${worker.id} FOR UPDATE`;
    if (
      await transaction.workAssignment.count({
        where: {
          workerProfileId: worker.id,
          status: "ACTIVE",
          scheduledStartAt: { lt: scheduledEndAt },
          scheduledEndAt: { gt: input.scheduledStartAt },
        },
      })
    )
      throw new HttpError(409, "WORKER_NOT_AVAILABLE", "该时段刚被占用，请重新生成候选。");
    const activeAssignment = await transaction.workAssignment.findFirst({
      where: { workOrderId, status: AssignmentStatus.ACTIVE },
      select: { id: true, workerProfile: { select: { userId: true } } },
    });
    if (activeAssignment?.id !== input.replaceAssignmentId)
      throw new HttpError(409, "ASSIGNMENT_CHANGED", "派工记录已变更，请刷新后重试。");
    if (activeAssignment) {
      await transaction.partRequest.updateMany({
        where: {
          workOrderId,
          status: "PENDING",
          requesterId: activeAssignment.workerProfile.userId,
        },
        data: {
          status: "WITHDRAWN",
          reviewedAt: new Date(),
          decision: "工单已改派，原申请自动撤回",
        },
      });
      await transaction.workAssignment.update({
        where: { id: activeAssignment.id },
        data: { status: AssignmentStatus.REASSIGNED, endedAt: new Date() },
      });
      await transaction.notification.create({
        data: {
          recipientId: activeAssignment.workerProfile.userId,
          type: NotificationType.ASSIGNMENT,
          title: "维修任务已改派",
          body: workOrder.workOrderNo + " 已改派给其他维修人员，无需前往。",
          route: "/worker/tasks",
        },
      });
    }

    const reservations = await reserveRequiredParts(
      transaction,
      workOrderId,
      dormitoryId,
      workOrder.partRequirements,
    );

    await transaction.workAssignment.create({
      data: {
        workOrderId,
        workerProfileId: worker.id,
        assignedById: actor.id,
        status: AssignmentStatus.ACTIVE,
        scheduledStartAt: input.scheduledStartAt,
        scheduledEndAt,
        notes: input.notes,
      },
    });

    await transaction.repairPlan.update({
      where: { workOrderId },
      data: { partsReady: true, scheduledStartAt: input.scheduledStartAt, scheduledEndAt },
    });

    await transaction.workOrder.update({
      where: { id: workOrderId },
      data: {
        status: WorkOrderStatus.SCHEDULED,
        priority,
        targetCompletionAt,
        estimatedResolutionAt: scheduledEndAt,
      },
    });

    if (workOrder.status !== WorkOrderStatus.ASSIGNED) {
      await transaction.workOrderStatusHistory.create({
        data: {
          workOrderId,
          fromStatus: workOrder.status,
          toStatus: WorkOrderStatus.ASSIGNED,
          changedById: actor.id,
          reason: `Assigned to ${worker.user.displayName}.`,
        },
      });
    }

    await transaction.workOrderStatusHistory.create({
      data: {
        workOrderId,
        fromStatus: WorkOrderStatus.ASSIGNED,
        toStatus: WorkOrderStatus.SCHEDULED,
        changedById: actor.id,
        reason: `Scheduled for ${input.scheduledStartAt.toISOString()}.`,
      },
    });

    await transaction.notification.create({
      data: {
        recipientId: worker.userId,
        type: NotificationType.ASSIGNMENT,
        title: "新的维修任务",
        body: `${workOrder.workOrderNo} 已安排给您，紧急程度：${urgency}，计划开始时间为 ${input.scheduledStartAt.toISOString()}。`,
        route: `/worker/tasks/${workOrderId}`,
      },
    });

    const linkedRequests = await transaction.requestWorkOrder.findMany({
      where: { workOrderId, active: true },
      include: { request: { select: { requesterId: true, id: true } } },
    });

    for (const link of linkedRequests) {
      await transaction.notification.create({
        data: {
          recipientId: link.request.requesterId,
          type: NotificationType.SCHEDULE,
          title: "维修时间已安排",
          body: `关联维修任务 ${workOrder.workOrderNo} 已安排维修时间。`,
          route: `/student/requests/${link.request.id}`,
        },
      });
    }

    await transaction.auditEvent.create({
      data: {
        actorId: actor.id,
        action: previous ? "WORK_ORDER_REASSIGNED" : "WORK_ORDER_ASSIGNED_AND_SCHEDULED",
        entityType: "WorkOrder",
        entityId: workOrderId,
        beforeData: {
          priority: workOrder.priority,
          targetCompletionAt: workOrder.targetCompletionAt?.toISOString() ?? null,
          status: workOrder.status,
          workerProfileId: previous?.workerProfileId ?? null,
        },
        afterData: {
          priority,
          targetCompletionAt: targetCompletionAt?.toISOString() ?? null,
          status: WorkOrderStatus.SCHEDULED,
          workerProfileId: worker.id,
          scheduledStartAt: input.scheduledStartAt.toISOString(),
          scheduledEndAt: scheduledEndAt.toISOString(),
          reservedPartRows: reservations.length,
        },
      },
    });
  });

  const detail = await findWorkOrderDetail(workOrderId);
  if (!detail) {
    throw new HttpError(404, "WORK_ORDER_NOT_FOUND", "The WorkOrder no longer exists.");
  }
  return detail;
}

export async function getLatestDispatchRecommendation(workOrderId: string) {
  const run = await prisma.dispatchRecommendationRun.findFirst({
    where: { workOrderId },
    orderBy: { generatedAt: "desc" },
    include: {
      candidates: {
        orderBy: { rank: "asc" },
        include: {
          workerProfile: {
            include: {
              user: { select: { id: true, email: true, displayName: true } },
              homeDormitory: { select: { id: true, code: true, name: true } },
            },
          },
        },
      },
    },
  });

  return run;
}

export async function getWorkerTasks(actor: RequestActor, includeCompleted = false) {
  const profile = await prisma.maintenanceWorkerProfile.findUnique({
    where: { userId: actor.id },
  });
  if (!profile || !profile.active) {
    throw new HttpError(404, "WORKER_PROFILE_NOT_FOUND", "The worker profile is unavailable.");
  }

  return prisma.workAssignment.findMany({
    where: {
      workerProfileId: profile.id,
      status: includeCompleted
        ? { in: [AssignmentStatus.ACTIVE, AssignmentStatus.COMPLETED] }
        : AssignmentStatus.ACTIVE,
    },
    orderBy: [{ scheduledStartAt: "asc" }, { assignedAt: "asc" }],
    include: {
      workOrder: {
        include: {
          repairType: { include: { category: true } },
          room: { include: { floor: { include: { dormitory: true } } } },
          publicArea: { include: { dormitory: true, floor: true } },
          repairPlan: true,
          partRequirements: { include: { part: true } },
        },
      },
    },
  });
}

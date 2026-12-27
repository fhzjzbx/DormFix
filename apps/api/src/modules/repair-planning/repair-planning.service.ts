import type { Prisma } from "../../generated/prisma/client";
import { HttpError } from "../../utils/http-error";

export interface RequestedPartRequirement {
  partId: string;
  quantityRequired: number;
  required: boolean;
  notes?: string;
}

export function roundUpToThirtyMinutes(minutes: number) {
  return Math.max(30, Math.ceil(minutes / 30) * 30);
}

export async function determinePartsReady(
  transaction: Prisma.TransactionClient,
  parts: Pick<RequestedPartRequirement, "partId" | "quantityRequired" | "required">[],
) {
  if (parts.length === 0) return true;

  for (const part of parts) {
    if (!part.required) continue;

    const stocks = await transaction.inventoryStock.findMany({
      where: { partId: part.partId },
      select: { quantityOnHand: true, quantityReserved: true },
    });

    const available = stocks.reduce(
      (sum, stock) => sum + Math.max(0, stock.quantityOnHand - stock.quantityReserved),
      0,
    );

    if (available < part.quantityRequired) return false;
  }

  return true;
}

async function determineSkillsReady(
  transaction: Prisma.TransactionClient,
  requiredSkillIds: string[],
) {
  if (requiredSkillIds.length === 0) return true;

  const eligibleWorkerCount = await transaction.maintenanceWorkerProfile.count({
    where: {
      active: true,
      AND: requiredSkillIds.map((skillId) => ({
        skills: {
          some: {
            skillId,
            certified: true,
          },
        },
      })),
    },
  });

  return eligibleWorkerCount > 0;
}

export async function prepareRepairPlan(
  transaction: Prisma.TransactionClient,
  params: {
    workOrderId: string;
    repairTypeId: string;
    plannedById: string;
    parts: RequestedPartRequirement[];
    notes?: string;
  },
) {
  const repairType = await transaction.repairType.findUnique({
    where: { id: params.repairTypeId },
    include: {
      timeProfile: true,
      requiredSkills: {
        include: { skill: true },
      },
    },
  });

  if (!repairType || !repairType.active) {
    throw new HttpError(404, "REPAIR_TYPE_NOT_FOUND", "The repair type is unavailable.");
  }

  const estimatedDurationMinutes =
    repairType.timeProfile?.currentEstimateMinutes ??
    repairType.timeProfile?.initialEstimateMinutes;

  if (!estimatedDurationMinutes) {
    throw new HttpError(
      409,
      "REPAIR_TIME_PROFILE_REQUIRED",
      "The repair type must have an initial RepairTimeProfile before planning.",
    );
  }

  const requestedPartIds = [...new Set(params.parts.map((part) => part.partId))];
  if (requestedPartIds.length > 0) {
    const existingParts = await transaction.part.findMany({
      where: { id: { in: requestedPartIds }, active: true },
      select: { id: true },
    });

    if (existingParts.length !== requestedPartIds.length) {
      throw new HttpError(
        400,
        "PART_NOT_FOUND",
        "One or more requested repair parts are unavailable.",
      );
    }
  }

  const requiredSkills = repairType.requiredSkills.filter((entry) => entry.required);
  const requiredSkillIds = requiredSkills.map((entry) => entry.skillId);

  const [partsReady, skillsReady] = await Promise.all([
    determinePartsReady(transaction, params.parts),
    determineSkillsReady(transaction, requiredSkillIds),
  ]);

  if (repairType.requiredSkills.length > 0) {
    await transaction.workOrderSkillRequirement.createMany({
      data: repairType.requiredSkills.map((entry) => ({
        workOrderId: params.workOrderId,
        skillId: entry.skillId,
        required: entry.required,
        weight: entry.weight,
      })),
      skipDuplicates: true,
    });
  }

  if (params.parts.length > 0) {
    await transaction.workOrderPartRequirement.createMany({
      data: params.parts.map((part) => ({
        workOrderId: params.workOrderId,
        partId: part.partId,
        quantityRequired: part.quantityRequired,
        required: part.required,
        notes: part.notes,
      })),
      skipDuplicates: true,
    });
  }

  const plan = await transaction.repairPlan.create({
    data: {
      workOrderId: params.workOrderId,
      plannedById: params.plannedById,
      partsReady,
      skillsReady,
      notes: params.notes,
    },
  });

  return {
    plan,
    estimatedDurationMinutes,
    scheduledDurationMinutes: roundUpToThirtyMinutes(estimatedDurationMinutes),
    partsReady,
    skillsReady,
    requiredSkills: repairType.requiredSkills.map((entry) => ({
      skillId: entry.skillId,
      code: entry.skill.code,
      name: entry.skill.name,
      required: entry.required,
      weight: entry.weight,
    })),
  };
}

import { WorkOrderStatus, UserRole } from "../../generated/prisma/client";
import { prisma } from "../../config/database";
import type { RequestActor } from "../../types/auth";

export async function replaceWorkOrderParts(
  actor: RequestActor,
  workOrderId: string,
  parts: RequestedPartRequirement[],
) {
  if (actor.role !== UserRole.HOUSING_ADMIN && actor.role !== UserRole.SYSTEM_ADMIN)
    throw new HttpError(
      403,
      "ROLE_FORBIDDEN",
      "Only administrators can edit repair material requirements.",
    );
  const duplicateIds = new Set(parts.map((part) => part.partId));
  if (duplicateIds.size !== parts.length)
    throw new HttpError(
      400,
      "DUPLICATE_PART",
      "Each part may appear only once in the repair plan.",
    );
  for (const part of parts)
    if (!Number.isInteger(part.quantityRequired) || part.quantityRequired <= 0)
      throw new HttpError(
        400,
        "INVALID_PART_QUANTITY",
        "Part quantities must be positive integers.",
      );

  const existing = await prisma.workOrder.findUnique({
    where: { id: workOrderId },
    include: { repairPlan: true, assignments: true, partReservations: true },
  });
  if (!existing) throw new HttpError(404, "WORK_ORDER_NOT_FOUND", "The WorkOrder does not exist.");
  if (
    existing.status !== WorkOrderStatus.CREATED ||
    existing.assignments.length > 0 ||
    existing.partReservations.length > 0
  )
    throw new HttpError(
      409,
      "REPAIR_PLAN_LOCKED",
      "Material requirements can only be changed before dispatch and reservation.",
    );

  const ids = [...duplicateIds];
  if (ids.length) {
    const valid = await prisma.part.count({ where: { id: { in: ids }, active: true } });
    if (valid !== ids.length)
      throw new HttpError(400, "PART_NOT_FOUND", "One or more selected parts are unavailable.");
  }

  return prisma.$transaction(async (tx) => {
    const claim = await tx.workOrder.updateMany({
      where: {
        id: workOrderId,
        version: existing.version,
        status: "CREATED",
        assignments: { none: {} },
      },
      data: { version: { increment: 1 } },
    });
    if (!claim.count) throw new HttpError(409, "ORDER_CHANGED", "工单已变化，无法覆盖配件计划。");
    await tx.workOrderPartRequirement.deleteMany({ where: { workOrderId } });
    if (parts.length)
      await tx.workOrderPartRequirement.createMany({
        data: parts.map((part) => ({
          workOrderId,
          partId: part.partId,
          quantityRequired: part.quantityRequired,
          required: part.required,
          notes: part.notes,
        })),
      });
    const partsReady = await determinePartsReady(tx, parts);
    await tx.repairPlan.update({ where: { workOrderId }, data: { partsReady } });
    const auditParts: Prisma.InputJsonArray = parts.map((part) => ({
      partId: part.partId,
      quantityRequired: part.quantityRequired,
      required: part.required,
      notes: part.notes ?? null,
    }));

    await tx.auditEvent.create({
      data: {
        actorId: actor.id,
        action: "REPAIR_PART_REQUIREMENTS_UPDATED",
        entityType: "WorkOrder",
        entityId: workOrderId,
        metadata: {
          partsReady,
          parts: auditParts,
        },
      },
    });
    return {
      partsReady,
      requirements: await tx.workOrderPartRequirement.findMany({
        where: { workOrderId },
        include: { part: true },
        orderBy: { id: "asc" },
      }),
    };
  });
}

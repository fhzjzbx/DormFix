import {
  AssignmentStatus,
  NotificationType,
  UserRole,
  WorkOrderStatus,
} from "../../generated/prisma/client";
import { prisma } from "../../config/database";
import type { RequestActor } from "../../types/auth";
import type { OperationalScanInput } from "./operations.schema";

export type OperationalIssueType =
  | "OVERDUE_TARGET"
  | "SCHEDULE_AFTER_TARGET"
  | "MISSED_SCHEDULE"
  | "WAITING_FOR_PARTS_LONG"
  | "VERIFICATION_BACKLOG";

export interface OperationalIssue {
  key: string;
  type: OperationalIssueType;
  severity: "MEDIUM" | "HIGH" | "CRITICAL";
  workOrderId: string;
  workOrderNo: string;
  title: string;
  message: string;
  route: string;
  detectedAt: Date;
  targetCompletionAt: Date | null;
  scheduledStartAt: Date | null;
  scheduledEndAt: Date | null;
  assignedWorkerIds: string[];
}

function addMinutes(value: Date, minutes: number) {
  return new Date(value.getTime() + minutes * 60_000);
}

function issueKey(type: OperationalIssueType, workOrderId: string, fingerprint: string) {
  return `${type}:${workOrderId}:${fingerprint}`;
}

function iso(value: Date | null | undefined) {
  return value?.toISOString() ?? "none";
}

async function loadOpenWorkOrders() {
  return prisma.workOrder.findMany({
    where: {
      status: {
        notIn: [WorkOrderStatus.CLOSED, WorkOrderStatus.CANCELLED],
      },
    },
    include: {
      repairPlan: true,
      assignments: {
        where: { status: AssignmentStatus.ACTIVE },
        include: {
          workerProfile: {
            include: {
              user: { select: { id: true, displayName: true, email: true } },
            },
          },
        },
      },
    },
    orderBy: [{ priority: "desc" }, { createdAt: "asc" }],
  });
}

export async function collectOperationalIssues(input: OperationalScanInput) {
  const workOrders = await loadOpenWorkOrders();
  const issues: OperationalIssue[] = [];

  for (const workOrder of workOrders) {
    const scheduledStartAt = workOrder.repairPlan?.scheduledStartAt ?? null;
    const scheduledEndAt = workOrder.repairPlan?.scheduledEndAt ?? null;
    const workerIds = workOrder.assignments.map((assignment) => assignment.workerProfile.user.id);
    const base = {
      workOrderId: workOrder.id,
      workOrderNo: workOrder.workOrderNo,
      route: `/admin/work-orders/${workOrder.id}`,
      detectedAt: input.asOf,
      targetCompletionAt: workOrder.targetCompletionAt,
      scheduledStartAt,
      scheduledEndAt,
      assignedWorkerIds: workerIds,
    };

    if (workOrder.targetCompletionAt && workOrder.targetCompletionAt < input.asOf) {
      issues.push({
        ...base,
        key: issueKey("OVERDUE_TARGET", workOrder.id, iso(workOrder.targetCompletionAt)),
        type: "OVERDUE_TARGET",
        severity: workOrder.priority === "EMERGENCY" ? "CRITICAL" : "HIGH",
        title: "工单已超过目标完成时间",
        message: `${workOrder.workOrderNo} 已超过目标完成时间 ${workOrder.targetCompletionAt.toISOString()}。`,
      });
    }

    if (
      workOrder.targetCompletionAt &&
      scheduledEndAt &&
      scheduledEndAt > workOrder.targetCompletionAt
    ) {
      issues.push({
        ...base,
        key: issueKey(
          "SCHEDULE_AFTER_TARGET",
          workOrder.id,
          `${iso(workOrder.targetCompletionAt)}:${iso(scheduledEndAt)}`,
        ),
        type: "SCHEDULE_AFTER_TARGET",
        severity: "HIGH",
        title: "维修排期晚于目标完成时间",
        message: `${workOrder.workOrderNo} 当前排期结束时间晚于目标完成时间，需要重新评估排期或优先级。`,
      });
    }

    if (
      workOrder.status === WorkOrderStatus.SCHEDULED &&
      scheduledStartAt &&
      addMinutes(scheduledStartAt, input.missedScheduleGraceMinutes) < input.asOf
    ) {
      issues.push({
        ...base,
        key: issueKey("MISSED_SCHEDULE", workOrder.id, iso(scheduledStartAt)),
        type: "MISSED_SCHEDULE",
        severity: "HIGH",
        title: "维修任务可能错过预约时间",
        message: `${workOrder.workOrderNo} 已超过计划开始时间，仍未进入维修中状态。`,
      });
    }

    if (
      workOrder.status === WorkOrderStatus.WAITING_FOR_PARTS &&
      addMinutes(workOrder.updatedAt, input.waitingPartsMinutes) < input.asOf
    ) {
      issues.push({
        ...base,
        key: issueKey("WAITING_FOR_PARTS_LONG", workOrder.id, iso(workOrder.updatedAt)),
        type: "WAITING_FOR_PARTS_LONG",
        severity: "MEDIUM",
        title: "维修任务长时间等待配件",
        message: `${workOrder.workOrderNo} 已持续等待配件超过 ${input.waitingPartsMinutes} 分钟。`,
      });
    }

    if (
      (workOrder.status === WorkOrderStatus.COMPLETED ||
        workOrder.status === WorkOrderStatus.PENDING_VERIFICATION) &&
      addMinutes(workOrder.updatedAt, input.pendingVerificationMinutes) < input.asOf
    ) {
      issues.push({
        ...base,
        key: issueKey("VERIFICATION_BACKLOG", workOrder.id, iso(workOrder.updatedAt)),
        type: "VERIFICATION_BACKLOG",
        severity: "MEDIUM",
        title: "维修完成后等待验收时间过长",
        message: `${workOrder.workOrderNo} 已完成维修但尚未通过管理员验收。`,
      });
    }
  }

  return issues.sort((left, right) => {
    const severityRank = { CRITICAL: 3, HIGH: 2, MEDIUM: 1 } as const;
    return severityRank[right.severity] - severityRank[left.severity];
  });
}

function metadataAlertKey(metadata: unknown): string | undefined {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return undefined;
  const value = (metadata as Record<string, unknown>).alertKey;
  return typeof value === "string" ? value : undefined;
}

async function existingAlertKeys(issues: OperationalIssue[]) {
  const workOrderIds = [...new Set(issues.map((issue) => issue.workOrderId))];
  if (workOrderIds.length === 0) return new Set<string>();

  const events = await prisma.auditEvent.findMany({
    where: {
      action: "OPERATIONAL_ALERT_GENERATED",
      entityType: "WorkOrder",
      entityId: { in: workOrderIds },
    },
    select: { metadata: true },
  });

  return new Set(
    events
      .map((event) => metadataAlertKey(event.metadata))
      .filter((value): value is string => Boolean(value)),
  );
}

async function adminRecipientIds() {
  const admins = await prisma.user.findMany({
    where: {
      role: { in: [UserRole.HOUSING_ADMIN, UserRole.SYSTEM_ADMIN] },
      status: "ACTIVE",
    },
    select: { id: true, role: true },
  });
  return admins;
}

export async function scanOperationalExceptions(
  actor: RequestActor | null,
  input: OperationalScanInput,
) {
  const issues = await collectOperationalIssues(input);
  const existing = await existingAlertKeys(issues);
  const admins = await adminRecipientIds();

  let createdAlerts = 0;
  let skippedExistingAlerts = 0;

  for (const issue of issues) {
    if (existing.has(issue.key)) {
      skippedExistingAlerts += 1;
      continue;
    }

    const recipients = new Set(admins.map((a) => a.id));
    if (issue.type === "MISSED_SCHEDULE" || issue.type === "WAITING_FOR_PARTS_LONG") {
      for (const workerId of issue.assignedWorkerIds) recipients.add(workerId);
    }

    await prisma.$transaction(async (transaction) => {
      for (const recipientId of recipients) {
        await transaction.notification.create({
          data: {
            recipientId,
            type: NotificationType.SYSTEM,
            title: issue.title,
            body: issue.message,
            route: issue.assignedWorkerIds.includes(recipientId)
              ? "/worker/tasks/" + issue.workOrderId
              : admins.find((a) => a.id === recipientId)?.role === "SYSTEM_ADMIN"
                ? "/system/operations"
                : issue.route,
          },
        });
      }

      await transaction.auditEvent.create({
        data: {
          actorId: actor?.id ?? null,
          action: "OPERATIONAL_ALERT_GENERATED",
          entityType: "WorkOrder",
          entityId: issue.workOrderId,
          metadata: {
            alertKey: issue.key,
            issueType: issue.type,
            severity: issue.severity,
            detectedAt: issue.detectedAt.toISOString(),
            targetCompletionAt: issue.targetCompletionAt?.toISOString() ?? null,
            scheduledStartAt: issue.scheduledStartAt?.toISOString() ?? null,
            scheduledEndAt: issue.scheduledEndAt?.toISOString() ?? null,
            recipientCount: recipients.size,
          },
        },
      });
    });

    createdAlerts += 1;
    existing.add(issue.key);
  }

  return {
    asOf: input.asOf,
    issueCount: issues.length,
    createdAlerts,
    skippedExistingAlerts,
    issues,
  };
}

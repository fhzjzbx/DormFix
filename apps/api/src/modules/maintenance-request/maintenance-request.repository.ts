import type { MaintenanceRequestStatus } from "../../generated/prisma/client";
import { prisma } from "../../config/database";

export function findActiveOccupancy(studentId: string) {
  return prisma.occupancy.findFirst({
    where: {
      studentId,
      active: true,
      OR: [{ endDate: null }, { endDate: { gte: new Date() } }],
    },
    include: {
      room: {
        include: {
          floor: { include: { dormitory: true } },
        },
      },
    },
    orderBy: { startDate: "desc" },
  });
}

export function findRequestById(requestId: string) {
  return prisma.maintenanceRequest.findUnique({
    where: { id: requestId },
    include: {
      requester: { select: { id: true, email: true, displayName: true, studentNumber: true } },
      room: {
        include: {
          floor: { include: { dormitory: true } },
        },
      },
      publicArea: { include: { dormitory: true, floor: true } },
      category: true,
      repairType: { include: { timeProfile: true } },
      attachments: {
        select: {
          id: true,
          originalName: true,
          mimeType: true,
          sizeBytes: true,
          kind: true,
          createdAt: true,
        },
        orderBy: { createdAt: "asc" },
      },
      statusHistory: { orderBy: { createdAt: "asc" } },
      workOrderLinks: {
        where: { active: true },
        include: {
          workOrder: {
            select: {
              id: true,
              workOrderNo: true,
              status: true,
              estimatedDurationMinutes: true,
              actualRepairDurationMinutes: true,
              repairPlan: { select: { scheduledStartAt: true, scheduledEndAt: true } },
              statusHistory: {
                select: { id: true, toStatus: true, createdAt: true },
                orderBy: { createdAt: "asc" },
              },
            },
          },
        },
      },
    },
  });
}

export function listStudentRequests(studentId: string, roomId: string, dormitoryId: string) {
  return prisma.maintenanceRequest.findMany({
    where: {
      requesterId: studentId,
      OR: [{ roomId }, { publicArea: { dormitoryId } }],
    },
    include: {
      room: { include: { floor: { include: { dormitory: true } } } },
      publicArea: { include: { dormitory: true, floor: true } },
      category: true,
      repairType: true,
      attachments: {
        select: {
          id: true,
          originalName: true,
          mimeType: true,
          sizeBytes: true,
          kind: true,
          createdAt: true,
        },
        orderBy: { createdAt: "asc" },
      },
      workOrderLinks: {
        where: { active: true },
        include: { workOrder: { select: { id: true, workOrderNo: true, status: true } } },
      },
    },
    orderBy: { createdAt: "desc" },
  });
}

export function listAdminRequests(status?: MaintenanceRequestStatus) {
  return prisma.maintenanceRequest.findMany({
    where: status ? { status } : undefined,
    include: {
      requester: { select: { id: true, displayName: true, studentNumber: true } },
      room: { include: { floor: { include: { dormitory: true } } } },
      publicArea: { include: { dormitory: true, floor: true } },
      category: true,
      repairType: { include: { timeProfile: true } },
      attachments: {
        select: {
          id: true,
          originalName: true,
          mimeType: true,
          sizeBytes: true,
          kind: true,
          createdAt: true,
        },
        orderBy: { createdAt: "asc" },
      },
      workOrderLinks: {
        where: { active: true },
        include: { workOrder: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });
}

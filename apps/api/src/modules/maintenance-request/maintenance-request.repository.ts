import type { MaintenanceRequestStatus } from "../../generated/prisma/client";
import { prisma } from "../../config/database";

const requesterFields = { id: true, email: true, displayName: true, studentNumber: true } as const;
const roomDetails = { include: { floor: { include: { dormitory: true } } } } as const;

function activeOccupancy(studentId: string) {
  return {
    where: {
      studentId,
      active: true,
      OR: [{ endDate: null }, { endDate: { gte: new Date() } }],
    },
    orderBy: { startDate: "desc" as const },
  };
}

export function findActiveOccupancy(studentId: string) {
  return prisma.occupancy.findFirst({
    ...activeOccupancy(studentId),
    include: { room: roomDetails },
  });
}

export function findSubmissionOccupancy(studentId: string, privateRoom: boolean) {
  const base = activeOccupancy(studentId);
  const student = { select: requesterFields };
  if (privateRoom) {
    return prisma.occupancy.findFirst({
      ...base,
      select: { student, roomId: true, room: roomDetails },
    });
  }
  return prisma.occupancy.findFirst({
    ...base,
    select: {
      student,
      roomId: true,
      room: { select: { floor: { select: { dormitoryId: true } } } },
    },
  });
}

export function findRequestById(requestId: string) {
  return prisma.maintenanceRequest.findUnique({
    where: { id: requestId },
    include: {
      requester: { select: requesterFields },
      room: roomDetails,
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

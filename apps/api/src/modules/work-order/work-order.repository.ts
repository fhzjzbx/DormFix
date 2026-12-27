import { AssignmentStatus } from "../../generated/prisma/client";
import { prisma } from "../../config/database";

export function findWorkOrderDetail(workOrderId: string) {
  return prisma.workOrder.findUnique({
    where: { id: workOrderId },
    include: {
      repairType: {
        include: {
          category: true,
          timeProfile: true,
        },
      },
      room: { include: { floor: { include: { dormitory: true } } } },
      publicArea: { include: { floor: true, dormitory: true } },
      requestLinks: {
        where: { active: true },
        include: {
          request: {
            include: {
              attachments: {
                select: {
                  id: true,
                  originalName: true,
                  mimeType: true,
                  sizeBytes: true,
                  createdAt: true,
                  kind: true,
                },
              },
              requester: { select: { id: true, displayName: true, studentNumber: true } },
            },
          },
        },
      },
      repairPlan: true,
      skillRequirements: { include: { skill: true } },
      partRequirements: { include: { part: true } },
      assignments: {
        orderBy: { assignedAt: "desc" },
        include: {
          workerProfile: {
            include: {
              user: { select: { id: true, email: true, displayName: true } },
            },
          },
        },
      },
      repairRecords: {
        orderBy: { startedAt: "asc" },
        include: {
          workerProfile: {
            include: {
              user: { select: { id: true, email: true, displayName: true } },
            },
          },
          partConsumptions: {
            include: { part: true, stock: true },
          },
        },
      },
      partReservations: {
        orderBy: { reservedAt: "asc" },
        include: {
          stock: {
            include: { part: true, inventoryLocation: true },
          },
        },
      },
      dispatchRuns: {
        orderBy: { generatedAt: "desc" },
        take: 1,
        include: {
          candidates: { orderBy: { rank: "asc" } },
        },
      },
      verifications: {
        orderBy: { verifiedAt: "asc" },
        include: {
          verifier: { select: { id: true, email: true, displayName: true } },
        },
      },
      repairTimeProfileUpdates: {
        orderBy: { createdAt: "asc" },
      },
      statusHistory: { orderBy: { createdAt: "asc" } },
    },
  });
}

export function listWorkOrders() {
  return prisma.workOrder.findMany({
    include: {
      repairType: { include: { category: true, timeProfile: true } },
      room: { include: { floor: { include: { dormitory: true } } } },
      publicArea: { include: { dormitory: true, floor: true } },
      requestLinks: {
        where: { active: true },
        include: {
          request: { select: { id: true, requestNo: true, title: true, requesterId: true } },
        },
      },
      repairPlan: true,
      assignments: {
        where: { status: AssignmentStatus.ACTIVE },
        include: {
          workerProfile: {
            include: { user: { select: { id: true, displayName: true, email: true } } },
          },
        },
      },
      verifications: { orderBy: { verifiedAt: "desc" }, take: 1 },
    },
    orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }],
  });
}

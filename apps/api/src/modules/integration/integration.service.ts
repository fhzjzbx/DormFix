import {
  AccountStatus,
  ExternalEntityType,
  ExternalSystem,
  SyncAction,
  SyncStatus,
  SyncType,
  UserRole,
} from "../../generated/prisma/client";
import { prisma } from "../../config/database";
import { MockCalendarAdapter } from "../../integrations/calendar/mock-calendar.adapter";
import { MockHousingAdapter } from "../../integrations/housing/mock-housing.adapter";
import { MockInventoryAdapter } from "../../integrations/inventory/mock-inventory.adapter";
import { MockStaffAdapter } from "../../integrations/staff/mock-staff.adapter";
import type { RequestActor } from "../../types/auth";
import { HttpError } from "../../utils/http-error";

const DEV_PASSWORD_PLACEHOLDER = "DEV_ONLY_REPLACE_WHEN_AUTH_IS_IMPLEMENTED";

interface SyncCounters {
  processed: number;
  succeeded: number;
  failed: number;
}

async function logSync(
  jobId: string,
  entityType: ExternalEntityType,
  action: SyncAction,
  externalKey: string | null,
  message: string,
  payload?: object,
) {
  await prisma.syncLog.create({
    data: {
      syncJobId: jobId,
      entityType,
      externalKey,
      action,
      message,
      payload,
    },
  });
}

async function upsertMapping(input: {
  externalSystem: ExternalSystem;
  entityType: ExternalEntityType;
  externalKey: string;
  internalId: string;
  userId?: string | null;
  metadata?: object;
}) {
  await prisma.externalEntityMapping.upsert({
    where: {
      externalSystem_entityType_externalKey: {
        externalSystem: input.externalSystem,
        entityType: input.entityType,
        externalKey: input.externalKey,
      },
    },
    update: {
      internalId: input.internalId,
      userId: input.userId ?? null,
      metadata: input.metadata,
      syncedAt: new Date(),
    },
    create: {
      externalSystem: input.externalSystem,
      entityType: input.entityType,
      externalKey: input.externalKey,
      internalId: input.internalId,
      userId: input.userId ?? null,
      metadata: input.metadata,
    },
  });
}

async function syncHousing(jobId: string, counters: SyncCounters) {
  const snapshot = await new MockHousingAdapter().fetchSnapshot();
  const roomsByNaturalKey = new Map<string, string>();

  for (const sourceDormitory of snapshot.dormitories) {
    counters.processed += 1;
    try {
      const dormitory = await prisma.dormitory.upsert({
        where: { code: sourceDormitory.code },
        update: {
          name: sourceDormitory.name,
          address: sourceDormitory.address,
          active: true,
        },
        create: {
          code: sourceDormitory.code,
          name: sourceDormitory.name,
          address: sourceDormitory.address,
          active: true,
        },
      });
      await upsertMapping({
        externalSystem: ExternalSystem.HOUSING,
        entityType: ExternalEntityType.DORMITORY,
        externalKey: sourceDormitory.externalKey,
        internalId: dormitory.id,
        metadata: { code: sourceDormitory.code },
      });
      await logSync(
        jobId,
        ExternalEntityType.DORMITORY,
        SyncAction.UPDATED,
        sourceDormitory.externalKey,
        `Dormitory ${sourceDormitory.code} synchronized.`,
      );
      counters.succeeded += 1;

      for (const sourceFloor of sourceDormitory.floors) {
        counters.processed += 1;
        const floor = await prisma.floor.upsert({
          where: {
            dormitoryId_floorNumber: {
              dormitoryId: dormitory.id,
              floorNumber: sourceFloor.floorNumber,
            },
          },
          update: { label: sourceFloor.label },
          create: {
            dormitoryId: dormitory.id,
            floorNumber: sourceFloor.floorNumber,
            label: sourceFloor.label,
          },
        });
        await upsertMapping({
          externalSystem: ExternalSystem.HOUSING,
          entityType: ExternalEntityType.FLOOR,
          externalKey: sourceFloor.externalKey,
          internalId: floor.id,
          metadata: { dormitoryCode: sourceDormitory.code, floorNumber: sourceFloor.floorNumber },
        });
        await logSync(
          jobId,
          ExternalEntityType.FLOOR,
          SyncAction.UPDATED,
          sourceFloor.externalKey,
          `Floor ${sourceDormitory.code}/${sourceFloor.floorNumber} synchronized.`,
        );
        counters.succeeded += 1;

        for (const sourceRoom of sourceFloor.rooms) {
          counters.processed += 1;
          const room = await prisma.room.upsert({
            where: {
              floorId_roomNumber: {
                floorId: floor.id,
                roomNumber: sourceRoom.roomNumber,
              },
            },
            update: {
              capacity: sourceRoom.capacity,
              active: sourceRoom.active,
            },
            create: {
              floorId: floor.id,
              roomNumber: sourceRoom.roomNumber,
              capacity: sourceRoom.capacity,
              active: sourceRoom.active,
            },
          });
          const naturalKey = `${sourceDormitory.code}|${sourceFloor.floorNumber}|${sourceRoom.roomNumber}`;
          roomsByNaturalKey.set(naturalKey, room.id);
          await upsertMapping({
            externalSystem: ExternalSystem.HOUSING,
            entityType: ExternalEntityType.ROOM,
            externalKey: sourceRoom.externalKey,
            internalId: room.id,
            metadata: {
              dormitoryCode: sourceDormitory.code,
              floorNumber: sourceFloor.floorNumber,
              roomNumber: sourceRoom.roomNumber,
            },
          });
          await logSync(
            jobId,
            ExternalEntityType.ROOM,
            SyncAction.UPDATED,
            sourceRoom.externalKey,
            `Room ${naturalKey} synchronized.`,
          );
          counters.succeeded += 1;
        }
      }
    } catch (error) {
      counters.failed += 1;
      await logSync(
        jobId,
        ExternalEntityType.DORMITORY,
        SyncAction.FAILED,
        sourceDormitory.externalKey,
        error instanceof Error ? error.message : "Unknown housing synchronization error.",
      );
    }
  }

  for (const sourceOccupancy of snapshot.occupancies) {
    counters.processed += 1;
    try {
      const student = await prisma.user.upsert({
        where: { email: sourceOccupancy.email },
        update: {
          displayName: sourceOccupancy.displayName,
          studentNumber: sourceOccupancy.studentNumber,
          role: UserRole.STUDENT,
          status: AccountStatus.ACTIVE,
        },
        create: {
          email: sourceOccupancy.email,
          passwordHash: DEV_PASSWORD_PLACEHOLDER,
          displayName: sourceOccupancy.displayName,
          studentNumber: sourceOccupancy.studentNumber,
          role: UserRole.STUDENT,
          status: AccountStatus.ACTIVE,
        },
      });

      await upsertMapping({
        externalSystem: ExternalSystem.HOUSING,
        entityType: ExternalEntityType.USER,
        externalKey: sourceOccupancy.studentExternalKey,
        internalId: student.id,
        userId: student.id,
        metadata: { studentNumber: sourceOccupancy.studentNumber },
      });

      const naturalKey = `${sourceOccupancy.dormitoryCode}|${sourceOccupancy.floorNumber}|${sourceOccupancy.roomNumber}`;
      let roomId = roomsByNaturalKey.get(naturalKey);
      if (!roomId) {
        const room = await prisma.room.findFirst({
          where: {
            roomNumber: sourceOccupancy.roomNumber,
            floor: {
              floorNumber: sourceOccupancy.floorNumber,
              dormitory: { code: sourceOccupancy.dormitoryCode },
            },
          },
          select: { id: true },
        });
        roomId = room?.id;
      }
      if (!roomId) {
        throw new Error(`Housing source references unknown room ${naturalKey}.`);
      }

      const startDate = new Date(`${sourceOccupancy.startDate}T00:00:00.000Z`);
      const endDate = sourceOccupancy.endDate
        ? new Date(`${sourceOccupancy.endDate}T00:00:00.000Z`)
        : null;

      if (sourceOccupancy.active) {
        await prisma.occupancy.updateMany({
          where: {
            studentId: student.id,
            active: true,
            NOT: { roomId },
          },
          data: {
            active: false,
            endDate: startDate,
          },
        });
      }

      const occupancy = await prisma.occupancy.upsert({
        where: {
          student_room_start: {
            studentId: student.id,
            roomId,
            startDate,
          },
        },
        update: {
          active: sourceOccupancy.active,
          endDate,
        },
        create: {
          studentId: student.id,
          roomId,
          startDate,
          endDate,
          active: sourceOccupancy.active,
        },
      });

      await upsertMapping({
        externalSystem: ExternalSystem.HOUSING,
        entityType: ExternalEntityType.OCCUPANCY,
        externalKey: sourceOccupancy.externalKey,
        internalId: occupancy.id,
        userId: student.id,
        metadata: { naturalKey, active: sourceOccupancy.active },
      });
      await logSync(
        jobId,
        ExternalEntityType.OCCUPANCY,
        SyncAction.UPDATED,
        sourceOccupancy.externalKey,
        `Occupancy for ${sourceOccupancy.studentNumber} synchronized.`,
        { naturalKey, active: sourceOccupancy.active },
      );
      counters.succeeded += 1;
    } catch (error) {
      counters.failed += 1;
      await logSync(
        jobId,
        ExternalEntityType.OCCUPANCY,
        SyncAction.FAILED,
        sourceOccupancy.externalKey,
        error instanceof Error ? error.message : "Unknown occupancy synchronization error.",
      );
    }
  }
}

async function syncStaff(jobId: string, counters: SyncCounters) {
  const snapshot = await new MockStaffAdapter().fetchSnapshot();

  for (const sourceWorker of snapshot.workers) {
    counters.processed += 1;
    try {
      const user = await prisma.user.upsert({
        where: { email: sourceWorker.email },
        update: {
          displayName: sourceWorker.displayName,
          role: UserRole.MAINTENANCE_WORKER,
          status: sourceWorker.active ? AccountStatus.ACTIVE : AccountStatus.INACTIVE,
        },
        create: {
          email: sourceWorker.email,
          passwordHash: DEV_PASSWORD_PLACEHOLDER,
          displayName: sourceWorker.displayName,
          role: UserRole.MAINTENANCE_WORKER,
          status: sourceWorker.active ? AccountStatus.ACTIVE : AccountStatus.INACTIVE,
        },
      });

      const homeDormitory = sourceWorker.homeDormitoryCode
        ? await prisma.dormitory.findUnique({
            where: { code: sourceWorker.homeDormitoryCode },
            select: { id: true },
          })
        : null;

      const profile = await prisma.maintenanceWorkerProfile.upsert({
        where: { userId: user.id },
        update: {
          externalStaffId: sourceWorker.externalStaffId,
          homeDormitoryId: homeDormitory?.id ?? null,
          active: sourceWorker.active,
          maxDailyMinutes: sourceWorker.maxDailyMinutes,
        },
        create: {
          userId: user.id,
          externalStaffId: sourceWorker.externalStaffId,
          homeDormitoryId: homeDormitory?.id ?? null,
          active: sourceWorker.active,
          maxDailyMinutes: sourceWorker.maxDailyMinutes,
        },
      });

      for (const sourceSkill of sourceWorker.skills) {
        const skill = await prisma.skill.upsert({
          where: { code: sourceSkill.code },
          update: { name: sourceSkill.name, active: true },
          create: { code: sourceSkill.code, name: sourceSkill.name, active: true },
        });
        await prisma.workerSkill.upsert({
          where: {
            workerProfileId_skillId: {
              workerProfileId: profile.id,
              skillId: skill.id,
            },
          },
          update: {
            proficiency: sourceSkill.proficiency,
            certified: sourceSkill.certified,
          },
          create: {
            workerProfileId: profile.id,
            skillId: skill.id,
            proficiency: sourceSkill.proficiency,
            certified: sourceSkill.certified,
          },
        });
      }

      await upsertMapping({
        externalSystem: ExternalSystem.STAFF,
        entityType: ExternalEntityType.WORKER,
        externalKey: sourceWorker.externalKey,
        internalId: profile.id,
        userId: user.id,
        metadata: {
          externalStaffId: sourceWorker.externalStaffId,
          skillCodes: sourceWorker.skills.map((item) => item.code),
        },
      });
      await logSync(
        jobId,
        ExternalEntityType.WORKER,
        SyncAction.UPDATED,
        sourceWorker.externalKey,
        `Worker ${sourceWorker.displayName} synchronized.`,
        { externalStaffId: sourceWorker.externalStaffId },
      );
      counters.succeeded += 1;
    } catch (error) {
      counters.failed += 1;
      await logSync(
        jobId,
        ExternalEntityType.WORKER,
        SyncAction.FAILED,
        sourceWorker.externalKey,
        error instanceof Error ? error.message : "Unknown staff synchronization error.",
      );
    }
  }
}

async function syncCalendar(jobId: string, counters: SyncCounters) {
  const snapshot = await new MockCalendarAdapter().fetchSnapshot();

  for (const source of snapshot.availability) {
    counters.processed += 1;
    try {
      const worker = await prisma.maintenanceWorkerProfile.findUnique({
        where: { externalStaffId: source.externalStaffId },
        select: { id: true },
      });
      if (!worker) {
        throw new Error(
          `Calendar source references unknown worker ${source.externalStaffId}. Run STAFF sync first.`,
        );
      }
      const startAt = new Date(source.startAt);
      const endAt = new Date(source.endAt);
      await prisma.workerAvailability.upsert({
        where: {
          worker_availability_slot: {
            workerProfileId: worker.id,
            startAt,
            endAt,
          },
        },
        update: {
          status: source.status,
          source: "SYNC:CALENDAR",
          notes: source.notes,
        },
        create: {
          workerProfileId: worker.id,
          startAt,
          endAt,
          status: source.status,
          source: "SYNC:CALENDAR",
          notes: source.notes,
        },
      });
      await logSync(
        jobId,
        ExternalEntityType.WORKER,
        SyncAction.UPDATED,
        source.externalStaffId,
        `Calendar slot ${source.startAt} - ${source.endAt} synchronized.`,
        { status: source.status },
      );
      counters.succeeded += 1;
    } catch (error) {
      counters.failed += 1;
      await logSync(
        jobId,
        ExternalEntityType.WORKER,
        SyncAction.FAILED,
        source.externalStaffId,
        error instanceof Error ? error.message : "Unknown calendar synchronization error.",
        { startAt: source.startAt, endAt: source.endAt },
      );
    }
  }
}

async function syncInventory(jobId: string, counters: SyncCounters) {
  const snapshot = await new MockInventoryAdapter().fetchSnapshot();

  for (const sourcePart of snapshot.parts) {
    counters.processed += 1;
    try {
      const part = await prisma.part.upsert({
        where: { code: sourcePart.code },
        update: {
          name: sourcePart.name,
          unit: sourcePart.unit,
          category: sourcePart.category,
          active: true,
        },
        create: {
          code: sourcePart.code,
          name: sourcePart.name,
          unit: sourcePart.unit,
          category: sourcePart.category,
          active: true,
        },
      });

      for (const sourceStock of sourcePart.stocks) {
        const dormitory = sourceStock.dormitoryCode
          ? await prisma.dormitory.findUnique({
              where: { code: sourceStock.dormitoryCode },
              select: { id: true },
            })
          : null;
        const location = await prisma.inventoryLocation.upsert({
          where: { code: sourceStock.locationCode },
          update: {
            name: sourceStock.locationName,
            dormitoryId: dormitory?.id ?? null,
            active: true,
          },
          create: {
            code: sourceStock.locationCode,
            name: sourceStock.locationName,
            dormitoryId: dormitory?.id ?? null,
            active: true,
          },
        });
        const existingStock = await prisma.inventoryStock.findUnique({
          where: {
            stock_part_location: {
              inventoryLocationId: location.id,
              partId: part.id,
            },
          },
          select: { quantityReserved: true },
        });
        await prisma.inventoryStock.upsert({
          where: {
            stock_part_location: {
              inventoryLocationId: location.id,
              partId: part.id,
            },
          },
          update: {
            quantityOnHand: sourceStock.quantityOnHand,
            reorderLevel: sourceStock.reorderLevel,
          },
          create: {
            inventoryLocationId: location.id,
            partId: part.id,
            quantityOnHand: sourceStock.quantityOnHand,
            quantityReserved: existingStock?.quantityReserved ?? 0,
            reorderLevel: sourceStock.reorderLevel,
          },
        });
      }

      await upsertMapping({
        externalSystem: ExternalSystem.INVENTORY,
        entityType: ExternalEntityType.PART,
        externalKey: sourcePart.externalKey,
        internalId: part.id,
        metadata: {
          code: sourcePart.code,
          stockLocations: sourcePart.stocks.map((item) => item.locationCode),
        },
      });
      await logSync(
        jobId,
        ExternalEntityType.PART,
        SyncAction.UPDATED,
        sourcePart.externalKey,
        `Part ${sourcePart.code} and stock synchronized.`,
      );
      counters.succeeded += 1;
    } catch (error) {
      counters.failed += 1;
      await logSync(
        jobId,
        ExternalEntityType.PART,
        SyncAction.FAILED,
        sourcePart.externalKey,
        error instanceof Error ? error.message : "Unknown inventory synchronization error.",
      );
    }
  }
}

export function parseExternalSystem(value: string): ExternalSystem {
  const normalized = value.trim().toUpperCase();
  const supported = Object.values(ExternalSystem);
  if (!supported.includes(normalized as ExternalSystem)) {
    throw new HttpError(
      400,
      "UNSUPPORTED_EXTERNAL_SYSTEM",
      `Supported systems: ${supported.join(", ")}.`,
    );
  }
  return normalized as ExternalSystem;
}

export async function runIntegrationSync(
  actor: RequestActor,
  externalSystem: ExternalSystem,
  syncType: SyncType,
) {
  const job = await prisma.syncJob.create({
    data: {
      externalSystem,
      syncType,
      status: SyncStatus.RUNNING,
      startedAt: new Date(),
      summary: { triggeredBy: actor.email, adapter: `MOCK_${externalSystem}` },
    },
  });

  const counters: SyncCounters = { processed: 0, succeeded: 0, failed: 0 };
  try {
    switch (externalSystem) {
      case ExternalSystem.HOUSING:
        await syncHousing(job.id, counters);
        break;
      case ExternalSystem.STAFF:
        await syncStaff(job.id, counters);
        break;
      case ExternalSystem.CALENDAR:
        await syncCalendar(job.id, counters);
        break;
      case ExternalSystem.INVENTORY:
        await syncInventory(job.id, counters);
        break;
    }

    const finalStatus =
      counters.failed === 0
        ? SyncStatus.SUCCEEDED
        : counters.succeeded > 0
          ? SyncStatus.PARTIALLY_SUCCEEDED
          : SyncStatus.FAILED;

    return prisma.syncJob.update({
      where: { id: job.id },
      data: {
        status: finalStatus,
        finishedAt: new Date(),
        processedCount: counters.processed,
        successCount: counters.succeeded,
        failureCount: counters.failed,
        summary: {
          triggeredBy: actor.email,
          adapter: `MOCK_${externalSystem}`,
          note: "Course prototype synchronization. Replace mock adapter with production connector later.",
        },
      },
      include: { logs: { orderBy: { createdAt: "asc" } } },
    });
  } catch (error) {
    await prisma.syncJob.update({
      where: { id: job.id },
      data: {
        status: SyncStatus.FAILED,
        finishedAt: new Date(),
        processedCount: counters.processed,
        successCount: counters.succeeded,
        failureCount: Math.max(1, counters.failed),
        summary: {
          triggeredBy: actor.email,
          adapter: `MOCK_${externalSystem}`,
          fatalError: error instanceof Error ? error.message : "Unknown integration error.",
        },
      },
    });
    throw error;
  }
}

export async function listSyncJobs() {
  return prisma.syncJob.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
    include: { _count: { select: { logs: true } } },
  });
}

export async function getSyncJob(jobId: string) {
  const job = await prisma.syncJob.findUnique({
    where: { id: jobId },
    include: { logs: { orderBy: { createdAt: "asc" } } },
  });
  if (!job) {
    throw new HttpError(
      404,
      "SYNC_JOB_NOT_FOUND",
      "The requested synchronization job does not exist.",
    );
  }
  return job;
}

export async function getIntegrationOverview() {
  const [
    dormitories,
    rooms,
    activeOccupancies,
    workers,
    syncedAvailability,
    parts,
    stocks,
    mappings,
    lastJobs,
  ] = await Promise.all([
    prisma.dormitory.findMany({
      orderBy: { code: "asc" },
      select: { code: true, name: true, active: true },
    }),
    prisma.room.count(),
    prisma.occupancy.count({ where: { active: true } }),
    prisma.maintenanceWorkerProfile.findMany({
      orderBy: { externalStaffId: "asc" },
      select: {
        externalStaffId: true,
        active: true,
        maxDailyMinutes: true,
        user: { select: { email: true, displayName: true } },
        skills: { include: { skill: { select: { code: true, name: true } } } },
      },
    }),
    prisma.workerAvailability.count({ where: { source: "SYNC:CALENDAR" } }),
    prisma.part.findMany({
      orderBy: { code: "asc" },
      select: { code: true, name: true, active: true },
    }),
    prisma.inventoryStock.findMany({
      orderBy: { createdAt: "asc" },
      select: {
        quantityOnHand: true,
        quantityReserved: true,
        reorderLevel: true,
        inventoryLocation: { select: { code: true, name: true } },
        part: { select: { code: true, name: true } },
      },
    }),
    prisma.externalEntityMapping.count(),
    prisma.syncJob.findMany({ orderBy: { createdAt: "desc" }, take: 8 }),
  ]);

  return {
    counts: {
      dormitories: dormitories.length,
      rooms,
      activeOccupancies,
      workers: workers.length,
      syncedAvailability,
      parts: parts.length,
      stockRows: stocks.length,
      externalMappings: mappings,
    },
    dormitories,
    workers,
    parts,
    stocks,
    lastJobs,
  };
}

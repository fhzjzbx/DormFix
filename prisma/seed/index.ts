import "dotenv/config";
import { randomBytes, scrypt } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  AccountStatus,
  AvailabilityStatus,
  ExternalEntityType,
  ExternalSystem,
  MaintenanceRequestStatus,
  Priority,
  PrismaClient,
  UserRole,
  WorkOrderStatus,
} from "../../apps/api/src/generated/prisma/client";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is required before running the DormFix seed.");
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

const DEV_PASSWORD = "DormFix123!";
const PASSWORD_VERSION = "scrypt-v1";

function deriveKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, (error, derivedKey) => {
      if (error) {
        reject(error);
        return;
      }
      resolve(derivedKey);
    });
  });
}

async function hashDevPassword(): Promise<string> {
  const salt = randomBytes(16);
  const hash = await deriveKey(DEV_PASSWORD, salt);
  return `${PASSWORD_VERSION}$${salt.toString("base64url")}$${hash.toString("base64url")}`;
}

async function ensureOccupancy(studentId: string, roomId: string) {
  const startDate = new Date("2026-09-01T00:00:00.000Z");
  const existing = await prisma.occupancy.findFirst({
    where: { studentId, roomId, startDate },
  });

  if (existing) return existing;

  return prisma.occupancy.create({
    data: {
      studentId,
      roomId,
      startDate,
      active: true,
    },
  });
}

async function main() {
  console.log("Seeding DormFix development data...");
  const studentPasswordHash = await hashDevPassword();
  const adminPasswordHash = await hashDevPassword();
  const systemAdminPasswordHash = await hashDevPassword();
  const workerLiPasswordHash = await hashDevPassword();
  const workerWangPasswordHash = await hashDevPassword();

  // ----------------------------------------------------------
  // Users
  // ----------------------------------------------------------
  const student = await prisma.user.upsert({
    where: { email: "student1@dormfix.local" },
    update: { passwordHash: studentPasswordHash, status: AccountStatus.ACTIVE },
    create: {
      email: "student1@dormfix.local",
      passwordHash: studentPasswordHash,
      displayName: "张同学",
      role: UserRole.STUDENT,
      status: AccountStatus.ACTIVE,
      studentNumber: "S20260001",
      phone: "13800000001",
    },
  });

  const admin = await prisma.user.upsert({
    where: { email: "admin1@dormfix.local" },
    update: { passwordHash: adminPasswordHash, status: AccountStatus.ACTIVE },
    create: {
      email: "admin1@dormfix.local",
      passwordHash: adminPasswordHash,
      displayName: "宿舍管理员",
      role: UserRole.HOUSING_ADMIN,
      status: AccountStatus.ACTIVE,
    },
  });

  await prisma.user.upsert({
    where: { email: "system.admin@dormfix.local" },
    update: { passwordHash: systemAdminPasswordHash, status: AccountStatus.ACTIVE },
    create: {
      email: "system.admin@dormfix.local",
      passwordHash: systemAdminPasswordHash,
      displayName: "系统管理员",
      role: UserRole.SYSTEM_ADMIN,
      status: AccountStatus.ACTIVE,
    },
  });

  const workerLiUser = await prisma.user.upsert({
    where: { email: "worker.li@dormfix.local" },
    update: { passwordHash: workerLiPasswordHash, status: AccountStatus.ACTIVE },
    create: {
      email: "worker.li@dormfix.local",
      passwordHash: workerLiPasswordHash,
      displayName: "李师傅",
      role: UserRole.MAINTENANCE_WORKER,
      status: AccountStatus.ACTIVE,
    },
  });

  const workerWangUser = await prisma.user.upsert({
    where: { email: "worker.wang@dormfix.local" },
    update: { passwordHash: workerWangPasswordHash, status: AccountStatus.ACTIVE },
    create: {
      email: "worker.wang@dormfix.local",
      passwordHash: workerWangPasswordHash,
      displayName: "王师傅",
      role: UserRole.MAINTENANCE_WORKER,
      status: AccountStatus.ACTIVE,
    },
  });

  // ----------------------------------------------------------
  // Dormitory master data
  // ----------------------------------------------------------
  const dormA = await prisma.dormitory.upsert({
    where: { code: "DORM-A" },
    update: {},
    create: {
      code: "DORM-A",
      name: "1栋",
      address: "DormFix Demo Campus",
    },
  });

  const floor3 = await prisma.floor.upsert({
    where: {
      dormitoryId_floorNumber: {
        dormitoryId: dormA.id,
        floorNumber: 3,
      },
    },
    update: {},
    create: {
      dormitoryId: dormA.id,
      floorNumber: 3,
      label: "3楼",
    },
  });

  const room301 = await prisma.room.upsert({
    where: {
      floorId_roomNumber: {
        floorId: floor3.id,
        roomNumber: "301",
      },
    },
    update: {},
    create: {
      floorId: floor3.id,
      roomNumber: "301",
      capacity: 4,
    },
  });

  await prisma.room.upsert({
    where: {
      floorId_roomNumber: {
        floorId: floor3.id,
        roomNumber: "302",
      },
    },
    update: {},
    create: {
      floorId: floor3.id,
      roomNumber: "302",
      capacity: 4,
    },
  });

  const publicBathroom = await prisma.publicArea.upsert({
    where: { code: "DORM-A-F3-BATHROOM" },
    update: {},
    create: {
      dormitoryId: dormA.id,
      floorId: floor3.id,
      code: "DORM-A-F3-BATHROOM",
      name: "1栋3楼公共卫生间",
    },
  });

  await ensureOccupancy(student.id, room301.id);

  // ----------------------------------------------------------
  // External mapping demo: simulates the housing system being
  // the source of truth for room and occupancy information.
  // ----------------------------------------------------------
  const externalMappings = [
    {
      entityType: ExternalEntityType.USER,
      externalKey: "HOUSING-STUDENT-S20260001",
      internalId: student.id,
      userId: student.id,
    },
    {
      entityType: ExternalEntityType.DORMITORY,
      externalKey: "HOUSING-DORM-001",
      internalId: dormA.id,
      userId: null,
    },
    {
      entityType: ExternalEntityType.ROOM,
      externalKey: "HOUSING-ROOM-001-301",
      internalId: room301.id,
      userId: null,
    },
  ];

  for (const mapping of externalMappings) {
    await prisma.externalEntityMapping.upsert({
      where: {
        externalSystem_entityType_externalKey: {
          externalSystem: ExternalSystem.HOUSING,
          entityType: mapping.entityType,
          externalKey: mapping.externalKey,
        },
      },
      update: {
        internalId: mapping.internalId,
        userId: mapping.userId,
        syncedAt: new Date(),
      },
      create: {
        externalSystem: ExternalSystem.HOUSING,
        entityType: mapping.entityType,
        externalKey: mapping.externalKey,
        internalId: mapping.internalId,
        userId: mapping.userId,
      },
    });
  }

  // ----------------------------------------------------------
  // Repair taxonomy and duration profiles
  // ----------------------------------------------------------
  const plumbingCategory = await prisma.repairCategory.upsert({
    where: { code: "PLUMBING" },
    update: {},
    create: {
      code: "PLUMBING",
      name: "水暖类",
      description: "水龙头、管道、排水等维修问题",
    },
  });

  const electricalCategory = await prisma.repairCategory.upsert({
    where: { code: "ELECTRICAL" },
    update: {},
    create: {
      code: "ELECTRICAL",
      name: "电气类",
      description: "照明、插座及普通电气维修问题",
    },
  });

  const hvacCategory = await prisma.repairCategory.upsert({
    where: { code: "HVAC" },
    update: {},
    create: {
      code: "HVAC",
      name: "空调类",
      description: "空调、制冷及通风问题",
    },
  });

  const faucetLeak = await prisma.repairType.upsert({
    where: { code: "PLUMBING_FAUCET_LEAK" },
    update: {},
    create: {
      categoryId: plumbingCategory.id,
      code: "PLUMBING_FAUCET_LEAK",
      name: "水龙头漏水",
      defaultPriority: Priority.MEDIUM,
    },
  });

  const lightFailure = await prisma.repairType.upsert({
    where: { code: "ELECTRICAL_LIGHT_FAILURE" },
    update: {},
    create: {
      categoryId: electricalCategory.id,
      code: "ELECTRICAL_LIGHT_FAILURE",
      name: "灯具故障",
      defaultPriority: Priority.MEDIUM,
    },
  });

  const acNotCooling = await prisma.repairType.upsert({
    where: { code: "HVAC_NOT_COOLING" },
    update: {},
    create: {
      categoryId: hvacCategory.id,
      code: "HVAC_NOT_COOLING",
      name: "空调不制冷",
      defaultPriority: Priority.HIGH,
    },
  });

  const timeProfiles = [
    { repairTypeId: faucetLeak.id, initial: 60 },
    { repairTypeId: lightFailure.id, initial: 30 },
    { repairTypeId: acNotCooling.id, initial: 120 },
  ];

  for (const item of timeProfiles) {
    await prisma.repairTimeProfile.upsert({
      where: { repairTypeId: item.repairTypeId },
      update: {},
      create: {
        repairTypeId: item.repairTypeId,
        initialEstimateMinutes: item.initial,
        currentEstimateMinutes: item.initial,
        sampleCount: 0,
        ewmaAlpha: 0.2,
      },
    });
  }

  // ----------------------------------------------------------
  // Skills and workers
  // ----------------------------------------------------------
  const plumbingSkill = await prisma.skill.upsert({
    where: { code: "PLUMBING" },
    update: {},
    create: { code: "PLUMBING", name: "水暖维修" },
  });

  const electricalSkill = await prisma.skill.upsert({
    where: { code: "ELECTRICAL" },
    update: {},
    create: { code: "ELECTRICAL", name: "电气维修" },
  });

  const hvacSkill = await prisma.skill.upsert({
    where: { code: "HVAC" },
    update: {},
    create: { code: "HVAC", name: "空调维修" },
  });

  await prisma.repairTypeSkill.upsert({
    where: {
      repairTypeId_skillId: {
        repairTypeId: faucetLeak.id,
        skillId: plumbingSkill.id,
      },
    },
    update: {},
    create: {
      repairTypeId: faucetLeak.id,
      skillId: plumbingSkill.id,
      required: true,
      weight: 100,
    },
  });

  await prisma.repairTypeSkill.upsert({
    where: {
      repairTypeId_skillId: {
        repairTypeId: lightFailure.id,
        skillId: electricalSkill.id,
      },
    },
    update: {},
    create: {
      repairTypeId: lightFailure.id,
      skillId: electricalSkill.id,
      required: true,
      weight: 100,
    },
  });

  await prisma.repairTypeSkill.upsert({
    where: {
      repairTypeId_skillId: {
        repairTypeId: acNotCooling.id,
        skillId: hvacSkill.id,
      },
    },
    update: {},
    create: {
      repairTypeId: acNotCooling.id,
      skillId: hvacSkill.id,
      required: true,
      weight: 100,
    },
  });

  const workerLi = await prisma.maintenanceWorkerProfile.upsert({
    where: { userId: workerLiUser.id },
    update: {},
    create: {
      userId: workerLiUser.id,
      externalStaffId: "STAFF-M-001",
      homeDormitoryId: dormA.id,
      maxDailyMinutes: 480,
    },
  });

  const workerWang = await prisma.maintenanceWorkerProfile.upsert({
    where: { userId: workerWangUser.id },
    update: {},
    create: {
      userId: workerWangUser.id,
      externalStaffId: "STAFF-M-002",
      homeDormitoryId: dormA.id,
      maxDailyMinutes: 480,
    },
  });

  const workerSkillRows = [
    { workerProfileId: workerLi.id, skillId: plumbingSkill.id, proficiency: 3 },
    { workerProfileId: workerLi.id, skillId: electricalSkill.id, proficiency: 2 },
    { workerProfileId: workerWang.id, skillId: hvacSkill.id, proficiency: 3 },
    { workerProfileId: workerWang.id, skillId: electricalSkill.id, proficiency: 3 },
  ];

  for (const row of workerSkillRows) {
    await prisma.workerSkill.upsert({
      where: {
        workerProfileId_skillId: {
          workerProfileId: row.workerProfileId,
          skillId: row.skillId,
        },
      },
      update: {
        proficiency: row.proficiency,
        certified: true,
      },
      create: {
        ...row,
        certified: true,
      },
    });
  }

  // Create demo availability for the next 14 UTC days. This simulates
  // calendar/shift data synchronized from an external staff calendar.
  // A later integration adapter can replace these mock rows.
  const availabilityBase = new Date();
  availabilityBase.setUTCHours(0, 0, 0, 0);

  for (let dayOffset = 0; dayOffset < 14; dayOffset += 1) {
    const availabilityStart = new Date(availabilityBase);
    availabilityStart.setUTCDate(availabilityStart.getUTCDate() + dayOffset);
    const availabilityEnd = new Date(availabilityStart);
    availabilityEnd.setUTCDate(availabilityEnd.getUTCDate() + 1);

    for (const workerProfileId of [workerLi.id, workerWang.id]) {
      await prisma.workerAvailability.upsert({
        where: {
          worker_availability_slot: {
            workerProfileId,
            startAt: availabilityStart,
            endAt: availabilityEnd,
          },
        },
        update: {
          status: AvailabilityStatus.AVAILABLE,
          source: "MOCK_CALENDAR",
        },
        create: {
          workerProfileId,
          startAt: availabilityStart,
          endAt: availabilityEnd,
          status: AvailabilityStatus.AVAILABLE,
          source: "MOCK_CALENDAR",
        },
      });
    }
  }

  // ----------------------------------------------------------
  // Parts and stock
  // ----------------------------------------------------------
  const valveCartridge = await prisma.part.upsert({
    where: { code: "PART-VALVE-CARTRIDGE" },
    update: {},
    create: {
      code: "PART-VALVE-CARTRIDGE",
      name: "水龙头阀芯",
      unit: "piece",
      category: "PLUMBING",
    },
  });

  const ledBulb = await prisma.part.upsert({
    where: { code: "PART-LED-9W" },
    update: {},
    create: {
      code: "PART-LED-9W",
      name: "LED灯泡 9W",
      unit: "piece",
      category: "ELECTRICAL",
    },
  });

  const mainStore = await prisma.inventoryLocation.upsert({
    where: { code: "STORE-DORM-A" },
    update: {},
    create: {
      code: "STORE-DORM-A",
      name: "1栋维修材料库",
      dormitoryId: dormA.id,
    },
  });

  const stocks = [
    { partId: valveCartridge.id, quantityOnHand: 10, reorderLevel: 3 },
    { partId: ledBulb.id, quantityOnHand: 20, reorderLevel: 5 },
  ];

  for (const stock of stocks) {
    await prisma.inventoryStock.upsert({
      where: {
        stock_part_location: {
          inventoryLocationId: mainStore.id,
          partId: stock.partId,
        },
      },
      update: {
        quantityOnHand: stock.quantityOnHand,
        reorderLevel: stock.reorderLevel,
      },
      create: {
        inventoryLocationId: mainStore.id,
        partId: stock.partId,
        quantityOnHand: stock.quantityOnHand,
        quantityReserved: 0,
        reorderLevel: stock.reorderLevel,
      },
    });
  }

  // ----------------------------------------------------------
  // One current request + work order so Step 3 has data to use.
  // ----------------------------------------------------------
  const request = await prisma.maintenanceRequest.upsert({
    where: { requestNo: "MR-20261201-0001" },
    update: {},
    create: {
      requestNo: "MR-20261201-0001",
      requesterId: student.id,
      publicAreaId: publicBathroom.id,
      categoryId: plumbingCategory.id,
      repairTypeId: faucetLeak.id,
      title: "公共卫生间水龙头持续漏水",
      description: "1栋3楼公共卫生间水龙头关闭后仍持续滴水。",
      reportedUrgency: Priority.HIGH,
      status: MaintenanceRequestStatus.ACCEPTED,
      reviewerId: admin.id,
      reviewedAt: new Date("2026-12-01T12:10:00.000Z"),
      preferredStartAt: new Date("2026-12-02T06:00:00.000Z"),
      preferredEndAt: new Date("2026-12-02T10:00:00.000Z"),
    },
  });

  const workOrder = await prisma.workOrder.upsert({
    where: { workOrderNo: "WO-20261201-0001" },
    update: {},
    create: {
      workOrderNo: "WO-20261201-0001",
      createdById: admin.id,
      publicAreaId: publicBathroom.id,
      repairTypeId: faucetLeak.id,
      title: "1栋3楼公共卫生间水龙头维修",
      description: "处理持续漏水问题，优先检查阀芯和密封件。",
      priority: Priority.HIGH,
      status: WorkOrderStatus.CREATED,
      estimatedDurationMinutes: 60,
      scheduledDurationMinutes: 60,
      targetCompletionAt: new Date("2026-12-02T12:00:00.000Z"),
    },
  });

  const existingLink = await prisma.requestWorkOrder.findFirst({
    where: {
      requestId: request.id,
      workOrderId: workOrder.id,
      active: true,
    },
  });

  if (!existingLink) {
    await prisma.requestWorkOrder.create({
      data: {
        requestId: request.id,
        workOrderId: workOrder.id,
        linkedById: admin.id,
        reason: "管理员确认该申请对应当前公共区域维修任务。",
      },
    });
  }

  await prisma.repairPlan.upsert({
    where: { workOrderId: workOrder.id },
    update: {},
    create: {
      workOrderId: workOrder.id,
      plannedById: admin.id,
      partsReady: true,
      skillsReady: true,
      notes: "Step 2 seed repair plan.",
    },
  });

  await prisma.workOrderSkillRequirement.upsert({
    where: {
      workOrderId_skillId: {
        workOrderId: workOrder.id,
        skillId: plumbingSkill.id,
      },
    },
    update: {},
    create: {
      workOrderId: workOrder.id,
      skillId: plumbingSkill.id,
      required: true,
      weight: 100,
    },
  });

  await prisma.workOrderPartRequirement.upsert({
    where: {
      workOrderId_partId: {
        workOrderId: workOrder.id,
        partId: valveCartridge.id,
      },
    },
    update: {},
    create: {
      workOrderId: workOrder.id,
      partId: valveCartridge.id,
      quantityRequired: 1,
      required: true,
      notes: "若检查确认阀芯老化则使用。",
    },
  });

  console.log("DormFix seed completed successfully.");
  console.log("Development users:");
  console.log("  student1@dormfix.local");
  console.log("  admin1@dormfix.local");
  console.log("  system.admin@dormfix.local");
  console.log("  worker.li@dormfix.local");
  console.log("  worker.wang@dormfix.local");
  console.log(`Development password for seeded login accounts: ${DEV_PASSWORD}`);
}

main()
  .catch((error) => {
    console.error("DormFix seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

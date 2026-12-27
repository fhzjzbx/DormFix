import { locationOptions } from "./location-options";
import { prisma } from "../../config/database";
import { HttpError } from "../../utils/http-error";

export async function getStudentFormContext(studentId: string) {
  const occupancy = await prisma.occupancy.findFirst({
    where: {
      studentId,
      active: true,
      OR: [{ endDate: null }, { endDate: { gte: new Date() } }],
    },
    include: {
      room: {
        include: {
          floor: {
            include: { dormitory: true },
          },
        },
      },
    },
    orderBy: { startDate: "desc" },
  });

  if (!occupancy) {
    throw new HttpError(
      409,
      "ACTIVE_OCCUPANCY_NOT_FOUND",
      "No active dormitory occupancy is available for this student.",
    );
  }

  const dormitoryId = occupancy.room.floor.dormitory.id;

  const [publicAreas, categories] = await Promise.all([
    prisma.publicArea.findMany({
      where: { dormitoryId, active: true },
      include: { floor: true },
      orderBy: { name: "asc" },
    }),
    prisma.repairCategory.findMany({
      where: { active: true },
      include: {
        repairTypes: {
          where: { active: true },
          include: { timeProfile: true },
          orderBy: { name: "asc" },
        },
      },
      orderBy: { name: "asc" },
    }),
  ]);

  return {
    occupancy: {
      id: occupancy.id,
      startDate: occupancy.startDate,
      endDate: occupancy.endDate,
      room: {
        id: occupancy.room.id,
        roomNumber: occupancy.room.roomNumber,
        floor: {
          id: occupancy.room.floor.id,
          floorNumber: occupancy.room.floor.floorNumber,
          label: occupancy.room.floor.label,
        },
        dormitory: {
          id: occupancy.room.floor.dormitory.id,
          code: occupancy.room.floor.dormitory.code,
          name: occupancy.room.floor.dormitory.name,
        },
      },
    },
    roomOptions: locationOptions(),
    publicAreas: publicAreas.map((area) => ({
      options: locationOptions(area),
      id: area.id,
      code: area.code,
      name: area.name,
      floorNumber: area.floor?.floorNumber ?? null,
    })),
    categories: categories.map((category) => ({
      id: category.id,
      code: category.code,
      name: category.name,
      repairTypes: category.repairTypes.map((repairType) => ({
        id: repairType.id,
        code: repairType.code,
        name: repairType.name,
        defaultPriority: repairType.defaultPriority,
        estimatedDurationMinutes:
          repairType.timeProfile?.currentEstimateMinutes ??
          repairType.timeProfile?.initialEstimateMinutes ??
          null,
      })),
    })),
  };
}

export async function getAdminPartsCatalog() {
  const parts = await prisma.part.findMany({
    where: { active: true },
    include: {
      stocks: {
        include: { inventoryLocation: true },
      },
    },
    orderBy: { name: "asc" },
  });

  return parts.map((part) => ({
    id: part.id,
    code: part.code,
    name: part.name,
    unit: part.unit,
    category: part.category,
    quantityOnHand: part.stocks.reduce((sum, stock) => sum + stock.quantityOnHand, 0),
    quantityReserved: part.stocks.reduce((sum, stock) => sum + stock.quantityReserved, 0),
    quantityAvailable: part.stocks.reduce(
      (sum, stock) => sum + Math.max(0, stock.quantityOnHand - stock.quantityReserved),
      0,
    ),
    locations: part.stocks.map((stock) => ({
      inventoryLocationId: stock.inventoryLocationId,
      inventoryLocationName: stock.inventoryLocation.name,
      quantityOnHand: stock.quantityOnHand,
      quantityReserved: stock.quantityReserved,
    })),
  }));
}

import type { AvailabilityStatus } from "../generated/prisma/client";

export interface HousingDormitorySource {
  externalKey: string;
  code: string;
  name: string;
  address?: string;
  floors: Array<{
    externalKey: string;
    floorNumber: number;
    label?: string;
    rooms: Array<{
      externalKey: string;
      roomNumber: string;
      capacity: number;
      active: boolean;
    }>;
  }>;
}

export interface HousingOccupancySource {
  externalKey: string;
  studentExternalKey: string;
  studentNumber: string;
  email: string;
  displayName: string;
  dormitoryCode: string;
  floorNumber: number;
  roomNumber: string;
  startDate: string;
  endDate?: string;
  active: boolean;
}

export interface HousingSnapshot {
  dormitories: HousingDormitorySource[];
  occupancies: HousingOccupancySource[];
}

export interface StaffWorkerSource {
  externalKey: string;
  externalStaffId: string;
  email: string;
  displayName: string;
  homeDormitoryCode?: string;
  maxDailyMinutes: number;
  active: boolean;
  skills: Array<{
    code: string;
    name: string;
    proficiency: number;
    certified: boolean;
  }>;
}

export interface StaffSnapshot {
  workers: StaffWorkerSource[];
}

export interface CalendarAvailabilitySource {
  externalStaffId: string;
  startAt: string;
  endAt: string;
  status: AvailabilityStatus;
  notes?: string;
}

export interface CalendarSnapshot {
  availability: CalendarAvailabilitySource[];
}

export interface InventoryPartSource {
  externalKey: string;
  code: string;
  name: string;
  unit: string;
  category?: string;
  stocks: Array<{
    locationCode: string;
    locationName: string;
    dormitoryCode?: string;
    quantityOnHand: number;
    reorderLevel: number;
  }>;
}

export interface InventorySnapshot {
  parts: InventoryPartSource[];
}

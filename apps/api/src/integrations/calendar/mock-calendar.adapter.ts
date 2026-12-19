import { AvailabilityStatus } from "../../generated/prisma/client";
import type { CalendarSnapshot } from "../types";

function utcSlot(dayOffset: number, startHour: number, endHour: number) {
  const startAt = new Date();
  startAt.setUTCHours(0, 0, 0, 0);
  startAt.setUTCDate(startAt.getUTCDate() + dayOffset);
  startAt.setUTCHours(startHour, 0, 0, 0);

  const endAt = new Date(startAt);
  endAt.setUTCHours(endHour, 0, 0, 0);

  return { startAt: startAt.toISOString(), endAt: endAt.toISOString() };
}

export class MockCalendarAdapter {
  async fetchSnapshot(): Promise<CalendarSnapshot> {
    const availability: CalendarSnapshot["availability"] = [];
    const workers = ["STAFF-M-001", "STAFF-M-002", "STAFF-M-003"];

    for (let dayOffset = 1; dayOffset <= 7; dayOffset += 1) {
      for (const externalStaffId of workers) {
        const morning = utcSlot(dayOffset, 8, 12);
        const afternoon = utcSlot(dayOffset, 13, 17);
        availability.push({
          externalStaffId,
          ...morning,
          status: AvailabilityStatus.AVAILABLE,
          notes: "Synced morning shift from Mock Calendar System.",
        });
        availability.push({
          externalStaffId,
          ...afternoon,
          status: AvailabilityStatus.AVAILABLE,
          notes: "Synced afternoon shift from Mock Calendar System.",
        });
      }
    }

    const leave = utcSlot(3, 13, 17);
    availability.push({
      externalStaffId: "STAFF-M-003",
      ...leave,
      status: AvailabilityStatus.LEAVE,
      notes: "Mock approved leave.",
    });

    return { availability };
  }
}

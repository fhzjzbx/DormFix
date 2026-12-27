import { AvailabilityStatus, type PrismaClient } from "../../generated/prisma/client";
import { dayRangeInTimeZone } from "../../utils/time-zone";
import { MockStaffAdapter } from "../staff/mock-staff.adapter";
import type { CalendarSnapshot } from "../types";
export class MockCalendarAdapter {
  async fetchSnapshot(): Promise<CalendarSnapshot> {
    const availability: CalendarSnapshot["availability"] = [];
    const { workers } = await new MockStaffAdapter().fetchSnapshot();
    const start = dayRangeInTimeZone(
      new Date(),
      process.env.BUSINESS_TIME_ZONE || "Asia/Shanghai",
    ).start;
    for (let i = 0; i < 14; i++)
      for (const { externalStaffId } of workers)
        for (const [from, to] of [
          [8, 12],
          [13, 18],
        ] as const) {
          const at = (hour: number) => new Date(+start + (24 * i + hour) * 3600000).toISOString();
          availability.push({
            externalStaffId,
            startAt: at(from),
            endAt: at(to),
            status: AvailabilityStatus.AVAILABLE,
            notes: "校园维修班次",
          });
        }
    return { availability };
  }
}
let coveredDay = "";
export async function ensureCalendar(db: PrismaClient) {
  const day = dayRangeInTimeZone(
    new Date(),
    process.env.BUSINESS_TIME_ZONE || "Asia/Shanghai",
  ).start;
  if (day.toISOString() === coveredDay) return;
  const slots = (await new MockCalendarAdapter().fetchSnapshot()).availability;
  const workers = await db.maintenanceWorkerProfile.findMany({
    where: { active: true },
    select: { id: true, externalStaffId: true },
  });
  const rows = workers.flatMap((w) =>
    slots
      .filter((s) => s.externalStaffId === w.externalStaffId)
      .map((s) => ({
        workerProfileId: w.id,
        startAt: s.startAt,
        endAt: s.endAt,
        source: "SYNC:CALENDAR",
        notes: s.notes,
      })),
  );
  if (!rows.length) return;
  await db.$transaction(async (tx) => {
    await tx.workerAvailability.deleteMany({
      where: {
        workerProfileId: { in: [...new Set(rows.map((r) => r.workerProfileId))] },
        source: { in: ["MOCK_CALENDAR", "SYNC:CALENDAR"] },
        status: "AVAILABLE",
        endAt: { gt: new Date() },
        OR: [
          { source: "MOCK_CALENDAR" },
          {
            notes: {
              in: [
                "日间维修班次",
                "Synced morning shift from Mock Calendar System.",
                "Synced afternoon shift from Mock Calendar System.",
              ],
            },
          },
        ],
      },
    });
    await tx.workerAvailability.createMany({ data: rows, skipDuplicates: true });
  });
  coveredDay = day.toISOString();
}

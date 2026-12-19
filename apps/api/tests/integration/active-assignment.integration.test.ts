import assert from "node:assert/strict";
import test from "node:test";
import { AssignmentStatus, UserRole } from "../../src/generated/prisma/client";
import { prisma } from "../../src/config/database";

test("database rejects a second ACTIVE assignment for one WorkOrder", async () => {
  const workOrder = await prisma.workOrder.findFirst({ select: { id: true } });
  const worker = await prisma.maintenanceWorkerProfile.findFirst({ select: { id: true } });
  const administrator = await prisma.user.findFirst({
    where: { role: UserRole.HOUSING_ADMIN },
    select: { id: true },
  });
  assert.ok(workOrder && worker && administrator, "seeded integration data is required");

  let databaseGuardTriggered = false;
  await assert.rejects(
    prisma.$transaction(async (transaction) => {
      await transaction.workAssignment.updateMany({
        where: { workOrderId: workOrder.id, status: AssignmentStatus.ACTIVE },
        data: { status: AssignmentStatus.CANCELLED, endedAt: new Date() },
      });
      const data = {
        workOrderId: workOrder.id,
        workerProfileId: worker.id,
        assignedById: administrator.id,
        status: AssignmentStatus.ACTIVE,
      };
      await transaction.workAssignment.create({ data });
      try {
        await transaction.workAssignment.create({ data });
      } catch (error) {
        databaseGuardTriggered =
          Boolean(error) && typeof error === "object" && "code" in error && error.code === "P2002";
        throw error;
      }
      throw new Error("ACTIVE_ASSIGNMENT_DATABASE_GUARD_MISSING");
    }),
  );

  assert.equal(databaseGuardTriggered, true, "partial unique index did not reject the duplicate");
});

test.after(async () => {
  await prisma.$disconnect();
});

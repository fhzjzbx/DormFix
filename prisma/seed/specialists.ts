import { randomBytes, scrypt } from "node:crypto";
import type { PrismaClient } from "../../apps/api/src/generated/prisma/client";
import { MockStaffAdapter } from "../../apps/api/src/integrations/staff/mock-staff.adapter";
import { ensureCalendar } from "../../apps/api/src/integrations/calendar/mock-calendar.adapter";
export const DEV_PASSWORD = "DormFix123!";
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

export async function hashDevPassword(): Promise<string> {
  const salt = randomBytes(16);
  const hash = await deriveKey(DEV_PASSWORD, salt);
  return `${PASSWORD_VERSION}$${salt.toString("base64url")}$${hash.toString("base64url")}`;
}

export async function seedSpecialists(db: PrismaClient) {
  for (const person of (await new MockStaffAdapter().fetchSnapshot()).workers) {
    const passwordHash = await hashDevPassword();
    await db.$transaction(async (tx) => {
      const user = await tx.user.upsert({
        where: { email: person.email },
        update: {},
        create: {
          email: person.email,
          passwordHash,
          displayName: person.displayName,
          role: "MAINTENANCE_WORKER",
        },
      });
      if (user.role !== "MAINTENANCE_WORKER") throw new Error("Unexpected role for demo worker");
      if (user.passwordHash === "DEV_ONLY_REPLACE_WHEN_AUTH_IS_IMPLEMENTED")
        await tx.user.update({ where: { id: user.id }, data: { passwordHash } });
      const dorm = await tx.dormitory.findUnique({
        where: { code: person.homeDormitoryCode! },
      });
      const { id: workerProfileId } = await tx.maintenanceWorkerProfile.upsert({
        where: { userId: user.id },
        update: {},
        create: {
          userId: user.id,
          externalStaffId: person.externalStaffId,
          homeDormitoryId: dorm?.id,
        },
      });
      for (const s of person.skills) {
        const { id: skillId } = await tx.skill.findUniqueOrThrow({ where: { code: s.code } });
        await tx.workerSkill.upsert({
          where: { workerProfileId_skillId: { workerProfileId, skillId } },
          update: {},
          create: { workerProfileId, skillId, proficiency: s.proficiency, certified: s.certified },
        });
      }
    });
  }
  await ensureCalendar(db);
}

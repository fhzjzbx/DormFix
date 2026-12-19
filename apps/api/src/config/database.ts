import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { env } from "./env";

const adapter = new PrismaPg({ connectionString: env.databaseUrl });

export const prisma = new PrismaClient({ adapter });

export async function checkDatabaseConnection() {
  const startedAt = performance.now();

  try {
    await prisma.$queryRawUnsafe("SELECT 1");
    return {
      status: "connected" as const,
      latencyMs: Math.round(performance.now() - startedAt),
    };
  } catch (error) {
    console.error("[database] connection check failed", error);
    return {
      status: "disconnected" as const,
      latencyMs: null,
    };
  }
}

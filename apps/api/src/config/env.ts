import { config } from "dotenv";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

function findProjectRoot(startDirectory: string): string | undefined {
  let currentDirectory = resolve(startDirectory);

  for (let depth = 0; depth < 8; depth += 1) {
    if (
      existsSync(resolve(currentDirectory, "package.json")) &&
      existsSync(resolve(currentDirectory, "prisma/schema.prisma"))
    ) {
      return currentDirectory;
    }

    const parentDirectory = resolve(currentDirectory, "..");
    if (parentDirectory === currentDirectory) break;
    currentDirectory = parentDirectory;
  }

  return undefined;
}

const moduleDirectory = dirname(fileURLToPath(import.meta.url));
const projectRoot =
  findProjectRoot(process.env.INIT_CWD ?? process.cwd()) ?? findProjectRoot(moduleDirectory);

if (!projectRoot) {
  throw new Error("DormFix project root could not be located.");
}

config({ path: resolve(projectRoot, ".env"), quiet: true });

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function positiveInteger(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${name} must be a positive integer.`);
  }
  return value;
}

function booleanValue(name: string, fallback: boolean): boolean {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  if (raw === "true") return true;
  if (raw === "false") return false;
  throw new Error(`${name} must be true or false.`);
}

function timeZoneValue(name: string, fallback: string): string {
  const value = process.env[name] ?? fallback;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value }).format(new Date());
    return value;
  } catch {
    throw new Error(`${name} must be a valid IANA time zone.`);
  }
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  apiPort: positiveInteger("API_PORT", 3000),
  webOrigin: process.env.WEB_ORIGIN ?? "http://localhost:5173",
  businessTimeZone: timeZoneValue("BUSINESS_TIME_ZONE", "Asia/Shanghai"),
  databaseUrl: required("DATABASE_URL"),
  authAccessTtlMinutes: positiveInteger("AUTH_ACCESS_TTL_MINUTES", 30),
  authRefreshTtlDays: positiveInteger("AUTH_REFRESH_TTL_DAYS", 7),
  authLastUsedWriteIntervalMinutes: positiveInteger("AUTH_LAST_USED_WRITE_INTERVAL_MINUTES", 5),
  authLoginMaxAttempts: positiveInteger("AUTH_LOGIN_MAX_ATTEMPTS", 5),
  authLoginWindowMinutes: positiveInteger("AUTH_LOGIN_WINDOW_MINUTES", 15),
  authLoginBlockMinutes: positiveInteger("AUTH_LOGIN_BLOCK_MINUTES", 15),
  operationsScanEnabled: booleanValue("OPERATIONS_SCAN_ENABLED", false),
  operationsScanIntervalMinutes: positiveInteger("OPERATIONS_SCAN_INTERVAL_MINUTES", 15),
  attachmentStorageDir: resolve(
    projectRoot,
    process.env.ATTACHMENT_STORAGE_DIR ?? "storage/attachments",
  ),
  attachmentMaxBytes: positiveInteger("ATTACHMENT_MAX_BYTES", 5 * 1024 * 1024),
};

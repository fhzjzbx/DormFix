import { SyncType } from "../../generated/prisma/client";
import { HttpError } from "../../utils/http-error";

export interface RunSyncInput {
  syncType: SyncType;
}

export function parseRunSyncInput(value: unknown): RunSyncInput {
  if (value === undefined || value === null || typeof value !== "object") {
    return { syncType: SyncType.INCREMENTAL };
  }

  const candidate = value as Record<string, unknown>;
  const raw = candidate.syncType;
  if (raw === undefined) {
    return { syncType: SyncType.INCREMENTAL };
  }
  if (raw !== SyncType.FULL && raw !== SyncType.INCREMENTAL) {
    throw new HttpError(400, "INVALID_SYNC_TYPE", "syncType must be FULL or INCREMENTAL.");
  }
  return { syncType: raw };
}

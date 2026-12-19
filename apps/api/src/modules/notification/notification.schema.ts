import { NotificationType } from "../../generated/prisma/client";
import { HttpError } from "../../utils/http-error";

function singleQueryValue(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  if (Array.isArray(value) && typeof value[0] === "string") return value[0];
  return undefined;
}

function positiveInteger(value: unknown, fallback: number, max: number) {
  const raw = singleQueryValue(value);
  if (!raw) return fallback;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed <= 0 || parsed > max) {
    throw new HttpError(
      400,
      "INVALID_QUERY",
      `Expected a positive integer no greater than ${max}.`,
    );
  }
  return parsed;
}

function booleanQuery(value: unknown, fallback = false) {
  const raw = singleQueryValue(value);
  if (!raw) return fallback;
  if (raw === "true") return true;
  if (raw === "false") return false;
  throw new HttpError(400, "INVALID_QUERY", "Boolean query values must be true or false.");
}

export function parseNotificationQuery(query: Record<string, unknown>) {
  const rawType = singleQueryValue(query.type);
  let type: NotificationType | undefined;
  if (rawType) {
    if (!Object.values(NotificationType).includes(rawType as NotificationType)) {
      throw new HttpError(400, "INVALID_NOTIFICATION_TYPE", "Unknown notification type.");
    }
    type = rawType as NotificationType;
  }

  return {
    page: positiveInteger(query.page, 1, 100000),
    limit: positiveInteger(query.limit, 20, 100),
    unreadOnly: booleanQuery(query.unreadOnly, false),
    type,
  };
}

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

export function parseAuditQuery(query: Record<string, unknown>) {
  const optional = (key: string) => {
    const value = singleQueryValue(query[key]);
    return value?.trim() || undefined;
  };

  return {
    page: positiveInteger(query.page, 1, 100000),
    limit: positiveInteger(query.limit, 30, 100),
    action: optional("action"),
    entityType: optional("entityType"),
    entityId: optional("entityId"),
    actorId: optional("actorId"),
  };
}

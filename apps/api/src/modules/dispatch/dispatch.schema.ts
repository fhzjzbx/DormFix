import { Priority } from "../../generated/prisma/client";
import { HttpError } from "../../utils/http-error";

export interface GenerateDispatchRecommendationInput {
  desiredStartAt: Date;
}

export interface AssignWorkOrderInput {
  priority?: Priority;
  workerProfileId: string;
  scheduledStartAt: Date;
  replaceAssignmentId?: string;
  notes?: string;
}

function readObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new HttpError(400, "INVALID_BODY", "A JSON request body is required.");
  }
  return value as Record<string, unknown>;
}

function requiredString(body: Record<string, unknown>, key: string) {
  const value = body[key];
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new HttpError(400, "INVALID_FIELD", `${key} is required and must be a string.`);
  }
  return value.trim();
}

function optionalString(body: Record<string, unknown>, key: string) {
  const value = body[key];
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string") {
    throw new HttpError(400, "INVALID_FIELD", `${key} must be a string.`);
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function parseDate(value: unknown, key: string) {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new HttpError(400, "INVALID_DATE", `${key} is required and must be an ISO date string.`);
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new HttpError(400, "INVALID_DATE", `${key} is not a valid date.`);
  }
  if (parsed.getTime() <= Date.now())
    throw new HttpError(400, "PAST_SLOT", "请选择未来的维修时段。");
  return parsed;
}

export function parseGenerateDispatchRecommendation(
  bodyValue: unknown,
): GenerateDispatchRecommendationInput {
  const body = readObject(bodyValue);
  return {
    desiredStartAt: parseDate(body.desiredStartAt, "desiredStartAt"),
  };
}

export function parseAssignWorkOrder(bodyValue: unknown): AssignWorkOrderInput {
  const body = readObject(bodyValue);
  const priority = body.priority;
  if (priority !== undefined && !Object.values(Priority).includes(priority as Priority))
    throw new HttpError(400, "INVALID_PRIORITY", "请选择有效的派工紧急程度。");
  return {
    priority: priority as Priority | undefined,
    workerProfileId: requiredString(body, "workerProfileId"),
    scheduledStartAt: parseDate(body.scheduledStartAt, "scheduledStartAt"),
    replaceAssignmentId: optionalString(body, "replaceAssignmentId"),
    notes: optionalString(body, "notes"),
  };
}

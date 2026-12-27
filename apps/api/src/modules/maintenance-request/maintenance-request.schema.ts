import { MaintenanceRequestStatus, Priority } from "../../generated/prisma/client";
import { HttpError } from "../../utils/http-error";

export interface CreateMaintenanceRequestInput {
  roomId?: string;
  publicAreaId?: string;
  categoryId: string;
  repairTypeId?: string;
  title: string;
  description: string;
  reportedUrgency: Priority;
  preferredStartAt?: Date;
  preferredEndAt?: Date;
}

export interface ReviewMaintenanceRequestInput {
  decision: "ACCEPT" | "REJECT";
  repairTypeId?: string;
  reason?: string;
}

function readObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new HttpError(400, "INVALID_BODY", "A JSON request body is required.");
  }
  return value as Record<string, unknown>;
}

function readRequiredString(body: Record<string, unknown>, key: string): string {
  const value = body[key];
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new HttpError(400, "INVALID_FIELD", `${key} is required.`);
  }
  return value.trim();
}

function readOptionalString(body: Record<string, unknown>, key: string): string | undefined {
  const value = body[key];
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string") {
    throw new HttpError(400, "INVALID_FIELD", `${key} must be a string.`);
  }
  return value.trim();
}

function readOptionalDate(body: Record<string, unknown>, key: string): Date | undefined {
  const value = body[key];
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string") {
    throw new HttpError(400, "INVALID_FIELD", `${key} must be an ISO date-time string.`);
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new HttpError(400, "INVALID_FIELD", `${key} must be a valid ISO date-time string.`);
  }
  return parsed;
}

export function parseCreateMaintenanceRequest(bodyValue: unknown): CreateMaintenanceRequestInput {
  const body = readObject(bodyValue);
  const roomId = readOptionalString(body, "roomId");
  const publicAreaId = readOptionalString(body, "publicAreaId");

  if ((roomId ? 1 : 0) + (publicAreaId ? 1 : 0) !== 1) {
    throw new HttpError(
      400,
      "INVALID_LOCATION",
      "Exactly one of roomId or publicAreaId must be supplied.",
    );
  }

  const rawUrgency = readOptionalString(body, "reportedUrgency") ?? Priority.MEDIUM;
  if (!Object.values(Priority).includes(rawUrgency as Priority)) {
    throw new HttpError(400, "INVALID_PRIORITY", "reportedUrgency is not a valid priority.");
  }

  const preferredStartAt = publicAreaId ? undefined : readOptionalDate(body, "preferredStartAt");
  const preferredEndAt = publicAreaId ? undefined : readOptionalDate(body, "preferredEndAt");

  if ([preferredStartAt, preferredEndAt].some((t) => t && t.getTime() % 300000 !== 0))
    throw new HttpError(400, "TIME_STEP", "预约时间须按 5 分钟选择。");
  if (Boolean(preferredStartAt) !== Boolean(preferredEndAt))
    throw new HttpError(400, "INCOMPLETE_TIME", "请同时填写预约开始和结束时间。");
  if (preferredStartAt && preferredStartAt.getTime() <= Date.now())
    throw new HttpError(400, "PAST_PREFERENCE", "请选择未来的偏好时间。");
  if (preferredStartAt && preferredEndAt && preferredEndAt <= preferredStartAt) {
    throw new HttpError(
      400,
      "INVALID_PREFERRED_TIME",
      "preferredEndAt must be later than preferredStartAt.",
    );
  }

  return {
    roomId,
    publicAreaId,
    categoryId: readRequiredString(body, "categoryId"),
    repairTypeId: readOptionalString(body, "repairTypeId"),
    title: readRequiredString(body, "title"),
    description: readRequiredString(body, "description"),
    reportedUrgency: rawUrgency as Priority,
    preferredStartAt,
    preferredEndAt,
  };
}

export function parseReviewMaintenanceRequest(bodyValue: unknown): ReviewMaintenanceRequestInput {
  const body = readObject(bodyValue);
  const decision = readRequiredString(body, "decision").toUpperCase();

  if (decision !== "ACCEPT" && decision !== "REJECT") {
    throw new HttpError(400, "INVALID_DECISION", "decision must be ACCEPT or REJECT.");
  }

  const reason = readOptionalString(body, "reason");
  if (decision === "REJECT" && !reason) {
    throw new HttpError(400, "REJECTION_REASON_REQUIRED", "A rejection reason is required.");
  }

  return {
    decision,
    repairTypeId: readOptionalString(body, "repairTypeId"),
    reason,
  };
}

export function parseRequestStatus(value: unknown): MaintenanceRequestStatus | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string") {
    throw new HttpError(400, "INVALID_STATUS", "status must be a string.");
  }
  if (!Object.values(MaintenanceRequestStatus).includes(value as MaintenanceRequestStatus)) {
    throw new HttpError(400, "INVALID_STATUS", "status is not a valid maintenance request status.");
  }
  return value as MaintenanceRequestStatus;
}

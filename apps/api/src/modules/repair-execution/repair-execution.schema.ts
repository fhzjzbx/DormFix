import { HttpError } from "../../utils/http-error";

export interface StartRepairInput {
  workerEstimateMinutes?: number;
  startedAt?: Date;
  workDescription?: string;
}

export interface PauseRepairInput {
  endedAt?: Date;
  reason: string;
  workDescription?: string;
}

export interface ResumeRepairInput {
  startedAt?: Date;
  workDescription?: string;
}

export interface WaitForPartsInput {
  endedAt?: Date;
  reason: string;
  workDescription?: string;
}

export interface CompleteRepairInput {
  workerReportedMinutes?: number;
  version?: number;
  endedAt?: Date;
  workDescription: string;
  consumptions: Array<{
    partId: string;
    quantity: number;
  }>;
}

function readObject(value: unknown): Record<string, unknown> {
  if (value === undefined || value === null) return {};
  if (typeof value !== "object" || Array.isArray(value)) {
    throw new HttpError(400, "INVALID_BODY", "A JSON object is required.");
  }
  return value as Record<string, unknown>;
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

function requiredString(body: Record<string, unknown>, key: string) {
  const value = optionalString(body, key);
  if (!value) {
    throw new HttpError(400, "INVALID_FIELD", `${key} is required.`);
  }
  return value;
}

function optionalDate(body: Record<string, unknown>, key: string) {
  const value = body[key];
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string") {
    throw new HttpError(400, "INVALID_DATE", `${key} must be an ISO date string.`);
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new HttpError(400, "INVALID_DATE", `${key} is not a valid date.`);
  }
  return parsed;
}

function parseConsumptions(value: unknown): CompleteRepairInput["consumptions"] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    throw new HttpError(400, "INVALID_CONSUMPTIONS", "consumptions must be an array.");
  }

  return value.map((entry, index) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      throw new HttpError(400, "INVALID_CONSUMPTION", `consumptions[${index}] must be an object.`);
    }
    const item = entry as Record<string, unknown>;
    const partId = requiredString(item, "partId");
    const quantity = item.quantity;
    if (!Number.isInteger(quantity) || Number(quantity) <= 0) {
      throw new HttpError(
        400,
        "INVALID_CONSUMPTION_QUANTITY",
        `consumptions[${index}].quantity must be a positive integer.`,
      );
    }
    return { partId, quantity: Number(quantity) };
  });
}

function minutes(value: unknown) {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > 1440)
    throw new HttpError(400, "INVALID_DURATION", "工时请填写 1 至 1440 的整数分钟。");
  return value;
}
export function parseStartRepair(bodyValue: unknown): StartRepairInput {
  const body = readObject(bodyValue);
  return {
    workerEstimateMinutes: minutes(body.workerEstimateMinutes),
    startedAt: optionalDate(body, "startedAt"),
    workDescription: optionalString(body, "workDescription"),
  };
}

export function parsePauseRepair(bodyValue: unknown): PauseRepairInput {
  const body = readObject(bodyValue);
  return {
    endedAt: optionalDate(body, "endedAt"),
    reason: requiredString(body, "reason"),
    workDescription: optionalString(body, "workDescription"),
  };
}

export function parseResumeRepair(bodyValue: unknown): ResumeRepairInput {
  const body = readObject(bodyValue);
  return {
    startedAt: optionalDate(body, "startedAt"),
    workDescription: optionalString(body, "workDescription"),
  };
}

export function parseWaitForParts(bodyValue: unknown): WaitForPartsInput {
  const body = readObject(bodyValue);
  return {
    endedAt: optionalDate(body, "endedAt"),
    reason: requiredString(body, "reason"),
    workDescription: optionalString(body, "workDescription"),
  };
}

export function parseCompleteRepair(bodyValue: unknown): CompleteRepairInput {
  const body = readObject(bodyValue);
  return {
    endedAt: optionalDate(body, "endedAt"),
    workDescription: requiredString(body, "workDescription"),
    version: typeof body.version === "number" ? body.version : undefined,
    workerReportedMinutes: minutes(body.workerReportedMinutes),
    consumptions: parseConsumptions(body.consumptions),
  };
}

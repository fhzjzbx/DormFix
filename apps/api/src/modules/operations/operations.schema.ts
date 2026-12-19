import { HttpError } from "../../utils/http-error";

export interface OperationalThresholds {
  pendingVerificationMinutes: number;
  waitingPartsMinutes: number;
  missedScheduleGraceMinutes: number;
}

export interface OperationalScanInput extends OperationalThresholds {
  asOf: Date;
}

const defaults: OperationalThresholds = {
  pendingVerificationMinutes: 60,
  waitingPartsMinutes: 120,
  missedScheduleGraceMinutes: 30,
};

function readObject(value: unknown): Record<string, unknown> {
  if (value === undefined || value === null) return {};
  if (typeof value !== "object" || Array.isArray(value)) {
    throw new HttpError(400, "INVALID_BODY", "A JSON object is required.");
  }
  return value as Record<string, unknown>;
}

function parseMinutes(value: unknown, fallback: number, name: string) {
  if (value === undefined || value === null || value === "") return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 10080) {
    throw new HttpError(
      400,
      "INVALID_THRESHOLD",
      `${name} must be an integer from 0 to 10080 minutes.`,
    );
  }
  return parsed;
}

function parseAsOf(value: unknown) {
  if (value === undefined || value === null || value === "") return new Date();
  if (typeof value !== "string") {
    throw new HttpError(400, "INVALID_AS_OF", "asOf must be an ISO date-time string.");
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new HttpError(400, "INVALID_AS_OF", "asOf must be a valid ISO date-time string.");
  }
  return parsed;
}

export function parseOperationalScanInput(value: unknown): OperationalScanInput {
  const body = readObject(value);
  return {
    asOf: parseAsOf(body.asOf),
    pendingVerificationMinutes: parseMinutes(
      body.pendingVerificationMinutes,
      defaults.pendingVerificationMinutes,
      "pendingVerificationMinutes",
    ),
    waitingPartsMinutes: parseMinutes(
      body.waitingPartsMinutes,
      defaults.waitingPartsMinutes,
      "waitingPartsMinutes",
    ),
    missedScheduleGraceMinutes: parseMinutes(
      body.missedScheduleGraceMinutes,
      defaults.missedScheduleGraceMinutes,
      "missedScheduleGraceMinutes",
    ),
  };
}

export function defaultOperationalScanInput(): OperationalScanInput {
  return {
    asOf: new Date(),
    ...defaults,
  };
}

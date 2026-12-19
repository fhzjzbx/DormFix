import { VerificationResult } from "../../generated/prisma/client";
import { HttpError } from "../../utils/http-error";

export interface VerifyWorkOrderInput {
  result: VerificationResult;
  notes?: string;
  verifiedAt?: Date;
}

function readObject(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new HttpError(400, "INVALID_BODY", "Request body must be a JSON object.");
  }
  return value as Record<string, unknown>;
}

function optionalString(body: Record<string, unknown>, key: string) {
  const value = body[key];
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string") {
    throw new HttpError(400, "INVALID_STRING", `${key} must be a string.`);
  }
  return value.trim();
}

function optionalDate(body: Record<string, unknown>, key: string) {
  const raw = body[key];
  if (raw === undefined || raw === null || raw === "") return undefined;
  if (typeof raw !== "string") {
    throw new HttpError(400, "INVALID_DATE", `${key} must be an ISO date string.`);
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    throw new HttpError(400, "INVALID_DATE", `${key} is not a valid date.`);
  }
  return parsed;
}

export function parseVerification(bodyValue: unknown): VerifyWorkOrderInput {
  const body = readObject(bodyValue);
  const rawResult = body.result;
  if (rawResult !== VerificationResult.PASSED && rawResult !== VerificationResult.FAILED) {
    throw new HttpError(400, "INVALID_VERIFICATION_RESULT", "result must be PASSED or FAILED.");
  }

  const notes = optionalString(body, "notes");
  if (rawResult === VerificationResult.FAILED && !notes) {
    throw new HttpError(
      400,
      "FAILED_VERIFICATION_NOTES_REQUIRED",
      "A failed administrator verification must include notes describing the remaining issue.",
    );
  }

  return {
    result: rawResult,
    notes,
    verifiedAt: optionalDate(body, "verifiedAt"),
  };
}

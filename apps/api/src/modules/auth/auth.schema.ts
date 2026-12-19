import { HttpError } from "../../utils/http-error";

export interface LoginInput {
  email: string;
  password: string;
}

export interface RefreshInput {
  refreshToken: string;
}

function readObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new HttpError(400, "INVALID_BODY", "A JSON request body is required.");
  }
  return value as Record<string, unknown>;
}

function requiredString(body: Record<string, unknown>, key: string, maxLength: number): string {
  const value = body[key];
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new HttpError(400, "INVALID_FIELD", `${key} is required.`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw new HttpError(400, "INVALID_FIELD", `${key} is too long.`);
  }
  return trimmed;
}

export function parseLogin(bodyValue: unknown): LoginInput {
  const body = readObject(bodyValue);
  const email = requiredString(body, "email", 320).toLowerCase();
  const password = requiredString(body, "password", 256);

  if (!email.includes("@")) {
    throw new HttpError(400, "INVALID_EMAIL", "email must be a valid email address.");
  }

  return { email, password };
}

export function parseRefresh(bodyValue: unknown): RefreshInput {
  const body = readObject(bodyValue);
  return {
    refreshToken: requiredString(body, "refreshToken", 512),
  };
}

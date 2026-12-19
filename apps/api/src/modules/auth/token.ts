import { createHash, randomBytes } from "node:crypto";

const ACCESS_PREFIX = "dfx_a_";
const REFRESH_PREFIX = "dfx_r_";

export function createAccessToken(): string {
  return `${ACCESS_PREFIX}${randomBytes(32).toString("base64url")}`;
}

export function createRefreshToken(): string {
  return `${REFRESH_PREFIX}${randomBytes(48).toString("base64url")}`;
}

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function isAccessTokenShape(token: string): boolean {
  return token.startsWith(ACCESS_PREFIX) && token.length > ACCESS_PREFIX.length + 20;
}

export function isRefreshTokenShape(token: string): boolean {
  return token.startsWith(REFRESH_PREFIX) && token.length > REFRESH_PREFIX.length + 20;
}

import type { AuthSession } from "./types";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:3000/api";
const STORAGE_KEY = "dormfix.session.v1";

export class ApiError extends Error {
  status: number;
  code?: string;
  details?: unknown;

  constructor(status: number, message: string, code?: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return `${error.code ?? "ERROR"}：${error.message}`;
  if (error instanceof Error) return error.message;
  return "请求失败，请稍后重试。";
}

export function reportUiError(error: unknown): void {
  window.dispatchEvent(new CustomEvent("dormfix-ui-error", { detail: errorMessage(error) }));
}

export function loadStoredSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as AuthSession) : null;
  } catch {
    return null;
  }
}

export function storeSession(session: AuthSession | null) {
  if (session) localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  else localStorage.removeItem(STORAGE_KEY);
  window.dispatchEvent(new CustomEvent("dormfix-session-changed"));
}

async function parseResponse<T>(response: Response): Promise<T> {
  if (response.status === 204) return undefined as T;
  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    throw new ApiError(
      response.status,
      typeof payload.message === "string" ? payload.message : "DormFix API request failed.",
      typeof payload.error === "string" ? payload.error : undefined,
      payload.details,
    );
  }
  return payload as T;
}

async function refreshSession(current: AuthSession): Promise<AuthSession | null> {
  try {
    const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: current.refreshToken }),
    });
    const next = await parseResponse<AuthSession>(response);
    storeSession(next);
    return next;
  } catch {
    storeSession(null);
    return null;
  }
}

export async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
  allowRefresh = true,
): Promise<T> {
  const current = loadStoredSession();
  const headers = new Headers(init.headers);
  if (!headers.has("Content-Type") && init.body) headers.set("Content-Type", "application/json");
  if (current?.accessToken) headers.set("Authorization", `Bearer ${current.accessToken}`);

  const response = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });
  if (response.status === 401 && current?.refreshToken && allowRefresh) {
    const next = await refreshSession(current);
    if (next) return apiFetch<T>(path, init, false);
  }
  return parseResponse<T>(response);
}

export async function loginApi(email: string, password: string) {
  const response = await fetch(`${API_BASE_URL}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  return parseResponse<AuthSession>(response);
}

export async function logoutApi() {
  try {
    await apiFetch<void>("/auth/logout", { method: "POST" }, false);
  } finally {
    storeSession(null);
  }
}

export async function apiFetchBlob(path: string, allowRefresh = true): Promise<Blob> {
  const current = loadStoredSession();
  const headers = new Headers();
  if (current?.accessToken) headers.set("Authorization", `Bearer ${current.accessToken}`);
  const response = await fetch(`${API_BASE_URL}${path}`, { headers });
  if (response.status === 401 && current?.refreshToken && allowRefresh) {
    const next = await refreshSession(current);
    if (next) return apiFetchBlob(path, false);
  }
  if (!response.ok) {
    let message = "DormFix attachment request failed.";
    try {
      const payload = (await response.json()) as Record<string, unknown>;
      if (typeof payload.message === "string") message = payload.message;
    } catch {
      /* binary/non-json error */
    }
    throw new ApiError(response.status, message);
  }
  return response.blob();
}

import type { AuthSession } from "./types";

const configured = import.meta.env.VITE_API_BASE_URL;
const API_BASE_URL =
  !configured ||
  (/^https?:\/\/(localhost|127\.0\.0\.1):3000\/api\/?$/.test(configured) &&
    !["localhost", "127.0.0.1"].includes(location.hostname))
    ? "/api"
    : configured;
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

const errorLabels: Record<string, string> = {
  WORKER_NOT_AVAILABLE: "该维修人员在所选时段不可用，请更换时段或人员。",
  WORKER_SKILL_MISMATCH: "该人员缺少工单所需技能。",
  PARTS_NOT_READY_FOR_SCHEDULE: "请先备齐所需配件再派工。",
  WORK_ORDER_DISPATCH_CONFLICT: "工单已变更，请刷新后重新选择人员。",
  WORK_ORDER_VERSION_CONFLICT: "工单已被更新，请刷新后重试。",
  ATTACHMENT_LIMIT: "已达到附件数量上限，请查看报修详情。",
  ATTACHMENT_TOO_LARGE: "每张图片不能超过 5 MB。",
  ATTACHMENT_FILE_MISSING: "附件文件已丢失，请联系管理员。",
  INVENTORY_CHANGED: "库存已变动，请刷新后核对配件数量。",
  PART_CONSUMPTION_EXCEEDS_RESERVATION: "配件用量超过已预留数量。",
  WORK_ORDER_NOT_STARTABLE: "当前任务无法开工，请检查派工和排期。",
  WORK_ORDER_NOT_AWAITING_VERIFICATION: "该工单当前不处于待验收状态。",
  REQUEST_ACCESS_EXPIRED: "住宿关系已变更，无法查看该报修。",
  OCCUPANCY_REQUIRED: "未找到有效入住信息，请联系宿舍管理员。",
  INVALID_CREDENTIALS: "邮箱或密码不正确。",
  INVALID_PREFERRED_TIME: "预约结束时间必须晚于开始时间。",
  INVALID_EMAIL: "请输入有效的邮箱地址。",
  WORK_ORDER_NOT_ASSIGNED_TO_WORKER: "当前账号没有权限查看这条维修工单。",
  REPAIR_PLAN_REQUIRED: "请先创建维修计划。",
  NO_ACTIVE_WORKERS: "暂无可用的维修人员。",
  REQUEST_REPAIR_TYPE_REQUIRED: "请选择具体维修类型。",
  ACTIVE_OCCUPANCY_NOT_FOUND: "未找到有效入住记录。",
  REPAIR_SESSION_ALREADY_OPEN: "维修已开始，请勿重复操作。",
  NO_ACTIVE_REPAIR_SESSION: "当前没有正在进行的维修。",
};
export function errorMessage(error: unknown): string {
  if (error instanceof Error && /[一-鿿]/.test(error.message)) return error.message;
  if (error instanceof ApiError) {
    if (error.code && Object.hasOwn(errorLabels, error.code)) return errorLabels[error.code]!;
    switch (error.status) {
      case 400:
      case 422:
        return "请检查填写的内容后重试。";
      case 401:
        return "登录已失效，请重新登录。";
      case 403:
        return "当前账号无权执行此操作。";
      case 404:
        return "找不到相关记录。";
      case 409:
        return "当前状态不允许此操作，请刷新后重试。";
      case 429:
        return "操作过于频繁，请稍后重试。";
      case 413:
        return "上传的文件过大。";
    }
  }
  if (error instanceof TypeError) return "请求失败，请检查网络连接后重试。";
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

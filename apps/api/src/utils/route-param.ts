import { HttpError } from "./http-error";

export type RouteParamValue = string | string[] | undefined;

/**
 * Express 5 + TypeScript 7 may expose route params as
 * string | string[] | undefined. Business services should only receive
 * one validated string identifier, so controllers normalize params here.
 */
export function requireRouteParam(value: RouteParamValue, name: string): string {
  if (typeof value === "string" && value.trim().length > 0) {
    return value;
  }

  if (Array.isArray(value)) {
    const first = value[0];
    if (typeof first === "string" && first.trim().length > 0) {
      return first;
    }
  }

  throw new HttpError(400, "INVALID_ROUTE_PARAM", `Route parameter "${name}" is required.`);
}

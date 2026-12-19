import { HttpError } from "../../utils/http-error";

export interface NaviResolveInput {
  question: string;
  currentRoute?: string;
}

function objectBody(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new HttpError(400, "INVALID_BODY", "A JSON object is required.");
  }
  return value as Record<string, unknown>;
}

export function parseNaviResolveInput(value: unknown): NaviResolveInput {
  const body = objectBody(value);
  if (typeof body.question !== "string") {
    throw new HttpError(400, "NAVI_QUESTION_REQUIRED", "question must be a string.");
  }

  const question = body.question.trim();
  if (question.length < 1 || question.length > 500) {
    throw new HttpError(400, "INVALID_NAVI_QUESTION", "question must contain 1 to 500 characters.");
  }

  let currentRoute: string | undefined;
  if (body.currentRoute !== undefined && body.currentRoute !== null) {
    if (typeof body.currentRoute !== "string" || body.currentRoute.length > 200) {
      throw new HttpError(
        400,
        "INVALID_CURRENT_ROUTE",
        "currentRoute must be a string up to 200 characters.",
      );
    }
    currentRoute = body.currentRoute.trim() || undefined;
  }

  return { question, currentRoute };
}

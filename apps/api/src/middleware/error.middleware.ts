import type { ErrorRequestHandler } from "express";
import { HttpError } from "../utils/http-error";

export const errorMiddleware: ErrorRequestHandler = (error, _request, response, _next) => {
  if (error instanceof HttpError) {
    response.status(error.statusCode).json({
      error: error.code,
      message: error.message,
      details: error.details ?? null,
    });
    return;
  }

  console.error("[DormFix API] unexpected error", error);
  response.status(500).json({
    error: "INTERNAL_SERVER_ERROR",
    message: "DormFix could not complete the request.",
  });
};

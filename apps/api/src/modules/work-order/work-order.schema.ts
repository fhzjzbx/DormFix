import { Priority } from "../../generated/prisma/client";
import { HttpError } from "../../utils/http-error";
import type { RequestedPartRequirement } from "../repair-planning/repair-planning.service";

export interface CreateWorkOrderInput {
  requestIds: string[];
  priority: Priority;
  title?: string;
  description?: string;
  planNotes?: string;
  parts: RequestedPartRequirement[];
}

function readObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new HttpError(400, "INVALID_BODY", "A JSON request body is required.");
  }
  return value as Record<string, unknown>;
}

function optionalString(body: Record<string, unknown>, key: string) {
  const value = body[key];
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string") {
    throw new HttpError(400, "INVALID_FIELD", `${key} must be a string.`);
  }
  return value.trim();
}

function parseParts(value: unknown): RequestedPartRequirement[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    throw new HttpError(400, "INVALID_PARTS", "parts must be an array.");
  }

  const parsed = value.map((item, index) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new HttpError(400, "INVALID_PART", `parts[${index}] must be an object.`);
    }
    const part = item as Record<string, unknown>;
    const partId = part.partId;
    const quantityRequired = part.quantityRequired;

    if (typeof partId !== "string" || partId.trim().length === 0) {
      throw new HttpError(400, "INVALID_PART", `parts[${index}].partId is required.`);
    }
    if (
      typeof quantityRequired !== "number" ||
      !Number.isInteger(quantityRequired) ||
      quantityRequired <= 0
    ) {
      throw new HttpError(
        400,
        "INVALID_PART_QUANTITY",
        `parts[${index}].quantityRequired must be a positive integer.`,
      );
    }

    return {
      partId: partId.trim(),
      quantityRequired,
      required: part.required === undefined ? true : Boolean(part.required),
      notes: typeof part.notes === "string" && part.notes.trim() ? part.notes.trim() : undefined,
    };
  });

  const uniqueIds = new Set(parsed.map((part) => part.partId));
  if (uniqueIds.size !== parsed.length) {
    throw new HttpError(400, "DUPLICATE_PART", "Each part may appear only once in a repair plan.");
  }

  return parsed;
}

export function parseCreateWorkOrder(bodyValue: unknown): CreateWorkOrderInput {
  const body = readObject(bodyValue);
  const rawRequestIds = body.requestIds;

  if (!Array.isArray(rawRequestIds) || rawRequestIds.length === 0) {
    throw new HttpError(
      400,
      "REQUEST_IDS_REQUIRED",
      "requestIds must contain at least one request ID.",
    );
  }

  const requestIds = rawRequestIds.map((value, index) => {
    if (typeof value !== "string" || value.trim().length === 0) {
      throw new HttpError(400, "INVALID_REQUEST_ID", `requestIds[${index}] must be a string.`);
    }
    return value.trim();
  });

  const uniqueRequestIds = [...new Set(requestIds)];
  if (uniqueRequestIds.length !== requestIds.length) {
    throw new HttpError(400, "DUPLICATE_REQUEST_ID", "requestIds must not contain duplicates.");
  }

  const rawPriority = body.priority;
  if (
    typeof rawPriority !== "string" ||
    !Object.values(Priority).includes(rawPriority as Priority)
  ) {
    throw new HttpError(400, "INVALID_PRIORITY", "priority is required and must be valid.");
  }

  return {
    requestIds: uniqueRequestIds,
    priority: rawPriority as Priority,
    title: optionalString(body, "title"),
    description: optionalString(body, "description"),
    planNotes: optionalString(body, "planNotes"),
    parts: parseParts(body.parts),
  };
}

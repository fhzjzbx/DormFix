import type { Request, Response } from "express";
import { getActor } from "../../types/auth";
import { requireRouteParam } from "../../utils/route-param";
import { HttpError } from "../../utils/http-error";
import { replaceWorkOrderParts, type RequestedPartRequirement } from "./repair-planning.service";

function parseParts(body: unknown): RequestedPartRequirement[] {
  if (!body || typeof body !== "object")
    throw new HttpError(400, "INVALID_BODY", "Repair plan body is required.");
  const raw = (body as Record<string, unknown>).parts;
  if (!Array.isArray(raw)) throw new HttpError(400, "PARTS_REQUIRED", "parts must be an array.");
  return raw.map((entry) => {
    if (!entry || typeof entry !== "object")
      throw new HttpError(400, "INVALID_PART", "Each part requirement must be an object.");
    const item = entry as Record<string, unknown>;
    return {
      partId: typeof item.partId === "string" ? item.partId : "",
      quantityRequired: Number(item.quantityRequired),
      required: item.required !== false,
      notes: typeof item.notes === "string" ? item.notes : undefined,
    };
  });
}

export async function replaceWorkOrderPartsController(request: Request, response: Response) {
  const actor = getActor(request);
  const workOrderId = requireRouteParam(request.params.id, "id");
  response.json(await replaceWorkOrderParts(actor, workOrderId, parseParts(request.body)));
}

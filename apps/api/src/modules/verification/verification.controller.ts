import type { Request, Response } from "express";
import { getActor } from "../../types/auth";
import { requireRouteParam } from "../../utils/route-param";
import { parseVerification } from "./verification.schema";
import { getVerificationDetail, verifyWorkOrder } from "./verification.service";

export async function verificationDetailController(request: Request, response: Response) {
  const workOrderId = requireRouteParam(request.params.id, "id");
  const workOrder = await getVerificationDetail(workOrderId);
  response.json({ workOrder });
}

export async function verifyWorkOrderController(request: Request, response: Response) {
  const actor = getActor(request);
  const workOrderId = requireRouteParam(request.params.id, "id");
  const input = parseVerification(request.body);
  const result = await verifyWorkOrder(actor, workOrderId, input);
  response.status(201).json(result);
}

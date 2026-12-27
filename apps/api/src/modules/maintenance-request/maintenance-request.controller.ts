import type { Request, Response } from "express";
import { getActor } from "../../types/auth";
import { requireRouteParam } from "../../utils/route-param";
import {
  createMaintenanceRequest,
  getAdminMaintenanceRequests,
  getMyMaintenanceRequests,
  cancelRequest,
  getMyMaintenanceRequestDetail,
  getStudentDuplicateCandidates,
  reviewMaintenanceRequest,
} from "./maintenance-request.service";
import {
  parseCreateMaintenanceRequest,
  parseRequestStatus,
  parseReviewMaintenanceRequest,
} from "./maintenance-request.schema";

export async function createMaintenanceRequestController(request: Request, response: Response) {
  const actor = getActor(request);
  const input = parseCreateMaintenanceRequest(request.body);
  const result = await createMaintenanceRequest(actor, input);
  response.status(201).json({ request: result });
}

export async function myMaintenanceRequestsController(request: Request, response: Response) {
  const actor = getActor(request);
  const requests = await getMyMaintenanceRequests(actor);
  response.json({ requests });
}

export async function cancelRequestController(request: Request, response: Response) {
  await cancelRequest(getActor(request), requireRouteParam(request.params.id, "id"));
  response.status(204).end();
}
export async function maintenanceRequestDetailController(request: Request, response: Response) {
  const actor = getActor(request);
  const requestId = requireRouteParam(request.params.id, "id");
  response.json({ request: await getMyMaintenanceRequestDetail(actor, requestId) });
}

export async function adminMaintenanceRequestsController(request: Request, response: Response) {
  const status = parseRequestStatus(request.query.status);
  const requests = await getAdminMaintenanceRequests(status);
  response.json({ requests });
}

export async function reviewMaintenanceRequestController(request: Request, response: Response) {
  const actor = getActor(request);
  const requestId = requireRouteParam(request.params.id, "id");
  const input = parseReviewMaintenanceRequest(request.body);
  const result = await reviewMaintenanceRequest(actor, requestId, input);
  response.json({ request: result });
}

export async function duplicateCandidatesController(request: Request, response: Response) {
  const actor = getActor(request);
  const publicAreaId =
    typeof request.query.publicAreaId === "string" ? request.query.publicAreaId : "";
  const repairTypeId =
    typeof request.query.repairTypeId === "string" ? request.query.repairTypeId : "";
  if (!publicAreaId || !repairTypeId) {
    response.status(400).json({
      error: "DUPLICATE_QUERY_REQUIRED",
      message: "publicAreaId and repairTypeId are required.",
    });
    return;
  }
  response.json({
    candidates: await getStudentDuplicateCandidates(actor, publicAreaId, repairTypeId),
  });
}

import type { Request, Response } from "express";
import { getActor } from "../../types/auth";
import { requireRouteParam } from "../../utils/route-param";
import { parseAssignWorkOrder, parseGenerateDispatchRecommendation } from "./dispatch.schema";
import {
  directRoster,
  assignAndScheduleWorkOrder,
  generateDispatchRecommendations,
  getLatestDispatchRecommendation,
  getWorkerTasks,
} from "./dispatch.service";

export async function rosterController(req: Request, res: Response) {
  res.json({
    workers: await directRoster(
      requireRouteParam(req.params.id, "id"),
      parseGenerateDispatchRecommendation(req.body),
    ),
  });
}
export async function generateDispatchRecommendationsController(
  request: Request,
  response: Response,
) {
  const actor = getActor(request);
  const workOrderId = requireRouteParam(request.params.id, "id");
  const input = parseGenerateDispatchRecommendation(request.body);
  const result = await generateDispatchRecommendations(actor, workOrderId, input);
  response.status(201).json(result);
}

export async function assignWorkOrderController(request: Request, response: Response) {
  const actor = getActor(request);
  const workOrderId = requireRouteParam(request.params.id, "id");
  const input = parseAssignWorkOrder(request.body);
  const workOrder = await assignAndScheduleWorkOrder(actor, workOrderId, input);
  response.status(201).json({ workOrder });
}

export async function latestDispatchRecommendationController(request: Request, response: Response) {
  const workOrderId = requireRouteParam(request.params.id, "id");
  const run = await getLatestDispatchRecommendation(workOrderId);
  response.json({ run });
}

export async function workerTasksController(request: Request, response: Response) {
  const actor = getActor(request);
  const includeCompleted = request.query.includeCompleted === "true";
  const tasks = await getWorkerTasks(actor, includeCompleted);
  response.json({ tasks });
}

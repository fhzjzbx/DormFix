import type { Request, Response } from "express";
import { getActor } from "../../types/auth";
import { requireRouteParam } from "../../utils/route-param";
import {
  parseCompleteRepair,
  parsePauseRepair,
  parseResumeRepair,
  parseStartRepair,
  parseWaitForParts,
} from "./repair-execution.schema";
import {
  completeRepair,
  getWorkerExecutionDetail,
  pauseRepair,
  resumeRepair,
  startRepair,
  waitForParts,
} from "./repair-execution.service";

export async function workerExecutionDetailController(request: Request, response: Response) {
  const actor = getActor(request);
  const workOrderId = requireRouteParam(request.params.id, "id");
  const workOrder = await getWorkerExecutionDetail(actor, workOrderId);
  response.json({ workOrder });
}

export async function startRepairController(request: Request, response: Response) {
  const actor = getActor(request);
  const workOrderId = requireRouteParam(request.params.id, "id");
  const input = parseStartRepair(request.body);
  const workOrder = await startRepair(actor, workOrderId, input);
  response.status(201).json({ workOrder });
}

export async function pauseRepairController(request: Request, response: Response) {
  const actor = getActor(request);
  const workOrderId = requireRouteParam(request.params.id, "id");
  const input = parsePauseRepair(request.body);
  const workOrder = await pauseRepair(actor, workOrderId, input);
  response.json({ workOrder });
}

export async function resumeRepairController(request: Request, response: Response) {
  const actor = getActor(request);
  const workOrderId = requireRouteParam(request.params.id, "id");
  const input = parseResumeRepair(request.body);
  const workOrder = await resumeRepair(actor, workOrderId, input);
  response.status(201).json({ workOrder });
}

export async function waitForPartsController(request: Request, response: Response) {
  const actor = getActor(request);
  const workOrderId = requireRouteParam(request.params.id, "id");
  const input = parseWaitForParts(request.body);
  const workOrder = await waitForParts(actor, workOrderId, input);
  response.json({ workOrder });
}

export async function completeRepairController(request: Request, response: Response) {
  const actor = getActor(request);
  const workOrderId = requireRouteParam(request.params.id, "id");
  const input = parseCompleteRepair(request.body);
  const workOrder = await completeRepair(actor, workOrderId, input);
  response.json({ workOrder });
}

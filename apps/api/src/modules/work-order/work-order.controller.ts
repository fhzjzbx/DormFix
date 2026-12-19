import type { Request, Response } from "express";
import { getActor } from "../../types/auth";
import { requireRouteParam } from "../../utils/route-param";
import { parseCreateWorkOrder } from "./work-order.schema";
import {
  createWorkOrderFromRequests,
  getAdminWorkOrderDetail,
  getAdminWorkOrders,
} from "./work-order.service";

export async function createWorkOrderController(request: Request, response: Response) {
  const actor = getActor(request);
  const input = parseCreateWorkOrder(request.body);
  const workOrder = await createWorkOrderFromRequests(actor, input);
  response.status(201).json({ workOrder });
}

export async function workOrdersListController(_request: Request, response: Response) {
  response.json({ workOrders: await getAdminWorkOrders() });
}

export async function workOrderDetailController(request: Request, response: Response) {
  const workOrderId = requireRouteParam(request.params.id, "id");
  const workOrder = await getAdminWorkOrderDetail(workOrderId);
  response.json({ workOrder });
}

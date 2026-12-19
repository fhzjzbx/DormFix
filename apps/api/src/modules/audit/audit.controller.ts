import type { Request, Response } from "express";
import { requireRouteParam } from "../../utils/route-param";
import { parseAuditQuery } from "./audit.schema";
import { getAuditEvent, listAuditEvents } from "./audit.service";

export async function listAuditEventsController(request: Request, response: Response) {
  response.json(await listAuditEvents(parseAuditQuery(request.query as Record<string, unknown>)));
}

export async function auditEventDetailController(request: Request, response: Response) {
  const auditEventId = requireRouteParam(request.params.auditEventId, "auditEventId");
  response.json({ event: await getAuditEvent(auditEventId) });
}

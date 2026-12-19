import type { Request, Response } from "express";
import { getActor } from "../../types/auth";
import { requireRouteParam } from "../../utils/route-param";
import { parseRunSyncInput } from "./integration.schema";
import {
  getIntegrationOverview,
  getSyncJob,
  listSyncJobs,
  parseExternalSystem,
  runIntegrationSync,
} from "./integration.service";

export async function runIntegrationSyncController(request: Request, response: Response) {
  const actor = getActor(request);
  const system = parseExternalSystem(requireRouteParam(request.params.system, "system"));
  const input = parseRunSyncInput(request.body);
  const job = await runIntegrationSync(actor, system, input.syncType);
  response.status(201).json({ job });
}

export async function listSyncJobsController(_request: Request, response: Response) {
  response.json({ jobs: await listSyncJobs() });
}

export async function syncJobDetailController(request: Request, response: Response) {
  const jobId = requireRouteParam(request.params.jobId, "jobId");
  response.json({ job: await getSyncJob(jobId) });
}

export async function integrationOverviewController(_request: Request, response: Response) {
  response.json({ overview: await getIntegrationOverview() });
}

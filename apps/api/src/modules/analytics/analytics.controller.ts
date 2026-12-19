import type { Request, Response } from "express";
import { getAnalyticsSummary } from "./analytics.service";
export async function analyticsSummaryController(_request: Request, response: Response) {
  response.json({ summary: await getAnalyticsSummary() });
}

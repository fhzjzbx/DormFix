import type { Request, Response } from "express";
import { getActor } from "../../types/auth";
import { defaultOperationalScanInput, parseOperationalScanInput } from "./operations.schema";
import { collectOperationalIssues, scanOperationalExceptions } from "./operations.service";

export async function operationalExceptionsController(_request: Request, response: Response) {
  const input = defaultOperationalScanInput();
  response.json({
    asOf: input.asOf,
    issues: await collectOperationalIssues(input),
  });
}

export async function scanOperationalExceptionsController(request: Request, response: Response) {
  const result = await scanOperationalExceptions(
    getActor(request),
    parseOperationalScanInput(request.body),
  );
  response.status(201).json(result);
}

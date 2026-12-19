import type { Request, Response } from "express";
import { getActor } from "../../types/auth";
import { parseNaviResolveInput } from "./navi.schema";
import { listNaviCapabilities, resolveNaviQuestion } from "./navi.service";

export async function resolveNaviController(request: Request, response: Response) {
  const result = await resolveNaviQuestion(getActor(request), parseNaviResolveInput(request.body));
  response.json(result);
}

export async function naviCapabilitiesController(request: Request, response: Response) {
  response.json(listNaviCapabilities(getActor(request)));
}

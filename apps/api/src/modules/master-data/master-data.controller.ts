import type { Request, Response } from "express";
import { getActor } from "../../types/auth";
import { getAdminPartsCatalog, getStudentFormContext } from "./master-data.service";

export async function studentFormContextController(request: Request, response: Response) {
  const actor = getActor(request);
  const data = await getStudentFormContext(actor.id);
  response.json(data);
}

export async function adminPartsCatalogController(_request: Request, response: Response) {
  const data = await getAdminPartsCatalog();
  response.json({ parts: data });
}

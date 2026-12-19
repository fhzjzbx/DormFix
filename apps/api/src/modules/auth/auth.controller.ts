import type { Request, Response } from "express";
import { getActor } from "../../types/auth";
import { parseLogin, parseRefresh } from "./auth.schema";
import { currentUser, login, logout, logoutAll, refreshSession } from "./auth.service";

function clientContext(request: Request) {
  const userAgent = request.headers["user-agent"];
  return {
    userAgent: typeof userAgent === "string" ? userAgent.slice(0, 500) : undefined,
    ipAddress: request.ip?.slice(0, 100),
  };
}

export async function loginController(request: Request, response: Response) {
  const result = await login(parseLogin(request.body), clientContext(request));
  response.status(200).json(result);
}

export async function refreshController(request: Request, response: Response) {
  const input = parseRefresh(request.body);
  const result = await refreshSession(input.refreshToken, clientContext(request));
  response.status(200).json(result);
}

export async function meController(request: Request, response: Response) {
  response.json(await currentUser(getActor(request)));
}

export async function logoutController(request: Request, response: Response) {
  await logout(getActor(request));
  response.status(204).send();
}

export async function logoutAllController(request: Request, response: Response) {
  response.json(await logoutAll(getActor(request)));
}

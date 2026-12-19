import { Router } from "express";
import { checkDatabaseConnection } from "../config/database";

export const healthRouter = Router();

healthRouter.get("/", async (_request, response) => {
  const database = await checkDatabaseConnection();
  const status = database.status === "connected" ? "ok" : "degraded";

  response.status(status === "ok" ? 200 : 503).json({
    status,
    service: "dormfix-api",
    version: "0.1.0",
    timestamp: new Date().toISOString(),
    database,
  });
});

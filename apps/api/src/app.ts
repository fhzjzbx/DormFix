import cors from "cors";
import express from "express";
import { env } from "./config/env";
import { errorMiddleware } from "./middleware/error.middleware";
import { authRouter } from "./modules/auth/auth.routes";
import { workerTaskRouter } from "./modules/dispatch/dispatch.routes";
import { integrationRouter } from "./modules/integration/integration.routes";
import { masterDataRouter } from "./modules/master-data/master-data.routes";
import { notificationRouter } from "./modules/notification/notification.routes";
import { auditRouter } from "./modules/audit/audit.routes";
import { inventoryRouter } from "./modules/inventory";
import { operationsRouter } from "./modules/operations/operations.routes";
import { naviRouter } from "./modules/navi/navi.routes";
import { attachmentRouter } from "./modules/attachment/attachment.routes";
import { analyticsRouter } from "./modules/analytics/analytics.routes";
import {
  adminMaintenanceRequestRouter,
  studentMaintenanceRequestRouter,
} from "./modules/maintenance-request/maintenance-request.routes";
import { adminWorkOrderRouter } from "./modules/work-order/work-order.routes";
import { healthRouter } from "./routes/health.route";

export const app = express();

app.disable("x-powered-by");
app.use(
  cors({
    origin: env.webOrigin,
    credentials: false,
    allowedHeaders: ["Authorization", "Content-Type"],
  }),
);
// Base64 expands each image by roughly one third. Allow space for JSON metadata.
app.use(
  "/api/attachments",
  express.json({ limit: 4 * Math.ceil(env.attachmentMaxBytes / 3) + 65536 }),
);
app.use(express.json({ limit: "8mb" }));

app.get("/", (_request, response) => {
  response.json({
    name: "DormFix API",
    version: "1.3.0",
    stage: "Step 13 - Final Acceptance & Delivery",
    health: "/api/health",
  });
});

app.use("/api/inventory", inventoryRouter);
app.use("/api/health", healthRouter);
app.use("/api/auth", authRouter);
app.use("/api/navi", naviRouter);
app.use("/api/attachments", attachmentRouter);
app.use("/api/notifications", notificationRouter);
app.use("/api/admin/audit-events", auditRouter);
app.use("/api/admin/analytics", analyticsRouter);
app.use("/api/admin/operations", operationsRouter);
app.use("/api/reference", masterDataRouter);
app.use("/api/admin/integrations", integrationRouter);
app.use("/api/requests", studentMaintenanceRequestRouter);
app.use("/api/admin/requests", adminMaintenanceRequestRouter);
app.use("/api/admin/work-orders", adminWorkOrderRouter);
app.use("/api/worker/tasks", workerTaskRouter);

app.use((_request, response) => {
  response.status(404).json({
    error: "NOT_FOUND",
    message: "The requested DormFix API route does not exist.",
  });
});

app.use(errorMiddleware);

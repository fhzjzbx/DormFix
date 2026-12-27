CREATE TABLE "PartRequest" (
"id" TEXT PRIMARY KEY, "workOrderId" TEXT NOT NULL REFERENCES "WorkOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
"requesterId" TEXT NOT NULL, "partId" TEXT, "name" TEXT NOT NULL, "unit" TEXT NOT NULL,
"quantity" INTEGER NOT NULL CHECK ("quantity">0), "reason" TEXT NOT NULL,
"status" TEXT NOT NULL DEFAULT 'PENDING' CHECK ("status" IN ('PENDING','APPROVED','REJECTED')),
"reviewerId" TEXT, "decision" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "reviewedAt" TIMESTAMP(3)
);
CREATE INDEX "PartRequest_workOrderId_status_idx" ON "PartRequest"("workOrderId","status");

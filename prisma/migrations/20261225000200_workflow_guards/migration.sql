BEGIN;
CREATE UNIQUE INDEX "one_active_request_link" ON "RequestWorkOrder" ("requestId") WHERE active;
CREATE UNIQUE INDEX "one_open_record" ON "RepairRecord" ("workOrderId") WHERE "endedAt" IS NULL;
ALTER TABLE "PartRequest" DROP CONSTRAINT "PartRequest_status_check", ADD CONSTRAINT "PartRequest_status_check" CHECK ("status" IN ('PENDING','APPROVED','REJECTED','WITHDRAWN'));
COMMIT;

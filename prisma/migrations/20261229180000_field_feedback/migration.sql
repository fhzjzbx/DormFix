ALTER TABLE "WorkOrder" ADD COLUMN "workerEstimateMinutes" INTEGER CHECK ("workerEstimateMinutes" BETWEEN 1 AND 1440), ADD COLUMN "workerReportedMinutes" INTEGER CHECK ("workerReportedMinutes" BETWEEN 1 AND 1440);
ALTER TABLE "RepairTimeProfileUpdate" ADD COLUMN "learningMinutes" INTEGER;

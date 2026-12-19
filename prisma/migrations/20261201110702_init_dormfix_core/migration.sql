-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('STUDENT', 'HOUSING_ADMIN', 'MAINTENANCE_WORKER', 'SYSTEM_ADMIN');

-- CreateEnum
CREATE TYPE "AccountStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "ExternalSystem" AS ENUM ('HOUSING', 'STAFF', 'INVENTORY', 'CALENDAR');

-- CreateEnum
CREATE TYPE "ExternalEntityType" AS ENUM ('USER', 'DORMITORY', 'FLOOR', 'ROOM', 'PUBLIC_AREA', 'OCCUPANCY', 'WORKER', 'PART');

-- CreateEnum
CREATE TYPE "SyncType" AS ENUM ('FULL', 'INCREMENTAL');

-- CreateEnum
CREATE TYPE "SyncStatus" AS ENUM ('PENDING', 'RUNNING', 'SUCCEEDED', 'PARTIALLY_SUCCEEDED', 'FAILED');

-- CreateEnum
CREATE TYPE "SyncAction" AS ENUM ('CREATED', 'UPDATED', 'SKIPPED', 'CONFLICT', 'FAILED');

-- CreateEnum
CREATE TYPE "MaintenanceRequestStatus" AS ENUM ('SUBMITTED', 'UNDER_REVIEW', 'ACCEPTED', 'REJECTED', 'LINKED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "Priority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'EMERGENCY');

-- CreateEnum
CREATE TYPE "WorkOrderStatus" AS ENUM ('CREATED', 'ASSIGNED', 'SCHEDULED', 'IN_PROGRESS', 'WAITING_FOR_PARTS', 'COMPLETED', 'PENDING_VERIFICATION', 'CLOSED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "AssignmentStatus" AS ENUM ('ACTIVE', 'REASSIGNED', 'CANCELLED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "AvailabilityStatus" AS ENUM ('AVAILABLE', 'UNAVAILABLE', 'LEAVE');

-- CreateEnum
CREATE TYPE "ReservationStatus" AS ENUM ('RESERVED', 'RELEASED', 'CONSUMED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "RepairRecordResult" AS ENUM ('WORK_COMPLETED', 'PAUSED', 'WAITING_FOR_PARTS', 'FAILED');

-- CreateEnum
CREATE TYPE "VerificationResult" AS ENUM ('PASSED', 'FAILED');

-- CreateEnum
CREATE TYPE "AttachmentKind" AS ENUM ('REQUEST_EVIDENCE', 'REPAIR_BEFORE', 'REPAIR_AFTER', 'VERIFICATION', 'OTHER');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('REQUEST_UPDATE', 'ASSIGNMENT', 'SCHEDULE', 'REPAIR_UPDATE', 'VERIFICATION', 'SYSTEM');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "role" "UserRole" NOT NULL,
    "status" "AccountStatus" NOT NULL DEFAULT 'ACTIVE',
    "studentNumber" TEXT,
    "phone" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Dormitory" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Dormitory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Floor" (
    "id" TEXT NOT NULL,
    "dormitoryId" TEXT NOT NULL,
    "floorNumber" INTEGER NOT NULL,
    "label" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Floor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Room" (
    "id" TEXT NOT NULL,
    "floorId" TEXT NOT NULL,
    "roomNumber" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL DEFAULT 4,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Room_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PublicArea" (
    "id" TEXT NOT NULL,
    "dormitoryId" TEXT NOT NULL,
    "floorId" TEXT,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PublicArea_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Occupancy" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Occupancy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExternalEntityMapping" (
    "id" TEXT NOT NULL,
    "externalSystem" "ExternalSystem" NOT NULL,
    "entityType" "ExternalEntityType" NOT NULL,
    "externalKey" TEXT NOT NULL,
    "internalId" TEXT NOT NULL,
    "userId" TEXT,
    "metadata" JSONB,
    "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExternalEntityMapping_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SyncJob" (
    "id" TEXT NOT NULL,
    "externalSystem" "ExternalSystem" NOT NULL,
    "syncType" "SyncType" NOT NULL,
    "status" "SyncStatus" NOT NULL DEFAULT 'PENDING',
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "processedCount" INTEGER NOT NULL DEFAULT 0,
    "successCount" INTEGER NOT NULL DEFAULT 0,
    "failureCount" INTEGER NOT NULL DEFAULT 0,
    "summary" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SyncJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SyncLog" (
    "id" TEXT NOT NULL,
    "syncJobId" TEXT NOT NULL,
    "entityType" "ExternalEntityType" NOT NULL,
    "externalKey" TEXT,
    "action" "SyncAction" NOT NULL,
    "message" TEXT,
    "payload" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SyncLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MaintenanceRequest" (
    "id" TEXT NOT NULL,
    "requestNo" TEXT NOT NULL,
    "requesterId" TEXT NOT NULL,
    "roomId" TEXT,
    "publicAreaId" TEXT,
    "categoryId" TEXT NOT NULL,
    "repairTypeId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "reportedUrgency" "Priority" NOT NULL DEFAULT 'MEDIUM',
    "status" "MaintenanceRequestStatus" NOT NULL DEFAULT 'SUBMITTED',
    "preferredStartAt" TIMESTAMP(3),
    "preferredEndAt" TIMESTAMP(3),
    "reviewerId" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "rejectionReason" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MaintenanceRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RequestStatusHistory" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "fromStatus" "MaintenanceRequestStatus",
    "toStatus" "MaintenanceRequestStatus" NOT NULL,
    "changedById" TEXT,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RequestStatusHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkOrder" (
    "id" TEXT NOT NULL,
    "workOrderNo" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "roomId" TEXT,
    "publicAreaId" TEXT,
    "repairTypeId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "priority" "Priority" NOT NULL DEFAULT 'MEDIUM',
    "status" "WorkOrderStatus" NOT NULL DEFAULT 'CREATED',
    "estimatedDurationMinutes" INTEGER NOT NULL,
    "scheduledDurationMinutes" INTEGER,
    "actualRepairDurationMinutes" INTEGER,
    "estimatedResolutionAt" TIMESTAMP(3),
    "targetCompletionAt" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "closedAt" TIMESTAMP(3),

    CONSTRAINT "WorkOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RequestWorkOrder" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "workOrderId" TEXT NOT NULL,
    "linkedById" TEXT NOT NULL,
    "reason" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "linkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "unlinkedAt" TIMESTAMP(3),

    CONSTRAINT "RequestWorkOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RepairPlan" (
    "id" TEXT NOT NULL,
    "workOrderId" TEXT NOT NULL,
    "plannedById" TEXT NOT NULL,
    "scheduledStartAt" TIMESTAMP(3),
    "scheduledEndAt" TIMESTAMP(3),
    "partsReady" BOOLEAN NOT NULL DEFAULT false,
    "skillsReady" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RepairPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RepairCategory" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RepairCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RepairType" (
    "id" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "defaultPriority" "Priority" NOT NULL DEFAULT 'MEDIUM',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RepairType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Skill" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Skill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RepairTypeSkill" (
    "id" TEXT NOT NULL,
    "repairTypeId" TEXT NOT NULL,
    "skillId" TEXT NOT NULL,
    "required" BOOLEAN NOT NULL DEFAULT true,
    "weight" INTEGER NOT NULL DEFAULT 100,

    CONSTRAINT "RepairTypeSkill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MaintenanceWorkerProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "externalStaffId" TEXT,
    "homeDormitoryId" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "maxDailyMinutes" INTEGER NOT NULL DEFAULT 480,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MaintenanceWorkerProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkerSkill" (
    "id" TEXT NOT NULL,
    "workerProfileId" TEXT NOT NULL,
    "skillId" TEXT NOT NULL,
    "proficiency" INTEGER NOT NULL DEFAULT 1,
    "certified" BOOLEAN NOT NULL DEFAULT false,
    "validUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkerSkill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkerAvailability" (
    "id" TEXT NOT NULL,
    "workerProfileId" TEXT NOT NULL,
    "startAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3) NOT NULL,
    "status" "AvailabilityStatus" NOT NULL DEFAULT 'AVAILABLE',
    "source" TEXT NOT NULL DEFAULT 'DORMFIX',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkerAvailability_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkOrderSkillRequirement" (
    "id" TEXT NOT NULL,
    "workOrderId" TEXT NOT NULL,
    "skillId" TEXT NOT NULL,
    "required" BOOLEAN NOT NULL DEFAULT true,
    "weight" INTEGER NOT NULL DEFAULT 100,

    CONSTRAINT "WorkOrderSkillRequirement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RepairTimeProfile" (
    "id" TEXT NOT NULL,
    "repairTypeId" TEXT NOT NULL,
    "initialEstimateMinutes" INTEGER NOT NULL,
    "currentEstimateMinutes" INTEGER NOT NULL,
    "sampleCount" INTEGER NOT NULL DEFAULT 0,
    "averageDurationMinutes" DOUBLE PRECISION,
    "medianDurationMinutes" DOUBLE PRECISION,
    "ewmaAlpha" DOUBLE PRECISION NOT NULL DEFAULT 0.2,
    "lastUpdatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RepairTimeProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RepairTimeProfileUpdate" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "sourceWorkOrderId" TEXT,
    "oldEstimateMinutes" INTEGER NOT NULL,
    "actualDurationMinutes" INTEGER NOT NULL,
    "newEstimateMinutes" INTEGER NOT NULL,
    "sampleCountAfter" INTEGER NOT NULL,
    "algorithm" TEXT NOT NULL DEFAULT 'EWMA',
    "alphaUsed" DOUBLE PRECISION NOT NULL DEFAULT 0.2,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RepairTimeProfileUpdate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Part" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unit" TEXT NOT NULL DEFAULT 'piece',
    "category" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Part_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventoryLocation" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "dormitoryId" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InventoryLocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventoryStock" (
    "id" TEXT NOT NULL,
    "inventoryLocationId" TEXT NOT NULL,
    "partId" TEXT NOT NULL,
    "quantityOnHand" INTEGER NOT NULL DEFAULT 0,
    "quantityReserved" INTEGER NOT NULL DEFAULT 0,
    "reorderLevel" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InventoryStock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkOrderPartRequirement" (
    "id" TEXT NOT NULL,
    "workOrderId" TEXT NOT NULL,
    "partId" TEXT NOT NULL,
    "quantityRequired" INTEGER NOT NULL,
    "required" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,

    CONSTRAINT "WorkOrderPartRequirement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PartReservation" (
    "id" TEXT NOT NULL,
    "workOrderId" TEXT NOT NULL,
    "stockId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "status" "ReservationStatus" NOT NULL DEFAULT 'RESERVED',
    "reservedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "releasedAt" TIMESTAMP(3),

    CONSTRAINT "PartReservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DispatchRecommendationRun" (
    "id" TEXT NOT NULL,
    "workOrderId" TEXT NOT NULL,
    "generatedById" TEXT NOT NULL,
    "algorithmVersion" TEXT NOT NULL DEFAULT 'RULES_V1',
    "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "contextSnapshot" JSONB,

    CONSTRAINT "DispatchRecommendationRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DispatchCandidate" (
    "id" TEXT NOT NULL,
    "recommendationRunId" TEXT NOT NULL,
    "workerProfileId" TEXT NOT NULL,
    "rank" INTEGER NOT NULL,
    "skillScore" DOUBLE PRECISION NOT NULL,
    "availabilityScore" DOUBLE PRECISION NOT NULL,
    "workloadScore" DOUBLE PRECISION NOT NULL,
    "locationScore" DOUBLE PRECISION NOT NULL,
    "partsReadinessScore" DOUBLE PRECISION NOT NULL,
    "totalScore" DOUBLE PRECISION NOT NULL,
    "explanation" JSONB,

    CONSTRAINT "DispatchCandidate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkAssignment" (
    "id" TEXT NOT NULL,
    "workOrderId" TEXT NOT NULL,
    "workerProfileId" TEXT NOT NULL,
    "assignedById" TEXT NOT NULL,
    "status" "AssignmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "scheduledStartAt" TIMESTAMP(3),
    "scheduledEndAt" TIMESTAMP(3),
    "notes" TEXT,
    "endedAt" TIMESTAMP(3),

    CONSTRAINT "WorkAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RepairRecord" (
    "id" TEXT NOT NULL,
    "workOrderId" TEXT NOT NULL,
    "workerProfileId" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "endedAt" TIMESTAMP(3),
    "actualRepairMinutes" INTEGER,
    "result" "RepairRecordResult" NOT NULL,
    "workDescription" TEXT NOT NULL,
    "pauseReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RepairRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PartConsumption" (
    "id" TEXT NOT NULL,
    "repairRecordId" TEXT NOT NULL,
    "partId" TEXT NOT NULL,
    "stockId" TEXT,
    "quantity" INTEGER NOT NULL,
    "consumedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PartConsumption_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VerificationRecord" (
    "id" TEXT NOT NULL,
    "workOrderId" TEXT NOT NULL,
    "verifierId" TEXT NOT NULL,
    "result" "VerificationResult" NOT NULL,
    "notes" TEXT,
    "verifiedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VerificationRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkOrderStatusHistory" (
    "id" TEXT NOT NULL,
    "workOrderId" TEXT NOT NULL,
    "fromStatus" "WorkOrderStatus",
    "toStatus" "WorkOrderStatus" NOT NULL,
    "changedById" TEXT,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkOrderStatusHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Attachment" (
    "id" TEXT NOT NULL,
    "uploadedById" TEXT NOT NULL,
    "maintenanceRequestId" TEXT,
    "repairRecordId" TEXT,
    "verificationRecordId" TEXT,
    "kind" "AttachmentKind" NOT NULL DEFAULT 'OTHER',
    "originalName" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Attachment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "recipientId" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "route" TEXT,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditEvent" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "beforeData" JSONB,
    "afterData" JSONB,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_studentNumber_key" ON "User"("studentNumber");

-- CreateIndex
CREATE INDEX "User_role_status_idx" ON "User"("role", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Dormitory_code_key" ON "Dormitory"("code");

-- CreateIndex
CREATE INDEX "Floor_dormitoryId_idx" ON "Floor"("dormitoryId");

-- CreateIndex
CREATE UNIQUE INDEX "Floor_dormitoryId_floorNumber_key" ON "Floor"("dormitoryId", "floorNumber");

-- CreateIndex
CREATE INDEX "Room_floorId_idx" ON "Room"("floorId");

-- CreateIndex
CREATE UNIQUE INDEX "Room_floorId_roomNumber_key" ON "Room"("floorId", "roomNumber");

-- CreateIndex
CREATE UNIQUE INDEX "PublicArea_code_key" ON "PublicArea"("code");

-- CreateIndex
CREATE INDEX "PublicArea_dormitoryId_idx" ON "PublicArea"("dormitoryId");

-- CreateIndex
CREATE INDEX "PublicArea_floorId_idx" ON "PublicArea"("floorId");

-- CreateIndex
CREATE INDEX "Occupancy_studentId_active_idx" ON "Occupancy"("studentId", "active");

-- CreateIndex
CREATE INDEX "Occupancy_roomId_active_idx" ON "Occupancy"("roomId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "Occupancy_studentId_roomId_startDate_key" ON "Occupancy"("studentId", "roomId", "startDate");

-- CreateIndex
CREATE INDEX "ExternalEntityMapping_entityType_internalId_idx" ON "ExternalEntityMapping"("entityType", "internalId");

-- CreateIndex
CREATE INDEX "ExternalEntityMapping_userId_idx" ON "ExternalEntityMapping"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "ExternalEntityMapping_externalSystem_entityType_externalKey_key" ON "ExternalEntityMapping"("externalSystem", "entityType", "externalKey");

-- CreateIndex
CREATE INDEX "SyncJob_externalSystem_createdAt_idx" ON "SyncJob"("externalSystem", "createdAt");

-- CreateIndex
CREATE INDEX "SyncJob_status_idx" ON "SyncJob"("status");

-- CreateIndex
CREATE INDEX "SyncLog_syncJobId_idx" ON "SyncLog"("syncJobId");

-- CreateIndex
CREATE INDEX "SyncLog_entityType_externalKey_idx" ON "SyncLog"("entityType", "externalKey");

-- CreateIndex
CREATE UNIQUE INDEX "MaintenanceRequest_requestNo_key" ON "MaintenanceRequest"("requestNo");

-- CreateIndex
CREATE INDEX "MaintenanceRequest_requesterId_createdAt_idx" ON "MaintenanceRequest"("requesterId", "createdAt");

-- CreateIndex
CREATE INDEX "MaintenanceRequest_status_createdAt_idx" ON "MaintenanceRequest"("status", "createdAt");

-- CreateIndex
CREATE INDEX "MaintenanceRequest_roomId_status_idx" ON "MaintenanceRequest"("roomId", "status");

-- CreateIndex
CREATE INDEX "MaintenanceRequest_publicAreaId_status_idx" ON "MaintenanceRequest"("publicAreaId", "status");

-- CreateIndex
CREATE INDEX "MaintenanceRequest_categoryId_status_idx" ON "MaintenanceRequest"("categoryId", "status");

-- CreateIndex
CREATE INDEX "RequestStatusHistory_requestId_createdAt_idx" ON "RequestStatusHistory"("requestId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "WorkOrder_workOrderNo_key" ON "WorkOrder"("workOrderNo");

-- CreateIndex
CREATE INDEX "WorkOrder_status_priority_idx" ON "WorkOrder"("status", "priority");

-- CreateIndex
CREATE INDEX "WorkOrder_repairTypeId_status_idx" ON "WorkOrder"("repairTypeId", "status");

-- CreateIndex
CREATE INDEX "WorkOrder_roomId_idx" ON "WorkOrder"("roomId");

-- CreateIndex
CREATE INDEX "WorkOrder_publicAreaId_idx" ON "WorkOrder"("publicAreaId");

-- CreateIndex
CREATE INDEX "WorkOrder_targetCompletionAt_idx" ON "WorkOrder"("targetCompletionAt");

-- CreateIndex
CREATE INDEX "RequestWorkOrder_requestId_active_idx" ON "RequestWorkOrder"("requestId", "active");

-- CreateIndex
CREATE INDEX "RequestWorkOrder_workOrderId_active_idx" ON "RequestWorkOrder"("workOrderId", "active");

-- CreateIndex
CREATE INDEX "RequestWorkOrder_linkedById_idx" ON "RequestWorkOrder"("linkedById");

-- CreateIndex
CREATE UNIQUE INDEX "RepairPlan_workOrderId_key" ON "RepairPlan"("workOrderId");

-- CreateIndex
CREATE INDEX "RepairPlan_plannedById_idx" ON "RepairPlan"("plannedById");

-- CreateIndex
CREATE UNIQUE INDEX "RepairCategory_code_key" ON "RepairCategory"("code");

-- CreateIndex
CREATE UNIQUE INDEX "RepairType_code_key" ON "RepairType"("code");

-- CreateIndex
CREATE INDEX "RepairType_categoryId_idx" ON "RepairType"("categoryId");

-- CreateIndex
CREATE UNIQUE INDEX "Skill_code_key" ON "Skill"("code");

-- CreateIndex
CREATE INDEX "RepairTypeSkill_skillId_idx" ON "RepairTypeSkill"("skillId");

-- CreateIndex
CREATE UNIQUE INDEX "RepairTypeSkill_repairTypeId_skillId_key" ON "RepairTypeSkill"("repairTypeId", "skillId");

-- CreateIndex
CREATE UNIQUE INDEX "MaintenanceWorkerProfile_userId_key" ON "MaintenanceWorkerProfile"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "MaintenanceWorkerProfile_externalStaffId_key" ON "MaintenanceWorkerProfile"("externalStaffId");

-- CreateIndex
CREATE INDEX "MaintenanceWorkerProfile_homeDormitoryId_idx" ON "MaintenanceWorkerProfile"("homeDormitoryId");

-- CreateIndex
CREATE INDEX "MaintenanceWorkerProfile_active_idx" ON "MaintenanceWorkerProfile"("active");

-- CreateIndex
CREATE INDEX "WorkerSkill_skillId_idx" ON "WorkerSkill"("skillId");

-- CreateIndex
CREATE UNIQUE INDEX "WorkerSkill_workerProfileId_skillId_key" ON "WorkerSkill"("workerProfileId", "skillId");

-- CreateIndex
CREATE INDEX "WorkerAvailability_workerProfileId_startAt_endAt_idx" ON "WorkerAvailability"("workerProfileId", "startAt", "endAt");

-- CreateIndex
CREATE UNIQUE INDEX "WorkerAvailability_workerProfileId_startAt_endAt_key" ON "WorkerAvailability"("workerProfileId", "startAt", "endAt");

-- CreateIndex
CREATE INDEX "WorkOrderSkillRequirement_skillId_idx" ON "WorkOrderSkillRequirement"("skillId");

-- CreateIndex
CREATE UNIQUE INDEX "WorkOrderSkillRequirement_workOrderId_skillId_key" ON "WorkOrderSkillRequirement"("workOrderId", "skillId");

-- CreateIndex
CREATE UNIQUE INDEX "RepairTimeProfile_repairTypeId_key" ON "RepairTimeProfile"("repairTypeId");

-- CreateIndex
CREATE UNIQUE INDEX "RepairTimeProfileUpdate_sourceWorkOrderId_key" ON "RepairTimeProfileUpdate"("sourceWorkOrderId");

-- CreateIndex
CREATE INDEX "RepairTimeProfileUpdate_profileId_createdAt_idx" ON "RepairTimeProfileUpdate"("profileId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Part_code_key" ON "Part"("code");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryLocation_code_key" ON "InventoryLocation"("code");

-- CreateIndex
CREATE INDEX "InventoryLocation_dormitoryId_idx" ON "InventoryLocation"("dormitoryId");

-- CreateIndex
CREATE INDEX "InventoryStock_partId_idx" ON "InventoryStock"("partId");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryStock_inventoryLocationId_partId_key" ON "InventoryStock"("inventoryLocationId", "partId");

-- CreateIndex
CREATE INDEX "WorkOrderPartRequirement_partId_idx" ON "WorkOrderPartRequirement"("partId");

-- CreateIndex
CREATE UNIQUE INDEX "WorkOrderPartRequirement_workOrderId_partId_key" ON "WorkOrderPartRequirement"("workOrderId", "partId");

-- CreateIndex
CREATE INDEX "PartReservation_workOrderId_status_idx" ON "PartReservation"("workOrderId", "status");

-- CreateIndex
CREATE INDEX "PartReservation_stockId_status_idx" ON "PartReservation"("stockId", "status");

-- CreateIndex
CREATE INDEX "DispatchRecommendationRun_workOrderId_generatedAt_idx" ON "DispatchRecommendationRun"("workOrderId", "generatedAt");

-- CreateIndex
CREATE INDEX "DispatchCandidate_recommendationRunId_rank_idx" ON "DispatchCandidate"("recommendationRunId", "rank");

-- CreateIndex
CREATE INDEX "DispatchCandidate_workerProfileId_idx" ON "DispatchCandidate"("workerProfileId");

-- CreateIndex
CREATE UNIQUE INDEX "DispatchCandidate_recommendationRunId_workerProfileId_key" ON "DispatchCandidate"("recommendationRunId", "workerProfileId");

-- CreateIndex
CREATE INDEX "WorkAssignment_workOrderId_status_idx" ON "WorkAssignment"("workOrderId", "status");

-- CreateIndex
CREATE INDEX "WorkAssignment_workerProfileId_status_idx" ON "WorkAssignment"("workerProfileId", "status");

-- CreateIndex
CREATE INDEX "WorkAssignment_scheduledStartAt_scheduledEndAt_idx" ON "WorkAssignment"("scheduledStartAt", "scheduledEndAt");

-- CreateIndex
CREATE INDEX "RepairRecord_workOrderId_startedAt_idx" ON "RepairRecord"("workOrderId", "startedAt");

-- CreateIndex
CREATE INDEX "RepairRecord_workerProfileId_startedAt_idx" ON "RepairRecord"("workerProfileId", "startedAt");

-- CreateIndex
CREATE INDEX "PartConsumption_repairRecordId_idx" ON "PartConsumption"("repairRecordId");

-- CreateIndex
CREATE INDEX "PartConsumption_partId_idx" ON "PartConsumption"("partId");

-- CreateIndex
CREATE INDEX "VerificationRecord_workOrderId_verifiedAt_idx" ON "VerificationRecord"("workOrderId", "verifiedAt");

-- CreateIndex
CREATE INDEX "VerificationRecord_verifierId_idx" ON "VerificationRecord"("verifierId");

-- CreateIndex
CREATE INDEX "WorkOrderStatusHistory_workOrderId_createdAt_idx" ON "WorkOrderStatusHistory"("workOrderId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Attachment_storageKey_key" ON "Attachment"("storageKey");

-- CreateIndex
CREATE INDEX "Attachment_maintenanceRequestId_idx" ON "Attachment"("maintenanceRequestId");

-- CreateIndex
CREATE INDEX "Attachment_repairRecordId_idx" ON "Attachment"("repairRecordId");

-- CreateIndex
CREATE INDEX "Attachment_verificationRecordId_idx" ON "Attachment"("verificationRecordId");

-- CreateIndex
CREATE INDEX "Notification_recipientId_readAt_createdAt_idx" ON "Notification"("recipientId", "readAt", "createdAt");

-- CreateIndex
CREATE INDEX "AuditEvent_entityType_entityId_createdAt_idx" ON "AuditEvent"("entityType", "entityId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditEvent_actorId_createdAt_idx" ON "AuditEvent"("actorId", "createdAt");

-- AddForeignKey
ALTER TABLE "Floor" ADD CONSTRAINT "Floor_dormitoryId_fkey" FOREIGN KEY ("dormitoryId") REFERENCES "Dormitory"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Room" ADD CONSTRAINT "Room_floorId_fkey" FOREIGN KEY ("floorId") REFERENCES "Floor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublicArea" ADD CONSTRAINT "PublicArea_dormitoryId_fkey" FOREIGN KEY ("dormitoryId") REFERENCES "Dormitory"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublicArea" ADD CONSTRAINT "PublicArea_floorId_fkey" FOREIGN KEY ("floorId") REFERENCES "Floor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Occupancy" ADD CONSTRAINT "Occupancy_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Occupancy" ADD CONSTRAINT "Occupancy_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExternalEntityMapping" ADD CONSTRAINT "ExternalEntityMapping_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SyncLog" ADD CONSTRAINT "SyncLog_syncJobId_fkey" FOREIGN KEY ("syncJobId") REFERENCES "SyncJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaintenanceRequest" ADD CONSTRAINT "MaintenanceRequest_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaintenanceRequest" ADD CONSTRAINT "MaintenanceRequest_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaintenanceRequest" ADD CONSTRAINT "MaintenanceRequest_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaintenanceRequest" ADD CONSTRAINT "MaintenanceRequest_publicAreaId_fkey" FOREIGN KEY ("publicAreaId") REFERENCES "PublicArea"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaintenanceRequest" ADD CONSTRAINT "MaintenanceRequest_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "RepairCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaintenanceRequest" ADD CONSTRAINT "MaintenanceRequest_repairTypeId_fkey" FOREIGN KEY ("repairTypeId") REFERENCES "RepairType"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RequestStatusHistory" ADD CONSTRAINT "RequestStatusHistory_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "MaintenanceRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrder" ADD CONSTRAINT "WorkOrder_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrder" ADD CONSTRAINT "WorkOrder_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrder" ADD CONSTRAINT "WorkOrder_publicAreaId_fkey" FOREIGN KEY ("publicAreaId") REFERENCES "PublicArea"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrder" ADD CONSTRAINT "WorkOrder_repairTypeId_fkey" FOREIGN KEY ("repairTypeId") REFERENCES "RepairType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RequestWorkOrder" ADD CONSTRAINT "RequestWorkOrder_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "MaintenanceRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RequestWorkOrder" ADD CONSTRAINT "RequestWorkOrder_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "WorkOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RequestWorkOrder" ADD CONSTRAINT "RequestWorkOrder_linkedById_fkey" FOREIGN KEY ("linkedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RepairPlan" ADD CONSTRAINT "RepairPlan_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "WorkOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RepairPlan" ADD CONSTRAINT "RepairPlan_plannedById_fkey" FOREIGN KEY ("plannedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RepairType" ADD CONSTRAINT "RepairType_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "RepairCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RepairTypeSkill" ADD CONSTRAINT "RepairTypeSkill_repairTypeId_fkey" FOREIGN KEY ("repairTypeId") REFERENCES "RepairType"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RepairTypeSkill" ADD CONSTRAINT "RepairTypeSkill_skillId_fkey" FOREIGN KEY ("skillId") REFERENCES "Skill"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaintenanceWorkerProfile" ADD CONSTRAINT "MaintenanceWorkerProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaintenanceWorkerProfile" ADD CONSTRAINT "MaintenanceWorkerProfile_homeDormitoryId_fkey" FOREIGN KEY ("homeDormitoryId") REFERENCES "Dormitory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkerSkill" ADD CONSTRAINT "WorkerSkill_workerProfileId_fkey" FOREIGN KEY ("workerProfileId") REFERENCES "MaintenanceWorkerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkerSkill" ADD CONSTRAINT "WorkerSkill_skillId_fkey" FOREIGN KEY ("skillId") REFERENCES "Skill"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkerAvailability" ADD CONSTRAINT "WorkerAvailability_workerProfileId_fkey" FOREIGN KEY ("workerProfileId") REFERENCES "MaintenanceWorkerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrderSkillRequirement" ADD CONSTRAINT "WorkOrderSkillRequirement_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "WorkOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrderSkillRequirement" ADD CONSTRAINT "WorkOrderSkillRequirement_skillId_fkey" FOREIGN KEY ("skillId") REFERENCES "Skill"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RepairTimeProfile" ADD CONSTRAINT "RepairTimeProfile_repairTypeId_fkey" FOREIGN KEY ("repairTypeId") REFERENCES "RepairType"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RepairTimeProfileUpdate" ADD CONSTRAINT "RepairTimeProfileUpdate_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "RepairTimeProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RepairTimeProfileUpdate" ADD CONSTRAINT "RepairTimeProfileUpdate_sourceWorkOrderId_fkey" FOREIGN KEY ("sourceWorkOrderId") REFERENCES "WorkOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryLocation" ADD CONSTRAINT "InventoryLocation_dormitoryId_fkey" FOREIGN KEY ("dormitoryId") REFERENCES "Dormitory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryStock" ADD CONSTRAINT "InventoryStock_inventoryLocationId_fkey" FOREIGN KEY ("inventoryLocationId") REFERENCES "InventoryLocation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryStock" ADD CONSTRAINT "InventoryStock_partId_fkey" FOREIGN KEY ("partId") REFERENCES "Part"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrderPartRequirement" ADD CONSTRAINT "WorkOrderPartRequirement_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "WorkOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrderPartRequirement" ADD CONSTRAINT "WorkOrderPartRequirement_partId_fkey" FOREIGN KEY ("partId") REFERENCES "Part"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PartReservation" ADD CONSTRAINT "PartReservation_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "WorkOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PartReservation" ADD CONSTRAINT "PartReservation_stockId_fkey" FOREIGN KEY ("stockId") REFERENCES "InventoryStock"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DispatchRecommendationRun" ADD CONSTRAINT "DispatchRecommendationRun_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "WorkOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DispatchRecommendationRun" ADD CONSTRAINT "DispatchRecommendationRun_generatedById_fkey" FOREIGN KEY ("generatedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DispatchCandidate" ADD CONSTRAINT "DispatchCandidate_recommendationRunId_fkey" FOREIGN KEY ("recommendationRunId") REFERENCES "DispatchRecommendationRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DispatchCandidate" ADD CONSTRAINT "DispatchCandidate_workerProfileId_fkey" FOREIGN KEY ("workerProfileId") REFERENCES "MaintenanceWorkerProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkAssignment" ADD CONSTRAINT "WorkAssignment_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "WorkOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkAssignment" ADD CONSTRAINT "WorkAssignment_workerProfileId_fkey" FOREIGN KEY ("workerProfileId") REFERENCES "MaintenanceWorkerProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkAssignment" ADD CONSTRAINT "WorkAssignment_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RepairRecord" ADD CONSTRAINT "RepairRecord_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "WorkOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RepairRecord" ADD CONSTRAINT "RepairRecord_workerProfileId_fkey" FOREIGN KEY ("workerProfileId") REFERENCES "MaintenanceWorkerProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PartConsumption" ADD CONSTRAINT "PartConsumption_repairRecordId_fkey" FOREIGN KEY ("repairRecordId") REFERENCES "RepairRecord"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PartConsumption" ADD CONSTRAINT "PartConsumption_partId_fkey" FOREIGN KEY ("partId") REFERENCES "Part"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PartConsumption" ADD CONSTRAINT "PartConsumption_stockId_fkey" FOREIGN KEY ("stockId") REFERENCES "InventoryStock"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VerificationRecord" ADD CONSTRAINT "VerificationRecord_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "WorkOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VerificationRecord" ADD CONSTRAINT "VerificationRecord_verifierId_fkey" FOREIGN KEY ("verifierId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrderStatusHistory" ADD CONSTRAINT "WorkOrderStatusHistory_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "WorkOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attachment" ADD CONSTRAINT "Attachment_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attachment" ADD CONSTRAINT "Attachment_maintenanceRequestId_fkey" FOREIGN KEY ("maintenanceRequestId") REFERENCES "MaintenanceRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attachment" ADD CONSTRAINT "Attachment_repairRecordId_fkey" FOREIGN KEY ("repairRecordId") REFERENCES "RepairRecord"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attachment" ADD CONSTRAINT "Attachment_verificationRecordId_fkey" FOREIGN KEY ("verificationRecordId") REFERENCES "VerificationRecord"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditEvent" ADD CONSTRAINT "AuditEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

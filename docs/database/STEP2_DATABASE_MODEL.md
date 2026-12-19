# DormFix Step 2 — Database Baseline

This step establishes the first implementation database baseline.

## Main model groups

1. Identity and dormitory master data
   - User
   - Dormitory / Floor / Room / PublicArea
   - Occupancy
   - ExternalEntityMapping
   - SyncJob / SyncLog

2. Maintenance request and work order
   - MaintenanceRequest
   - RequestWorkOrder
   - WorkOrder
   - RepairPlan
   - RequestStatusHistory / WorkOrderStatusHistory

3. Repair resources
   - RepairCategory / RepairType
   - Skill / RepairTypeSkill
   - MaintenanceWorkerProfile / WorkerSkill / WorkerAvailability
   - Part / InventoryLocation / InventoryStock
   - WorkOrderSkillRequirement / WorkOrderPartRequirement

4. Dispatch support
   - DispatchRecommendationRun
   - DispatchCandidate
   - WorkAssignment

5. Repair execution and verification
   - RepairRecord
   - PartReservation / PartConsumption
   - VerificationRecord

6. Adaptive repair-duration estimation
   - RepairTimeProfile
   - RepairTimeProfileUpdate

7. Cross-cutting data
   - Attachment
   - Notification
   - AuditEvent

## Important implementation rules

- MaintenanceRequest represents a student's independent report.
- WorkOrder represents the actual repair task.
- Several MaintenanceRequest records may be linked to one WorkOrder through RequestWorkOrder.
- A worker may report a WorkOrder as COMPLETED, but only an administrator verification can move the business process toward CLOSED.
- WAITING_FOR_PARTS is excluded from actual repair working minutes.
- WorkOrder.estimatedDurationMinutes is a snapshot of the estimate used when the work order was planned; historical snapshots must not be overwritten after RepairTimeProfile changes.
- RepairTimeProfile.currentEstimateMinutes is updated later by the Repair Planning module using verified historical actual repair minutes.
- DispatchCandidate stores explainable scoring inputs so dispatch remains decision support rather than automatic assignment.
- Occupancy is the basis for room-related student authorization and is synchronized from a housing-system adapter in the final architecture.

## Seed data

The seed creates:

- one dormitory and one floor;
- rooms 301 and 302;
- one public bathroom;
- one student, one housing administrator and two maintenance workers;
- an active occupancy for the student in room 301;
- plumbing, electrical and HVAC repair types;
- initial repair duration profiles (60 / 30 / 120 minutes);
- worker skills and a sample availability window;
- basic parts and inventory stock;
- one accepted maintenance request and one linked work order for Step 3 development.

The seeded password hashes are development placeholders. Authentication is intentionally deferred to the Auth implementation step.

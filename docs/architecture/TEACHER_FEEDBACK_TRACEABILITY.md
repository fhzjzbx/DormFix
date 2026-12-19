# Teacher Feedback Traceability

This document maps the three instructor comments to concrete DormFix design and implementation evidence.

## 0. Dormitory initialization and synchronization with other systems

**Instructor concern:** Dormitory master data initialization and synchronization with systems such as student occupancy information must be covered by the system design.

**DormFix response:**

- Local master entities: `Dormitory`, `Floor`, `Room`, `Occupancy`.
- External identity mapping: `ExternalEntityMapping`.
- Synchronization records: `SyncJob`, `SyncLog`.
- Integration adapters:
  - Housing adapter: dormitories, rooms and occupancy relationships;
  - Staff adapter: maintenance-worker profiles and skills;
  - Calendar adapter: shifts, leave and availability;
  - Inventory adapter: parts, storage locations and stock.
- Course prototype uses Mock Adapters because the real university production systems are not available.
- Repeated Housing synchronization is idempotent and does not duplicate dormitories, rooms or active occupancy rows.
- Student private-data access is evaluated against current `Occupancy`; historical records remain available to authorized administrators without being transferred to a new resident.

**Implementation evidence:**

- `apps/api/src/integrations/*`
- `apps/api/src/modules/integration/*`
- `POST /api/admin/integrations/{system}/sync`
- `GET /api/admin/integrations/overview`
- `SyncJob`, `SyncLog`, `ExternalEntityMapping`

## 1. Repair depends on people, parts, processes and different time requirements

**Instructor concern:** Different repairs require different personnel, components and processing times; the original repair-process design was too thin.

**DormFix response:**

- `RepairType` defines a specific repair class rather than treating all maintenance as equivalent.
- `Skill`, `RepairTypeSkill`, `WorkerSkill` represent qualification requirements.
- `Part`, `InventoryStock`, `WorkOrderPartRequirement`, `PartReservation`, `PartConsumption` represent material planning, reservation and actual use.
- `RepairSession` records active working periods; pause/waiting time is not counted as active repair duration.
- `RepairRecord` records the executed work and result.
- `RepairTimeProfile` contains an initial estimate and a dynamically learned current estimate.
- A WorkOrder snapshots the estimate at creation, preserving historical prediction accuracy.
- Only administrator-verified, successfully closed repairs enter the learning sample.
- Cold-start protection retains the protected current estimate for the first four accepted samples, gradually increases the effective EWMA alpha for samples five through ten, and then applies the configured `alpha`.
- Once five accepted historical samples exist, a duration below half or above twice the historical median is retained for audit but excluded from the profile statistics.
- Failed verification returns the WorkOrder to repair without contaminating the duration-learning sample.

**Implementation evidence:**

- `apps/api/src/modules/repair-planning/*`
- `apps/api/src/modules/repair-execution/*`
- `apps/api/src/modules/verification/*`
- `RepairTimeProfile`, `RepairTimeProfileUpdate`, `RepairSession`
- Worker execution routes under `/api/worker/tasks/{id}/execution`

## 2. Dispatch depends on external/support systems

**Instructor concern:** Dispatch dependencies on external systems or support functions also need to be covered.

**DormFix response:**

Dispatch is implemented as decision support rather than autonomous assignment. Candidate ranking considers:

- required-skill match;
- synchronized worker availability/shift information;
- current assigned workload;
- home/target dormitory location;
- required-part readiness;
- configured priority and target-completion constraints.

The recommendation result is persisted as a snapshot (`DispatchRecommendationRun` and `DispatchCandidate`) for explainability and audit. The administrator makes the final assignment. Formal assignment performs a second validation before creating `WorkAssignment`, schedule information and part reservations.

The operational scanner subsequently detects scheduling risks such as a planned repair occurring after the target completion time, missed schedules, prolonged part waiting and verification backlog.

**Implementation evidence:**

- `apps/api/src/modules/dispatch/*`
- `apps/api/src/modules/operations/*`
- Staff / Calendar / Inventory integration adapters
- `POST /api/admin/work-orders/{id}/dispatch/recommendations`
- `POST /api/admin/work-orders/{id}/dispatch/assignments`
- `GET /api/admin/operations/exceptions`

## Summary

The revised prototype therefore treats DormFix as a maintenance coordination system rather than only a request/ticket tracker. External data feeds the local operational projection, repair execution models skills/materials/time, and dispatch uses those constraints to provide explainable recommendations while retaining administrator responsibility for the final business decision.

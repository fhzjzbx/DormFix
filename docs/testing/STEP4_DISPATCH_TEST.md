# DormFix Step 4 — Dispatch Recommendation, Assignment and Scheduling

## Goal

Step 4 turns the database structures created in Step 2 into executable dispatch behaviour.

The dispatch module now uses five factors:

1. **Required certified skills** — a worker must satisfy every required skill of the WorkOrder.
2. **Calendar availability** — the requested time window must be covered by an `AVAILABLE` slot and must not overlap another active assignment.
3. **Current workload** — the worker's scheduled workload on the same UTC day reduces the workload score.
4. **Location** — a worker whose home dormitory matches the WorkOrder dormitory receives a higher location score.
5. **Parts readiness** — required repair parts must be ready before formal scheduling.

The system creates a recommendation list only. The housing administrator remains responsible for the final dispatch decision.

## Rule-based score

The Step 4 prototype uses:

- Skill: 40%
- Availability: 25%
- Workload: 20%
- Location: 10%
- Parts readiness: 5%

These weights are prototype configuration, not a claimed university policy.

## New API routes

### Generate recommendations

```text
POST /api/admin/work-orders/:id/dispatch/recommendations
Authorization: Bearer <administrator-access-token>
```

Body:

```json
{
  "desiredStartAt": "2026-12-03T09:00:00.000Z"
}
```

The end time is calculated automatically from the WorkOrder's `scheduledDurationMinutes`. This means the adaptive repair-duration estimate directly affects dispatch scheduling.

### Read latest recommendation

```text
GET /api/admin/work-orders/:id/dispatch/recommendations/latest
Authorization: Bearer <administrator-access-token>
```

### Confirm assignment and schedule

```text
POST /api/admin/work-orders/:id/dispatch/assignments
Authorization: Bearer <administrator-access-token>
```

Body:

```json
{
  "workerProfileId": "<candidate workerProfileId>",
  "scheduledStartAt": "2026-12-03T09:00:00.000Z",
  "notes": "Administrator confirmed the recommended worker."
}
```

Before creating the assignment, DormFix validates the worker again. It does not trust an old recommendation blindly.

The assignment transaction:

1. validates certified skills;
2. validates calendar coverage and schedule conflicts;
3. reserves required inventory parts;
4. creates `WorkAssignment`;
5. updates `RepairPlan` schedule;
6. changes WorkOrder to `SCHEDULED`;
7. writes status history and audit data;
8. sends in-app notifications to the worker and linked student(s).

### Worker task list

```text
GET /api/worker/tasks
Authorization: Bearer <worker-access-token>
```

The worker token must belong to the selected assignee.

## How to install this Step 4 patch

Copy the contents of the Step 4 changed-files package into `D:\DormFix` and preserve the relative paths. Overwrite the listed existing files.

There is **no Prisma schema change in Step 4**, so a new migration is not required.

The seed file is updated to generate 14 days of mock calendar availability. After copying the files, run:

```powershell
cd D:\DormFix
npm install
npm run db:validate
npm run db:generate
npm run db:seed
npm run typecheck
```

Start the project:

```powershell
npm run dev
```

Open a second PowerShell window:

```powershell
cd D:\DormFix
npm run test:step4
```

Expected final output:

```text
STEP 4 PASSED
Recommendation -> admin confirmation -> schedule -> parts reservation -> worker task completed successfully.
```

## What to inspect in Prisma Studio

Run:

```powershell
npm run db:studio
```

After a Step 4 test, inspect:

- `DispatchRecommendationRun`
- `DispatchCandidate`
- `WorkAssignment`
- `PartReservation`
- `InventoryStock.quantityReserved`
- `WorkOrder.status` (`SCHEDULED`)
- `RepairPlan.scheduledStartAt / scheduledEndAt`
- `WorkOrderStatusHistory`
- `Notification`
- `AuditEvent`

## Important boundary

Step 4 is **decision support**, not automatic dispatch. DormFix recommends; a housing administrator confirms. The actual worker execution, active repair-time measurement, parts consumption and adaptive EWMA time-profile update belong to Step 5.

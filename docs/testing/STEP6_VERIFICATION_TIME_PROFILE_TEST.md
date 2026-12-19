# DormFix Step 6 - Administrator Verification and Adaptive Repair Time

## Goal

Step 6 closes the core maintenance loop after a worker reports `COMPLETED`.

The administrator has two explicit outcomes:

- `FAILED`: create a verification record, return the WorkOrder to `IN_PROGRESS`, keep the active assignment, and require rework.
- `PASSED`: create a verification record, close the WorkOrder, complete the active assignment, and allow the verified actual repair duration to update the repair-time profile.

Only successfully verified repairs may contribute to `RepairTimeProfile`.

## Duration learning rule

The prototype uses guarded EWMA. The first four accepted samples retain the protected current estimate. Samples five through ten progressively increase the effective EWMA alpha. Later accepted samples use the configured EWMA alpha directly. Existing learned estimates are never reset to the initial value during an upgrade.

```text
ewmaEstimate = round(oldEstimate * (1 - alpha) + verifiedActualMinutes * alpha)
```

The seeded alpha is `0.2`.

After at least five accepted historical samples, a duration below half or above twice the historical median is recorded as `OUTLIER_REJECTED`. It remains available in the WorkOrder and update audit record but does not change the profile estimate, sample count, average or median.

Example for an established profile:

```text
old estimate = 30 min
verified actual active repair time = 60 min
alpha = 0.2
EWMA estimate = 36 min
```

A WorkOrder keeps the estimate that was captured when it was created. Updating the repair-type profile does not rewrite historical WorkOrders.

## Endpoints

```text
GET  /api/admin/work-orders/:id/verification
POST /api/admin/work-orders/:id/verification
```

PASS body:

```json
{
  "result": "PASSED",
  "notes": "On-site verification passed."
}
```

FAIL body:

```json
{
  "result": "FAILED",
  "notes": "The issue is still present and requires rework."
}
```

A failed verification requires notes.

## Automated test

Keep `npm run dev` running, then open another PowerShell window:

```powershell
cd D:\DormFix
npm run test:step6
```

The test performs:

1. create and accept a maintenance request;
2. create a WorkOrder and snapshot the current repair-time estimate;
3. dispatch and schedule a worker;
4. complete 45 active repair minutes;
5. administrator verification `FAILED`;
6. confirm the time profile is unchanged;
7. worker performs 15 minutes of rework;
8. administrator verification `PASSED`;
9. confirm the WorkOrder becomes `CLOSED`;
10. confirm the assignment becomes `COMPLETED`;
11. confirm the verified 60 active minutes update `RepairTimeProfile` exactly once;
12. create a new WorkOrder and confirm it snapshots the newly learned estimate;
13. confirm the old WorkOrder keeps its original estimate.

Expected final output:

```text
STEP 6 PASSED
failed verification -> rework -> passed verification -> CLOSED -> EWMA learning -> future estimate snapshot completed successfully.
```

## Database tables to inspect in Prisma Studio

- `VerificationRecord`
- `WorkOrder`
- `WorkAssignment`
- `WorkOrderStatusHistory`
- `RepairTimeProfile`
- `RepairTimeProfileUpdate`
- `RepairRecord`
- `AuditEvent`
- `Notification`

The tested WorkOrder should have two verification rows: one `FAILED`, one `PASSED`. It should have exactly one `RepairTimeProfileUpdate`, because failed verification is not a valid learning sample.

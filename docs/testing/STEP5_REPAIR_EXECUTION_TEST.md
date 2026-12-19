# DormFix Step 5 - Repair Execution Test

Step 5 turns a scheduled WorkOrder into an executable maintenance task.

## Scope

- Assigned-worker ownership check.
- Start, pause, resume and complete repair sessions.
- Active repair minutes exclude paused time.
- Reserved parts are consumed only when the worker reports actual usage.
- Unused reservations are released at completion.
- Worker completion sets the WorkOrder to `COMPLETED`; administrator verification remains Step 6.
- Repair-time learning is intentionally deferred until a verified WorkOrder is closed.

## Database change

`RepairRecordResult.IN_PROGRESS` is added so an open repair session has an explicit state.

Run:

```powershell
npm run db:migrate -- --name step5_repair_execution
npm run db:generate
```

## Test

With `npm run dev` running in one PowerShell window:

```powershell
npm run test:step5
```

Expected final line:

```text
STEP 5 PASSED
```

The test simulates two active repair sessions: 20 minutes, a 10-minute pause, then 25 minutes. The stored actual repair duration must be 45 minutes, proving non-repair waiting time is excluded.

# DormFix Final Acceptance Test

## Purpose

The final acceptance test validates the complete DormFix prototype as one coherent system instead of testing isolated modules. It creates fresh data with a unique run identifier, so previous failed or successful test data does not affect the assertions.

## Preconditions

1. PostgreSQL is running through Docker Compose.
2. The current database migrations have already been applied.
3. Development seed data exists.
4. `npm run dev` is running and exposes:
   - Web: `http://localhost:5173`
   - API: `http://localhost:3000`
5. Demo accounts use the development password `DormFix123!`.

## Commands

Run the static preflight before starting the development server:

```powershell
npm run final:preflight
```

Then start the system:

```powershell
npm run dev
```

In a second PowerShell window:

```powershell
npm run test:final
```

## Coverage

The final E2E test validates:

- real password login and bearer-token authorization;
- Housing, Staff, Calendar and Inventory synchronization;
- public-area maintenance requests and authenticated evidence access;
- duplicate-report candidate discovery;
- two independent MaintenanceRequests linked to one WorkOrder;
- repair-plan parts readiness;
- skill/availability/workload/location/parts-aware dispatch recommendation;
- administrator-confirmed assignment;
- active repair sessions with pause time excluded;
- reserved-part consumption;
- failed administrator verification and rework;
- passed verification and WorkOrder closure;
- cold-start protection, outlier filtering and EWMA repair-duration learning;
- immutable historical estimate snapshots and learned future snapshots;
- notification read state;
- Navi route whitelist and role boundary;
- analytics and audit queries;
- role and unauthenticated access regression checks;
- operational-exception scanner idempotency;
- React client-side route fallback.

## Acceptance Result

A successful run ends with:

```text
FINAL E2E PASSED
```

The generated test data may remain in the local development database because every run uses a unique identifier and constitutes useful demo/audit history.

## Recorded execution on 2026-12-19

The following result was executed from the Windows project at `D:\DormFix` after the history-detail permission fix and the front-end display updates.

| Item                      | Result                              |
| ------------------------- | ----------------------------------- |
| Command                   | `npm run test:final`                |
| Outcome                   | `FINAL E2E PASSED`                  |
| Run ID                    | `1AE65961`                          |
| Request A                 | `MR-20261219-06D51FA6`              |
| Request B                 | `MR-20261219-BC339784`              |
| Closed WorkOrder          | `WO-20261219-491BC481`              |
| Assigned worker           | 王师傅，`worker.wang@dormfix.local` |
| Historical estimate       | 38 minutes                          |
| Actual active repair      | 60 minutes                          |
| Learned estimate          | 41 minutes                          |
| Future WorkOrder snapshot | 41 minutes                          |
| Audit events              | 11                                  |
| Integration mappings      | 18                                  |

The run covered four-role login, synchronization, evidence, duplicate-report hints, shared WorkOrder creation, dispatch, repair, failed verification, rework, closure, duration learning, notifications, Navi, analytics, audit and authorization. It is the current automated acceptance baseline. Browser screenshots are optional supporting material and are not required by the Assignment 3 PDF.

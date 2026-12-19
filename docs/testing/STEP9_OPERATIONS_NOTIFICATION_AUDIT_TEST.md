# Step 9 - Notifications, Audit, and Operational Exceptions

Step 9 adds three operational capabilities without changing the database schema:

1. a user notification center with unread/read state;
2. administrator audit-event search and detail;
3. an operational exception scanner for maintenance work that is likely to miss service expectations.

## Operational issue types

- `OVERDUE_TARGET`: current time is later than `WorkOrder.targetCompletionAt`.
- `SCHEDULE_AFTER_TARGET`: the planned repair end time is later than the target completion time.
- `MISSED_SCHEDULE`: a scheduled WorkOrder did not enter repair after the configured grace period.
- `WAITING_FOR_PARTS_LONG`: a WorkOrder stays in `WAITING_FOR_PARTS` beyond the threshold.
- `VERIFICATION_BACKLOG`: completed work waits too long for administrator verification.

The scanner is idempotent for the same issue fingerprint. Re-running the scan does not create duplicate alerts for an unchanged operational condition.

## API

Authenticated user notification APIs:

- `GET /api/notifications`
- `GET /api/notifications/unread-count`
- `PATCH /api/notifications/:notificationId/read`
- `POST /api/notifications/read-all`

Administrator APIs:

- `GET /api/admin/audit-events`
- `GET /api/admin/audit-events/:auditEventId`
- `GET /api/admin/operations/exceptions`
- `POST /api/admin/operations/scan`

## Optional background worker

The API can periodically run the same operational scanner:

```env
OPERATIONS_SCAN_ENABLED=false
OPERATIONS_SCAN_INTERVAL_MINUTES=15
```

It defaults to disabled in development so automated tests and manual demonstrations remain deterministic.

## Test

Start the API and web development processes, then run:

```powershell
npm run test:step9
```

The test creates a WorkOrder deliberately scheduled after its target completion, verifies the notification read workflow, creates an operational alert, checks idempotent re-scanning, and confirms the audit record.

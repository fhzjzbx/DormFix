# DormFix API Overview

Base URL in development: `http://localhost:3000/api`

All protected endpoints use:

```http
Authorization: Bearer <access-token>
```

## Authentication

- `POST /auth/login`
- `POST /auth/refresh`
- `POST /auth/logout`
- `POST /auth/logout-all`
- `GET /auth/me`

## Student / Maintenance Requests

- `GET /reference/student-form`
- `POST /requests`
- `GET /requests/mine`
- `GET /requests/:id`
- `GET /requests/duplicate-candidates`
- `POST /attachments/request/:requestId`
- `GET /attachments/:attachmentId`

## Administrator / Requests and WorkOrders

- `GET /admin/requests`
- `PATCH /admin/requests/:id/review`
- `GET /admin/work-orders`
- `POST /admin/work-orders`
- `GET /admin/work-orders/:id`
- `PUT /admin/work-orders/:id/plan/parts`

## Dispatch

- `POST /admin/work-orders/:id/dispatch/recommendations`
- `GET /admin/work-orders/:id/dispatch/recommendations/latest`
- `POST /admin/work-orders/:id/dispatch/assignments`

## Worker Execution

- `GET /worker/tasks`
- `GET /worker/tasks/:id/execution`
- `POST /worker/tasks/:id/execution/start`
- `POST /worker/tasks/:id/execution/pause`
- `POST /worker/tasks/:id/execution/resume`
- `POST /worker/tasks/:id/execution/waiting-parts`
- `POST /worker/tasks/:id/execution/complete`

## Administrator Verification

- `GET /admin/work-orders/:id/verification`
- `POST /admin/work-orders/:id/verification`

## Integrations

- `GET /admin/integrations/overview`
- `GET /admin/integrations/jobs`
- `GET /admin/integrations/jobs/:jobId`
- `POST /admin/integrations/:system/sync`

Supported prototype systems: `HOUSING`, `STAFF`, `CALENDAR`, `INVENTORY`.

## Notifications, Operations and Audit

- `GET /notifications`
- `GET /notifications/unread-count`
- `PATCH /notifications/:notificationId/read`
- `POST /notifications/read-all`
- `GET /admin/operations/exceptions`
- `POST /admin/operations/scan`
- `GET /admin/audit-events`
- `GET /admin/audit-events/:auditEventId`

## Navi

- `GET /navi/capabilities`
- `POST /navi/resolve`

Navi returns only whitelisted route candidates. It has no business-write tools.

## Analytics

- `GET /admin/analytics/summary`

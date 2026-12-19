# DormFix Step 3 API Test

## Scope

Step 3 verifies the first executable business chain:

1. A student loads the current dormitory/repair reference data.
2. A student submits a `MaintenanceRequest`.
3. A housing administrator accepts and classifies the request.
4. The administrator creates a `WorkOrder` from the accepted request.
5. DormFix automatically creates a `RepairPlan`.
6. The plan copies required skills from `RepairType`, reads the current `RepairTimeProfile`, checks part stock, and stores the estimated/scheduled duration.

The current regression script uses the final password login and Bearer-token authentication introduced in Step 8. The original Step 3 implementation used a temporary identity header, which is no longer accepted.

## Required seeded accounts

- Student: `student1@dormfix.local`
- Housing administrator: `admin1@dormfix.local`

## Before testing

From `D:\DormFix`:

```powershell
npm install
npm run db:up
npm run db:validate
npm run db:generate
npm run db:migrate -- --name init_dormfix_core
npm run db:seed
npm run dev
```

Keep `npm run dev` running. Open a second PowerShell window in `D:\DormFix` and execute:

```powershell
npm run test:step3
```

## Expected result

The script should end with:

```text
STEP 3 PASSED
Student request -> admin review -> WorkOrder -> RepairPlan completed successfully.
```

For the seeded `ELECTRICAL_LIGHT_FAILURE` repair type, the expected current repair duration is 30 minutes. The generated WorkOrder should therefore contain an estimated duration of 30 minutes and a scheduled duration of 30 minutes.

The seeded LED part should be found in inventory, so `partsReady` should be `true`. At least one seeded maintenance worker has a certified electrical skill, so `skillsReady` should also be `true`.

## Useful manual endpoints

All endpoints except `/api/health`, `/api/auth/login` and `/api/auth/refresh` require a Bearer access token. The automated script logs in with the seeded accounts before calling business endpoints.

### Student form context

```text
GET /api/reference/student-form
Authorization: Bearer <student-access-token>
```

### Student requests

```text
POST /api/requests
GET  /api/requests/mine
```

### Administrator request review

```text
GET   /api/admin/requests?status=SUBMITTED
PATCH /api/admin/requests/:id/review
```

### Administrator WorkOrder

```text
POST /api/admin/work-orders
GET  /api/admin/work-orders/:id
```

### Parts catalog

```text
GET /api/reference/parts
Authorization: Bearer <administrator-access-token>
```

## Important Step 3 rules

- A student may submit a private-room request only for the room in their active `Occupancy`.
- A public-area request must be located in the student's current dormitory.
- An administrator must accept a request and confirm its `RepairType` before a WorkOrder can be created.
- Multiple requests can be attached to one WorkOrder only when their location and confirmed repair type match.
- The estimated repair duration is copied from the current `RepairTimeProfile` when the WorkOrder is created. Historical WorkOrders keep that snapshot even when the profile changes later.
- The WorkOrder's repair plan checks whether the requested parts are currently available and whether at least one active worker possesses all required certified skills.

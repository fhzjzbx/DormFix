# DormFix — Dormitory Maintenance Request & Management System

DormFix is a role-based Web application for university dormitory maintenance coordination. The system covers the complete prototype workflow from resident reporting to administrator review, shared WorkOrder creation, resource-aware dispatch, maintenance execution, on-site verification, closure, audit and adaptive repair-duration estimation.

## Technology

- React + TypeScript + Vite
- Node.js + Express + TypeScript
- PostgreSQL + Prisma
- npm workspaces / modular monolith
- Local file storage for protected prototype attachments
- Docker Compose for the development database

## Main roles

- **Student / Resident** — submit and track maintenance requests.
- **Housing Administrator** — review requests, link duplicate public reports, create WorkOrders, plan parts, dispatch workers and verify repairs.
- **System Administrator** — monitor operations, integrations, analytics and audit without modifying housing-maintenance workflow records.
- **Maintenance Worker** — view assigned tasks, execute repair sessions, record materials and report completion.

## Key design characteristics

- MaintenanceRequest and WorkOrder are distinct records.
- Multiple independent public-area requests may be linked to one actual WorkOrder.
- Current Occupancy is used for private-room authorization.
- Housing, Staff, Calendar and Inventory are synchronized through replaceable adapters.
- Dispatch recommendation considers skill, availability, workload, location and parts readiness; administrator confirmation is mandatory.
- Repair time counts active repair sessions rather than wall-clock waiting time.
- Failed administrator verification triggers rework; only verified closure trains the duration profile.
- Historical estimated duration is immutable; future WorkOrders snapshot the learned estimate.
- Navi is a bounded navigation assistant with route whitelists and no business-write permissions.
- Notifications, audit records, operational exception scanning and analytics are included.

## Project layout

```text
apps/web              React UI
apps/api              Express modular-monolith API
prisma                Schema, migrations and seed
storage               Local protected attachment storage
docs                  Architecture, API, testing and delivery documentation
scripts                Setup, regression and final-acceptance scripts
```

## Setup

```powershell
cd D:\DormFix
Copy-Item .env.example .env
npm install
npm run db:up
npm run db:migrate
npm run db:generate
npm run db:seed
npm run verify
npm run final:preflight
```

Start the application:

```powershell
npm run dev
```

- Web: http://localhost:5173
- API: http://localhost:3000
- Health: http://localhost:3000/api/health

## Demo accounts

Password for local seeded demo accounts: `DormFix123!`

- `student1@dormfix.local`
- `admin1@dormfix.local`
- `system.admin@dormfix.local`
- `worker.wang@dormfix.local`
- `worker.li@dormfix.local`

## Final acceptance

Before submission or demonstration:

```powershell
powershell -ExecutionPolicy Bypass -File ./scripts/verify-update-applied.ps1
npm run verify
npm run final:preflight
npm run dev
```

In a second PowerShell window:

```powershell
npm run test:final
```

A successful complete-system run ends with `FINAL E2E PASSED`.

`npm run verify` runs migrations, ESLint, Prettier checks, 15 unit tests, a PostgreSQL-backed concurrency integration test, both production builds and the API startup smoke test. The development database must therefore be running and seeded.

Detailed documentation:

- `docs/HANDOFF.md` — implementation status, known gaps and handoff procedure
- `docs/DEPLOYMENT_AND_DEMO_GUIDE.md`
- `docs/FINAL_SUBMISSION_AND_DEFENSE_GUIDE.md`
- `docs/testing/FINAL_ACCEPTANCE_TEST.md`
- `docs/architecture/TEACHER_FEEDBACK_TRACEABILITY.md`
- `docs/api/API_OVERVIEW.md`

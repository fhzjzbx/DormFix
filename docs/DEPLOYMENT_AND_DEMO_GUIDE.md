# DormFix Deployment and Demo Guide

## Development Environment

Recommended local environment:

- Windows 11 / PowerShell 5.1 or later
- Node.js >= 22.12
- npm
- Docker Desktop
- PostgreSQL provided by Docker Compose

## First-time setup

```powershell
cd D:\DormFix
Copy-Item .env.example .env
npm install
npm run db:up
npm run db:migrate
npm run db:generate
npm run db:seed
npm run final:preflight
```

## Normal startup

```powershell
npm run db:up
npm run dev
```

Open:

- Web: `http://localhost:5173`
- API: `http://localhost:3000`
- Health: `http://localhost:3000/api/health`

## Demo accounts

Development-only shared password:

```text
DormFix123!
```

Accounts:

- Student: `student1@dormfix.local`
- Housing administrator: `admin1@dormfix.local`
- System administrator: `system.admin@dormfix.local`
- Maintenance worker: `worker.wang@dormfix.local`
- Maintenance worker: `worker.li@dormfix.local`

These credentials are seed/demo data and must not be used as production credentials.

## Recommended classroom demonstration sequence

1. **Student** logs in and creates a maintenance request with a photo.
2. Show the duplicate-report hint for a public-area issue.
3. **Administrator** accepts two reports and links them to one WorkOrder.
4. Configure/confirm required material and show inventory readiness.
5. Generate dispatch recommendations and explain skill, availability, workload, location and part-readiness scores.
6. Administrator confirms the worker and schedule.
7. **Worker** starts, pauses/resumes, records part usage and reports completion.
8. **Administrator** demonstrates a failed verification once, then passes after rework.
9. Show the closed WorkOrder, audit trail and notifications.
10. Show the adaptive duration profile and how the next WorkOrder receives the learned estimate.
11. Demonstrate Housing/Staff/Calendar/Inventory synchronization records.
12. Demonstrate Navi with one allowed question and one role-blocked question.
13. Finish with analytics and operational-exception monitoring.

## Final checks before presentation/submission

```powershell
npm run final:preflight
npm run dev
```

Then in another terminal:

```powershell
npm run test:final
```

Keep Docker Desktop running throughout the demonstration.

## Prototype limitations

- External university systems are represented by Mock Adapters.
- Email/SMS delivery is not integrated; notifications are in-app.
- Navi is a bounded local intent-navigation assistant, not an autonomous repair agent.
- Dispatch scores are prototype configuration and are not claimed to be an official university policy.
- Repair-time estimates are learned from verified prototype records and are not claimed to represent production campus statistics.

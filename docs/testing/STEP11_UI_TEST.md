# Step 11 - React UI verification

Step 11 replaces the infrastructure placeholder screen with the first complete DormFix application shell.

## Automated verification

Keep `npm run dev` running, then execute:

```powershell
npm run test:step11
```

The script verifies API health, the Vite app, all four role logins, student request data, the administrator WorkOrder lists, worker tasks, notifications, the Navi route contract, SPA fallback routes and server-side role protection.

## Manual browser verification

Open `http://localhost:5173`.

Demo password for the seeded accounts: `DormFix123!`

- Student: `student1@dormfix.local`
- Administrator: `admin1@dormfix.local`
- System administrator: `system.admin@dormfix.local`
- Maintenance worker: `worker.wang@dormfix.local`

Recommended smoke test:

1. Student login -> dashboard -> create request -> view request detail -> open Navi.
2. Administrator login -> request review -> accept -> create WorkOrder -> open WorkOrder -> generate dispatch candidates -> confirm assignment.
3. Worker login -> tasks -> open assigned task -> start/pause/resume/complete.
4. Administrator -> on-site verification -> pass or fail.
5. Check notifications and audit/operations/integration pages.

The frontend does not weaken backend authorization. Manually typing another role's URL redirects the user, and the API still performs role and object authorization.

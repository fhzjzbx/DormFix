# Step 8 - Authentication and Authorization Test

Step 8 replaces the development `x-user-email` identity header with database-backed session authentication.

## Design

- Passwords are stored as salted `scrypt-v1` hashes.
- Login creates a short-lived opaque access token and a longer-lived refresh token.
- The database stores only SHA-256 token hashes in `AuthSession`.
- Refresh rotates the complete session: the previous access and refresh tokens become invalid immediately.
- Logout revokes the current session; logout-all revokes every active session for the user.
- Existing route-level role checks remain in place, while service-level occupancy/ownership/assignment checks continue to enforce object-level authorization.
- `x-user-email` is intentionally no longer accepted.

## Development accounts

After `npm run db:seed`:

- `student1@dormfix.local`
- `admin1@dormfix.local`
- `system.admin@dormfix.local`
- `worker.li@dormfix.local`
- `worker.wang@dormfix.local`

Development password: `DormFix123!`

This password is for local demonstration data only.

## Commands

```powershell
npm install
npm run db:validate
npm run db:migrate -- --name step8_auth_sessions
npm run db:generate
npm run db:seed
npm run typecheck
npm run dev
```

In another PowerShell window:

```powershell
npm run test:step8
```

Expected final output:

```text
STEP 8 PASSED
password login -> bearer access -> role guard -> refresh rotation -> logout revocation completed successfully.
```

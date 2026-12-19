# Step 10 - Navi AI Navigation Assistant

## Goal

Step 10 implements DormFix Navi as a constrained natural-language navigation assistant.
It does not call business write APIs. Navi classifies a user's navigation intent and maps the
result to a fixed role-specific route whitelist. The frontend must require a user click before
navigation occurs.

## Local classifier

The prototype uses `LOCAL_NB_V1`, a lightweight local multinomial Naive Bayes intent classifier
trained at application startup from curated Chinese and English examples. Keyword evidence is
used as a small additional signal. No external model API is required for the prototype.

This classifier is behind a narrow Navi module boundary, so a later model or LLM adapter can
replace it without changing authorization or route-whitelist rules.

## Security boundaries

- User authentication is mandatory.
- A classified intent cannot create a route. Routes come only from the application whitelist.
- Role-incompatible intents return `ROLE_BLOCKED` and no target route.
- Navi has no maintenance-request, dispatch, repair-status, inventory, or verification write tools.
- Raw user questions are not written to audit logs. Audit metadata contains only intent code,
  confidence, role, route, outcome, query length, and classifier version/safety fields.
- Unknown questions return `FALLBACK` with role-appropriate menu suggestions.

## API

- `GET /api/navi/capabilities`
- `POST /api/navi/resolve`

Example body:

```json
{
  "question": "I want to submit a maintenance request"
}
```

Example successful navigation result:

```json
{
  "outcome": "NAVIGATE",
  "intent": {
    "code": "CREATE_MAINTENANCE_REQUEST",
    "label": "新建报修",
    "confidence": 0.5
  },
  "target": {
    "route": "/student/requests/new",
    "label": "新建报修"
  },
  "requiresUserConfirmation": true
}
```

## Verification

With the API running, execute:

```powershell
npm run test:step10
```

The test verifies student, administrator, and maintenance-worker navigation, role blocking,
unknown-topic fallback, route whitelist enforcement, privacy-safe Navi audit logging, and bearer
authentication.

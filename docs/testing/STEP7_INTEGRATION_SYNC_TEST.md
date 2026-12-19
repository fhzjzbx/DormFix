# Step 7 - External System Synchronization

Step 7 implements the integration boundary requested by the instructor without connecting the course prototype to real university production systems.

## Mock external systems

- Housing System: dormitory, floor, room, student and occupancy data.
- Staff System: maintenance worker profile and skill data.
- Calendar System: worker availability and leave slots.
- Inventory System: parts, storage locations and authoritative on-hand quantities.

Each adapter returns a deterministic snapshot. `IntegrationService` synchronizes the snapshot into DormFix and persists `SyncJob`, `SyncLog`, and `ExternalEntityMapping` records.

## Important boundary

The adapters are replaceable. Production connectors could call real APIs or consume files without changing the core maintenance modules. External systems remain the source of truth for their own master data, while DormFix stores a local operational projection needed for authorization, dispatch and repair execution.

## Test

With the API running:

```powershell
npm run test:step7
```

Expected final output:

```text
STEP 7 PASSED
housing -> occupancy -> staff/skills -> calendar -> inventory -> sync audit -> idempotent re-sync completed successfully.
```

-- PostgreSQL partial unique index: a WorkOrder may have historical assignments,
-- but at most one assignment can remain ACTIVE at any time.
WITH ranked_active AS (
  SELECT "id", ROW_NUMBER() OVER (
    PARTITION BY "workOrderId"
    ORDER BY "assignedAt" DESC, "id" DESC
  ) AS active_rank
  FROM "WorkAssignment"
  WHERE "status" = 'ACTIVE'
)
UPDATE "WorkAssignment" AS assignment
SET "status" = 'REASSIGNED', "endedAt" = COALESCE(assignment."endedAt", CURRENT_TIMESTAMP)
FROM ranked_active
WHERE assignment."id" = ranked_active."id"
  AND ranked_active.active_rank > 1;

CREATE UNIQUE INDEX "WorkAssignment_one_active_per_work_order"
ON "WorkAssignment" ("workOrderId")
WHERE "status" = 'ACTIVE';

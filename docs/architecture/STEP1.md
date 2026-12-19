# Step 1 Architecture Baseline

## Runtime

```text
Browser
  -> React/Vite :5173
  -> Express API :3000
  -> Prisma ORM
  -> PostgreSQL :5432
```

## Boundary

Step 1 only establishes the development runtime and database connectivity.
No DormFix domain model is frozen in this step.

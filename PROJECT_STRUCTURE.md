# DormFix Project Structure

This repository contains the complete DormFix course prototype rather than an empty scaffold.

| Path                        | Purpose                                                          |
| --------------------------- | ---------------------------------------------------------------- |
| `apps/web/src/app`          | Routing, authentication, API client and application shell        |
| `apps/web/src/features`     | Role- and feature-oriented React pages and shared page UI        |
| `apps/api/src/modules`      | Express routes, schemas and domain services                      |
| `apps/api/src/integrations` | Replaceable Housing, Staff, Calendar and Inventory adapters      |
| `apps/api/tests`            | Fast unit tests and database integration tests                   |
| `prisma`                    | Schema, non-destructive migrations and development seed          |
| `scripts`                   | Windows setup, staged regression and final E2E acceptance        |
| `docs`                      | Architecture, API, database, testing, delivery and AI reflection |
| `.github/workflows/ci.yml`  | Linux CI with PostgreSQL                                         |

The former unused root integration stubs and `packages/shared` placeholder were removed. The
runtime adapters live under the API application, and shared web UI lives under
`apps/web/src/features/shared`.

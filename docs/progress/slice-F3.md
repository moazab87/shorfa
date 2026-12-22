# Slice F3 — Database baseline & RLS spike

**Date:** 2026-12-22 · **Branch:** `feat/f3-database-baseline` · **Plan ref:** implementation plan §2 (F3); K12; ADR-0003, ADR-0004 (both have F3 addenda)

## Scope delivered
| Area | What | Where |
|---|---|---|
| Prisma 7 | `prisma.config.ts`, ESM `prisma-client` generator, `pg` driver adapter over an owned pool (size, statement timeout, application name from env); Turborepo `generate` task before lint/typecheck/test/build | `apps/api/prisma/`, `apps/api/prisma.config.ts`, `src/platform/database/prisma-factory.ts` |
| Roles & bootstrap | Idempotent `pnpm db:bootstrap` as superuser: `app_migrator` (owner), `app_user` (RLS enforced), `app_system` (BYPASSRLS, worker only) from the database URLs; app database owned by `app_migrator`; `CONNECT` limited to the three roles; UTC time zone | `apps/api/scripts/db-bootstrap.ts` |
| Extensions | citext, pg_trgm, btree_gist, postgis installed by the bootstrap (also in `template1` for shadow databases); `spatial_ref_sys` declared external to Prisma | bootstrap, `prisma.config.ts` |
| Baseline migration | Refuses any role but `app_migrator`; default privileges (DML only for app roles); `app_current_workspace_id()`, `app_enable_workspace_rls(table)`; `normalize_ar_en(text)`; `idempotency_records` | `prisma/migrations/*_platform_baseline/migration.sql` |
| RLS helpers | `inWorkspace` (one interactive transaction, transaction-local `set_config`) and `forWorkspace` (client extension, batch transaction per operation); UUID check before SQL; `DatabaseService` in Nest | `src/platform/database/` |
| Normalization | TypeScript `normalizeArEn` identical to the SQL function | `src/platform/text/` |
| Idempotency | `@Idempotent({ required })` + global interceptor: atomic claim (`INSERT … ON CONFLICT DO NOTHING`), replay with `Idempotent-Replayed: true`, `422 IDEMPOTENCY_KEY_REUSED` for a different request, `409 IDEMPOTENCY_REQUEST_IN_PROGRESS` + `Retry-After` for a concurrent duplicate, key released when the request fails, 24 h expiry; request hash over method, URL and canonical JSON body | `src/platform/idempotency/` |
| Readiness | `/health/ready` now checks the database too (2 s timeout per check) | `src/platform/system/` |
| Config | `DATABASE_URL`, `DATABASE_POOL_MAX`, `DATABASE_STATEMENT_TIMEOUT_MS` validated at start-up; `.env.example` lists the admin, migrator, app and system URLs; compose creates only the superuser | `env.schema.ts`, `.env.example`, `compose.yaml` |
| Spike | RLS overhead measurement at the NFR-09 scale; results in ADR-0004 | `test/spike/rls-overhead.spike.ts` |

## Spike outcome (K12)
RLS stays on every workspace table. The policy itself costs almost nothing (the index is still used); the transaction wrapper adds about 1.3 ms at p50. The worst p95 seen, 32 ms with the pool saturated, is far below the 300 ms NFR-09 target. Fail-closed and no leakage across pooled connections are verified by tests that run in CI. Details: ADR-0004 addendum; register row K12.

## Changes to the plan and setup
- Local `.env` changes: `POSTGRES_DB/USER/PASSWORD` became `POSTGRES_SUPERUSER` / `POSTGRES_SUPERUSER_PASSWORD`, and the `DATABASE_*` URLs were added. Existing local databases must be recreated (`docker compose down` plus removing the `pgdata` volume), then `pnpm db:bootstrap && pnpm db:migrate`.
- `packages/api-client`: openapi-ts runs only in its `generate` task, not also in `build` and `typecheck`. Running it in two tasks at once raced on the output folder.
- UUIDv7 primary keys: the generation method is chosen with the first domain tables in F4. `idempotency_records` has a natural key.

## Commands run and results
| Command | Result |
|---|---|
| `pnpm verify --force` | 12/12 tasks successful |
| `pnpm format:check` | clean |
| API tests | 100 passed in 12 files. New in F3: database integration (16: roles and attributes, extensions, app_user cannot run DDL or read migration history, the migration refuses other roles, fail-closed reads and writes, `WITH CHECK`, owner bound by `FORCE`, no leakage after commit or rollback on the same backend, 40 interleaved transactions on a shared pool, non-UUID rejected, app_system bypass, `forWorkspace` extension, SQL and TS normalization equal on 16 fixed and 500 fuzzed inputs); idempotency HTTP (12: required, malformed, replay without re-running, key order, reuse → 422, scope separation, 8 concurrent duplicates run once, release on handler and validation failure, optional key, expiry, 24 h TTL); normalization unit (13); env schema cases |
| Web tests | 3 passed |
| `pnpm --filter @shorfa/api spike:rls` (concurrency 20 and 1) | Passed (index scan under RLS; exactly one workspace's rows); numbers in ADR-0004 |
| `pnpm db:bootstrap` twice on the dev database | Creates on the first run, updates on the second (idempotent) |
| `prisma migrate dev` on the dev database (with shadow DB) | Applied; `prisma migrate status`: up to date |
| Built API against `docker compose` | `/health/ready` → 200 `{"database":"up","redis":"up","storage":"up"}` |

## Definition of done (plan §1.1) — F3 applicability
- Migrations reviewed and applied from scratch in CI (every DB test bootstraps a fresh PostGIS container and runs `prisma migrate deploy`): ✅
- Isolation: RLS mechanism and fail-closed tests ✅. The OpenAPI-driven isolation suite comes with the first workspace endpoints (F5).
- lint / typecheck / test / build: green locally; CI on the PR.
- OpenAPI regenerated (readiness schema now includes `database`): ✅
- Screens: none in this slice. n/a

## Known issues and follow-ups
1. The idempotency record is completed after the handler's own transaction. A crash between the two leaves the key `IN_PROGRESS` (409) until it expires. Money routes therefore also keep a unique key column on the domain row (payments: `UNIQUE(workspace_id, idempotency_key)`, architecture §6).
2. Replays return the status and body only, not custom headers such as `Location`. Revisit when a route needs one.
3. A worker job to purge expired `idempotency_records` arrives with BullMQ jobs; expired rows are already ignored.
4. The idempotency scope is set by the workspace/user scope guard in F4/F5. Until then, an `@Idempotent` route with no scope fails with 500 by design.
5. The worker does not connect to the database yet. `DATABASE_SYSTEM_URL` (app_system) is wired when the first system job lands.
6. The spike ran on the development machine. Repeat it on the demo VPS in F8 and append the numbers.

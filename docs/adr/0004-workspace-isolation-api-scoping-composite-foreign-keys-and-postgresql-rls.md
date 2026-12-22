# ADR-0004: Workspace isolation: API scoping, composite foreign keys and PostgreSQL RLS

- **Status:** Accepted 2026-12-21 (basis: D01.a, D12.a, NFR-01, K01, K12).
- **Date:** 2026-12-21

## Context
Cross-workspace data leakage is the highest product risk. The spec forbids trusting client-supplied workspace IDs.

## Decision
Layer 1: workspace resolved from an active membership on every request; repositories require a scoped context. Layer 2: `workspace_id` on every workspace table and composite foreign keys `(workspace_id, parent_id)`. Layer 3: RLS policies, enabled and forced, keyed on the transaction-local setting `app.workspace_id` (set with `set_config(..., true)`), fail-closed when unset; app role without BYPASSRLS; a separate system role for the worker's cross-workspace jobs. An isolation test suite generated from OpenAPI runs on every build.

## Consequences
- **Positive:** Defense in depth: a bug in one layer does not leak data.
- **Negative / follow-up:** Per-request transactions add overhead. Measured in the F3 spike (below): about 1–2 ms per call, well inside NFR-09, so the decision stands for every workspace table.

## Addendum — F3 spike results (2026-12-22)

**Setup.** `apps/api/test/spike/rls-overhead.spike.ts` (run: `pnpm --filter @shorfa/api spike:rls`; `SPIKE_CONCURRENCY` sets callers). PostgreSQL 18.7 + PostGIS 3.7 in Docker on the development machine (8 cores), Prisma 7.10.1 with `@prisma/adapter-pg` over a node-postgres pool of 10. Table at the NFR-09 scale of the largest workspace table: 500,000 charge-like rows over 200 workspaces, index `(workspace_id, due_date DESC)`, RLS enabled and forced with the standard policy. 3,000 timed calls per cell after 300 warm-up calls.

- Q1: page of 25 rows by due date for one workspace (typical list endpoint).
- Q2: sum of open amounts for one workspace (~2,500 rows; typical dashboard figure).
- V0: `app_system` (BYPASSRLS), single statement — baseline. V1: `app_system`, batch transaction `[set_config, query]` — transaction cost without RLS. V2: `app_user`, batch transaction (the `forWorkspace` client extension). V3: `app_user`, interactive transaction (`inWorkspace`).

| Callers | Query | V0 p50 / p95 ms | V1 p50 / p95 | V2 p50 / p95 | V3 p50 / p95 |
|---|---|---|---|---|---|
| 1 | Q1 | 0.89 / 1.44 | 2.20 / 4.15 | 2.12 / 3.86 | 2.27 / 3.79 |
| 1 | Q2 | 1.51 / 2.50 | 2.69 / 4.83 | 2.90 / 5.63 | 3.16 / 5.74 |
| 20 (pool 10, saturated) | Q1 | 8.24 / 13.66 | 16.88 / 23.36 | 19.17 / 32.08 | 20.51 / 30.43 |
| 20 (pool 10, saturated) | Q2 | 6.28 / 8.88 | 14.75 / 18.43 | 14.62 / 20.61 | 19.97 / 26.06 |

**Findings.**
1. **The policy itself is close to free.** V1 and V2 are within noise of each other: the planner turns the policy into a one-time filter and still uses the `(workspace_id, …)` index (plan checked in the spike).
2. **The cost is the transaction wrapper**: `BEGIN`, `set_config`, query, `COMMIT` are four round trips instead of one, about +1.3 ms at p50 and roughly half the throughput of a bare statement when the pool is saturated. The worst p95 measured (32 ms, saturated) is ten times below the NFR-09 target of 300 ms for the management API.
3. **Mitigation built in:** services that run several statements use one `inWorkspace` transaction per request (one `set_config` for all of them); the per-operation `forWorkspace` extension is for single queries.
4. **Fail-closed and no leakage confirmed** (`apps/api/test/database.int-spec.ts`, runs in CI): with no setting, reads return no rows and writes are rejected; `WITH CHECK` blocks writing or moving rows into another workspace; on a pool of one connection the setting is gone after commit and after rollback (same backend PID); 40 interleaved transactions for two workspaces on a pool of 4 each saw only their own workspace; `FORCE` binds the table owner too; `app_system` bypasses. A test also documents why session-level `set_config(…, false)` is never used: it survives the transaction.
5. **Pooling.** The deployment (ADR-0011) has no external pooler: each API process owns a node-postgres pool. Because the setting is transaction-local, the same pattern works unchanged behind PgBouncer in transaction mode if one is added later (not measured).

**Implementation.** `app_current_workspace_id()` and `app_enable_workspace_rls(table)` SQL helpers (baseline migration); `inWorkspace` / `forWorkspace` in `apps/api/src/platform/database/workspace-scope.ts`. Workspace IDs are validated as UUIDs before they reach SQL and are always passed as bind parameters.

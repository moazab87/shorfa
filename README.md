# Shorfa (شُرفة)

A real estate marketplace and property management platform for the Egyptian market, built to production standards as a portfolio project.

Shorfa means "balcony" in Arabic. It covers the whole life of a rental in one product: an owner publishes a listing, a tenant finds it and gets in touch, and then the same system runs the lease, the rent, the expenses and the repairs.

> **Status:** design approved, implementation starting (Phase 1 — Foundation). See [roadmap](#roadmap).

## What it does (Release 1)

| Surface                  | For                                   | Highlights                                                                                                                                                                            |
| ------------------------ | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Marketplace**          | Visitors, buyers, renters             | Arabic-aware search, filters, map view, listing pages built for SEO, favorites, compare, inquiries                                                                                    |
| **Management workspace** | Owners, brokers, management companies | Properties and units, tenants, leases with automatic rent schedules, payments and allocations, expenses, statements, occupancy and cash-flow reports, maintenance tickets, team roles |
| **Tenant portal**        | Tenants                               | Their own leases, charges, receipts and repair requests                                                                                                                               |
| **Platform admin**       | Internal staff                        | Listing moderation, catalogue, support, audit log, 2FA                                                                                                                                |

Arabic (RTL, default) and English (LTR) throughout. Amounts are in EGP and business dates follow the `Africa/Cairo` time zone.

## Engineering highlights

- **Multi-tenant isolation in three layers:** API scoping resolved from membership on every request, composite foreign keys that include the workspace, and PostgreSQL row-level security. A test suite generated from the OpenAPI document tries every endpoint against another workspace's data.
- **Correct money:** `numeric(14,2)` end to end and decimal strings in JSON. Database CHECK constraints and row locks make over-allocation impossible. Receipt numbers are gapless, and a nightly reconciliation job checks the stored totals.
- **Invariants in the database:** a PostgreSQL exclusion constraint prevents overlapping leases on one unit, and unique keys mean a charge schedule is generated exactly once even under concurrent retries.
- **Auditable history:** nothing financial is deleted or rewritten. Corrections are reversals, adjustments or voids, each with a reason and an audit event.
- **Safe uploads:** presigned uploads go to a quarantine bucket. A worker checks the real file type, re-encodes images with EXIF stripped and scans documents with ClamAV before anything is served.

## Tech stack

NestJS 12 (TypeScript, ESM) API and worker · Next.js 16 (App Router) · PostgreSQL 18 with PostGIS, pg_trgm and btree_gist · Prisma · Redis and BullMQ · S3-compatible storage · Docker Compose on a VPS · GitHub Actions · Vitest, Playwright, Testcontainers.

Exact pinned versions and the reasons behind them: [ADR-0001 addendum](docs/adr/0001-monorepo-with-pnpm-workspaces-and-turborepo.md).

## Local development

Requirements: Node.js 26.15.1 (see `.nvmrc`), pnpm 12 (via Corepack or a standalone install) and Docker.

```bash
pnpm install
cp .env.example .env          # then change the passwords; .env is never committed
docker compose up -d          # PostgreSQL+PostGIS, Redis, S3 (SeaweedFS), Mailpit
                              # add --profile scan to also start ClamAV
pnpm db:bootstrap             # once: database roles, app database, extensions (as superuser)
pnpm db:migrate               # apply migrations as app_migrator
pnpm dev                      # web on http://localhost:3000, API on http://localhost:3001
pnpm dev:worker               # (another terminal) email queue worker; mail lands in http://localhost:8025
pnpm verify                   # lint, typecheck, test and build, the same checks CI runs
pnpm build && pnpm e2e        # Playwright journeys (ar/en, desktop + 360 px) against the running services
```

| Path              | What                                                      |
| ----------------- | --------------------------------------------------------- |
| `apps/api`        | NestJS API (`main.http.ts`) and worker (`main.worker.ts`) |
| `apps/web`        | Next.js app (Arabic RTL default, English LTR)             |
| `packages/config` | Shared TypeScript and ESLint configuration                |
| `docs/`           | Product and architecture documents                        |

## Design documents

| Document                                                      | Contents                                                                                                    |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| [PRD v1](docs/prd/prd-v1.md)                                  | Scope, state machines, requirements with Given/When/Then acceptance scenarios per feature ID                |
| [Architecture v1](docs/architecture/architecture-v1.md)       | Modules, isolation model, permission matrix, ERD with constraints and indexes, API inventory, screens, NFRs |
| [Implementation plan v1](docs/plan/implementation-plan-v1.md) | Vertical slices, phase gates, test plan, demo data plan                                                     |
| [ADRs](docs/adr/README.md)                                    | 12 architecture decision records                                                                            |
| [Decision register](docs/decisions/decision-register.md)      | Every business rule decision, with options, trade-offs and dates                                            |
| [Phase 0 analysis](docs/phase-0/phase-0-analysis.md)          | Requirements traceability, contradictions, gaps, risks                                                      |

## Roadmap

- [x] Phase 0 — Business analysis and decisions
- [x] PRD, architecture and implementation plan approved
- [ ] Phase 1 — Foundation: monorepo, auth, workspaces and roles, isolation, media pipeline, CI/CD
- [ ] Phase 2 — Marketplace: listings, moderation, search and map, inquiries
- [ ] Phase 3 — Core operations: properties, units, tenants, leases and charge schedules
- [ ] Phase 4 — Finance and maintenance: payments, expenses, reports, maintenance, notifications, tenant portal
- [ ] Public demo with synthetic data and one demo account per role

## Notes

All demo data is synthetic. External providers run in sandbox or test mode, and no real money moves through the system. Brand, copy and design are original.

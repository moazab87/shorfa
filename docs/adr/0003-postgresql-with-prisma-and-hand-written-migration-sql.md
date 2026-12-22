# ADR-0003: PostgreSQL with Prisma and hand-written migration SQL

- **Status:** Accepted 2026-12-21 (basis: D12.a, C01).
- **Date:** 2026-12-21

## Context
Key invariants (no overlapping leases, isolation, no over-allocation) are safest in the database; Prisma's schema language cannot express exclusion constraints, partial indexes in all forms, RLS or triggers.

## Decision
PostgreSQL with extensions citext, pg_trgm, btree_gist, postgis. Prisma for schema, client and migrations; every migration is reviewed SQL, and constraints Prisma cannot express are added by editing the generated migration (custom migration SQL). Money `numeric(14,2)`; business dates `date`; instants `timestamptz`. Forward-only migrations, expand/contract for breaking changes.

## Consequences
- **Positive:** Strong integrity guarantees with a productive ORM.
- **Negative / follow-up:** Some schema lives only in SQL; a schema test verifies that expected constraints and policies exist after migration.

## Addendum — implementation in slice F3 (2026-12-22)
- **Versions:** Prisma 7.10.1 (`prisma`, `@prisma/client`, `@prisma/adapter-pg`), node-postgres 8.23.1. npm's `latest` tag for Prisma pointed to an 8.0 release candidate, which is not used.
- **Prisma 7 layout:** `apps/api/prisma.config.ts` (schema and migrations paths, `MIGRATION_DATABASE_URL`; Prisma 7 does not read `.env`, so the config loads the root `.env` outside production). Generator `prisma-client` with ESM output to `apps/api/src/generated/prisma` (git-ignored; a Turborepo `generate` task runs before lint, typecheck, test and build). The runtime client uses the `pg` driver adapter over a pool the API owns (size, statement timeout and application name from env).
- **Roles and bootstrap:** `pnpm db:bootstrap` (`apps/api/scripts/db-bootstrap.ts`) runs once per environment as the PostgreSQL superuser and is idempotent. It creates `app_migrator` (owns the database and schema; `CREATEDB` outside production only, for the shadow database of `prisma migrate dev`), `app_user` (no `BYPASSRLS`) and `app_system` (`BYPASSRLS`) from the three database URLs, creates the application database and limits `CONNECT` to these roles. The superuser URL is used by nothing else.
- **Extensions:** PostGIS can only be created by a superuser, so the bootstrap installs citext, pg_trgm, btree_gist and postgis in `template1` and in the application database; shadow databases inherit them. The baseline migration repeats `CREATE EXTENSION IF NOT EXISTS` as a documented requirement. `public.spatial_ref_sys` is declared an external table (Prisma 7 `tables.external`) so migrations never try to drop it.
- **Migrations:** run as `app_migrator` only; the baseline migration refuses any other role. Default privileges give `app_user` and `app_system` `SELECT, INSERT, UPDATE, DELETE` on future tables and nothing else; append-only tables revoke `UPDATE`/`DELETE` in their own migration. New migrations: `pnpm --filter @shorfa/api db:migrate:new <name>` (creates without applying), edit the SQL, then `db:migrate:dev`; deployments run `db:migrate` (`prisma migrate deploy`).
- **Shared SQL:** `normalize_ar_en(text)` (IMMUTABLE) with its TypeScript twin `apps/api/src/platform/text/normalize-ar-en.ts`. It lower-cases A–Z only (no locale-dependent `lower()`) and uses the exact JavaScript `\s` whitespace set, so both give identical output; a database test compares them on fixed and 500 fuzzed inputs.
- **UUIDv7 (decided in F4, 2026-12-22):** primary keys default to PostgreSQL 18's built-in `uuidv7()` (`@default(dbgenerated("uuidv7()")) @db.Uuid`); no extension or application-side generator is needed.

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

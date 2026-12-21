# ADR-0006: Money, dates and time zones

- **Status:** Accepted 2026-12-21 (basis: D05.j, D16.a, NFR-12, K03, K10).
- **Date:** 2026-12-21

## Context
Rent schedules, overdue status and reports are wrong if money uses floats or dates use instants.

## Decision
Money is `numeric(14,2)` in the DB, a decimal type in code (Prisma Decimal / decimal library) and a decimal string in JSON. Half-up rounding only where the system generates amounts (proration, escalation). Lease, due and expense dates are `date`. Each workspace has a time zone (default Africa/Cairo); the business date is computed from it by one `Clock` service injected everywhere (testable). Timestamps stored in UTC.

## Consequences
- **Positive:** Exact amounts; correct behavior across DST changes and month ends.
- **Negative / follow-up:** Conversions at the edges need care; a lint rule bans `number` types on money DTO fields.

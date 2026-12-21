# ADR-0007: Background jobs with BullMQ on Redis

- **Status:** Accepted 2026-12-21 (basis: Spec §16, NFR-07).
- **Date:** 2026-12-21

## Context
Reminders, expiry, media processing, exports and anonymization need durable, retried, deduplicated execution with a schedule.

## Decision
BullMQ queues processed by the worker entrypoint. Deterministic job IDs and DB dedupe keys make handlers idempotent; exponential backoff up to 5 attempts; failed jobs visible and retryable in admin. Workspace-time schedules run hourly and process workspaces whose local slot has arrived. The database, not Redis, is the source of truth: any lost queue state is re-derivable.

## Consequences
- **Positive:** Uses Redis already needed for sessions; mature Node library.
- **Negative / follow-up:** Exact library version and scheduler API confirmed against docs in F1.

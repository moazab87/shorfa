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

## Addendum — first queue in slice F4 (2026-12-22)
BullMQ 6.9.0 (ioredis is an optional peer in v6 and is installed explicitly). The first queue, `email`, carries transactional email from the API to the worker, which renders the template and sends it with Nodemailer 10.6.10 over SMTP (Mailpit locally). Five attempts with exponential backoff from 10 s; completed jobs are removed at once because their payload can hold a single-use link; failed jobs are kept 7 days. Logs name the template, never the recipient or the link. Delivery rows (`notification_deliveries`) and admin-editable templates come with the notifications slice; F4 templates are code-defined in Arabic and English.

# ADR-0010: REST API /api/v1 with generated OpenAPI and client

- **Status:** Accepted 2026-12-21 (basis: Spec §18, NFR-11).
- **Date:** 2026-12-21

## Context
The web app and a future mobile app need a stable, documented contract.

## Decision
REST under `/api/v1`, grouped as public, auth, me, workspace (`/workspaces/{id}/...`), portal and admin. OpenAPI generated from NestJS decorators; `packages/api-client` generated from it in CI. One error envelope with stable codes; cursor pagination (page numbers for public search); `Idempotency-Key` required on money and lease state changes; optimistic locking with `If-Match`. Only additive changes inside v1, checked by an OpenAPI diff in CI.

## Consequences
- **Positive:** Type-safe frontend; documented contract for reviewers.
- **Negative / follow-up:** Decorator discipline needed to keep the generated document complete.

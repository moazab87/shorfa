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

## Addendum — implementation choices in slice F2 (2026-12-22)

Checked against the NestJS 12 docs (validation, OpenAPI, configuration, migration guide).

| Topic | Choice | Why |
|---|---|---|
| Request validation | Zod 4 schemas + NestJS 12's built-in `StandardSchemaValidationPipe` (`@Body({ schema })`, `@Query({ schema })`) | One schema gives runtime validation, the TypeScript type and the OpenAPI schema. `class-validator` remains supported by NestJS but would duplicate each DTO as a class. |
| Unknown fields (architecture §7.1 "forbid unknown properties") | DTO schemas use `z.strictObject(...)` → `400 VALIDATION_FAILED` with an `unrecognized_keys` detail | Same rule as `forbidNonWhitelisted`, expressed in the schema |
| Validation errors | `400 VALIDATION_FAILED`, one `details[]` entry per issue (`field`, `code`, `message`) | Schema/shape problems; `422` stays for business-rule violations |
| Environment validation | `@nestjs/config` `validationSchema` with a Zod schema; process exits on invalid config | NestJS 12 recommends Standard Schema (Zod) for new projects |
| OpenAPI schemas | Named Zod schemas (`.meta({ id })`) converted in one pass into `components.schemas` with `#/components/schemas/*` refs; every operation gets a `default` response referencing `ErrorEnvelope`; operation IDs `<controller><Method>` (e.g. `systemLive`) | A test asserts every `$ref` resolves, so broken refs cannot ship |
| Client generator | `@hey-api/openapi-ts` 0.99.0 (types + SDK + fetch client) | `openapi-typescript` 7.13 (last release Feb 2026) declares TypeScript `^5` only; hey-api supports TypeScript 6 |
| Contract in git | `apps/api/openapi.json` is committed; CI fails if the build regenerates a different file. The generated client is rebuilt on every build and not committed. | Every API change is reviewable as a contract diff |

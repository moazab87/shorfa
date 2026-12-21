# ADR-0001: Monorepo with pnpm workspaces and Turborepo

- **Status:** Accepted 2026-12-21 (basis: D12.e).
- **Date:** 2026-12-21

## Context
API and web must share one API contract and one toolchain; one developer maintains both.

## Decision
One repository: `apps/api` (NestJS), `apps/web` (Next.js), `packages/api-client` (generated from OpenAPI), `packages/config`. pnpm workspaces for dependencies, Turborepo for task caching. Strict TypeScript everywhere. Exact versions of Node LTS, pnpm, frameworks and libraries are chosen from current official docs at slice F1 and pinned (no ranges) in package manifests and Docker images.

## Consequences
- **Positive:** Contract changes and their consumers land in one PR; CI builds only what changed. Separate repos (rejected) would need a published client package and version coordination.
- **Negative / follow-up:** Monorepo tooling adds setup work in F1.

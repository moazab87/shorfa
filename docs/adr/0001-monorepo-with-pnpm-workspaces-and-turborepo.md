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

## Addendum — versions pinned in slice F1 (2026-12-22)

Checked against the npm registry, Docker Hub and the official NestJS 12 migration guide. Exact versions, no ranges (`save-exact=true`).

| Area | Pinned | Note |
|---|---|---|
| Node.js | 26.15.1 (LTS) | `.nvmrc`, `engines` |
| pnpm | 12.30.1 | `packageManager`; build scripts allowed only for `@swc/core`, `@parcel/watcher` |
| Turborepo | 2.11.17 | |
| TypeScript | 6.0.3 | 7.x is out, but typescript-eslint 8.77 and eslint-config-next 16.5 support `<6.1` |
| ESLint | 9.39.5 | 10.x is out, but eslint-config-next's plugins (react, jsx-a11y, import) support ≤ 9. Revisit when they support 10. |
| typescript-eslint | 8.77.0 | |
| Prettier | 3.10.3 | |
| NestJS | 12.7.4 (CLI 12.0.15) | **ESM-only packages**: the API is an ESM package (`"type": "module"`, `.js` extensions on relative imports), as the NestJS 12 migration guide recommends for new projects |
| Next.js / React | 16.5.3 / 19.3.1 | web package is ESM too |
| Test runner | Vitest 5.1.2 everywhere; `unplugin-swc` 2.0.0 + `@swc/core` 1.16.32 for NestJS decorator metadata | Decides the plan's "Jest or Vitest" question. NestJS 12 defaults new ESM projects to Vitest; Jest cannot load the ESM-only packages in our setup. |
| Prisma | 7.10.1 (installed in F3) | npm `latest` tag points to 8.0.0-rc.45; the stable 7.x line is used |
| Dev images | postgis/postgis:18-3.7 · redis:8.8.6 · chrislusf/seaweedfs:4.59 · axllent/mailpit:v1.35.1 · clamav/clamav:1.5.5-debian | MinIO no longer publishes community images, so SeaweedFS provides the local S3 API |
| GitHub Actions | checkout v7.0.1, setup-node v7.2.0, pnpm/action-setup v6.1.1 | pinned by commit SHA |

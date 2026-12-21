# Slice F1 — Repo & toolchain

**Date:** 2026-12-22 · **Branch:** `feat/f1-repo-toolchain` · **Plan ref:** implementation plan §2, ADR-0001

## Scope delivered
- pnpm + Turborepo monorepo: `apps/api`, `apps/web`, `packages/config`.
- Shared strict TypeScript configs (base / Nest / Next) and type-aware ESLint configs (base / Nest / Next); Prettier; EditorConfig; Husky + lint-staged pre-commit.
- `apps/api`: NestJS 12 as an ESM package, HTTP entrypoint (`/api/v1` global prefix, `/health/live` outside it) and worker entrypoint (empty application context for now). Vitest + unplugin-swc.
- `apps/web`: Next.js 16, `[locale]` route segment with `ar` (RTL, default; `/` redirects to `/ar`) and `en` (LTR), unknown locales return 404, logical CSS properties. Vitest.
- `compose.yaml` for local services: PostgreSQL 18 + PostGIS 3.7, Redis 8.8 (AOF), SeaweedFS S3 gateway, Mailpit, ClamAV (profile `scan`). Ports bound to 127.0.0.1; credentials only from `.env` (`.env.example` committed).
- GitHub Actions CI: install (frozen lockfile), format check, lint, typecheck, test, build, compose validation; actions pinned by SHA; read-only token.
- Versions pinned exactly and recorded in the ADR-0001 addendum.

## Decisions made during the slice (within the approved plan)
| Topic | Outcome | Why |
|---|---|---|
| Test runner (plan §7.1 left "Jest or Vitest" open) | Vitest everywhere | NestJS 12 packages are ESM-only; the NestJS 12 guide defaults new ESM projects to Vitest; Jest failed to load them here |
| API module format | ESM (`"type": "module"`, `.js` relative imports) | NestJS 12 migration guide for new projects |
| TypeScript | 6.0.3, not 7.x | typescript-eslint / eslint-config-next support `<6.1` |
| ESLint | 9.39.5, not 10.x | eslint-config-next plugins support ≤ 9 |
| Prisma | 7.10.1 stable (installed in F3) | npm `latest` tag is an 8.0 RC |
| Local S3 | SeaweedFS | MinIO stopped publishing community images |
| Prettier scope | excludes `docs/` and `CLAUDE.md` | keeps approved documents verbatim |

## Commands run and results
| Command | Result |
|---|---|
| `pnpm install` | OK; no peer dependency issues; build scripts allowed only for `@swc/core`, `@parcel/watcher` |
| `pnpm verify --force` (lint, typecheck, test, build — uncached) | 8/8 tasks successful |
| `pnpm format:check` | all files formatted |
| Tests | API: 3 passed (unit + 2 HTTP); web: 3 passed |
| `docker compose config -q` | valid |
| `docker compose up -d --wait postgres redis s3 mailpit` | all healthy |
| Service smoke checks | PostgreSQL 18.7 with postgis 3.7.0, pg_trgm, btree_gist, citext available; Redis PONG; S3 rejects unsigned requests (403) and accepts signed bucket create/list/delete; Mailpit v1.35.1 API up |
| Built API (`node dist/main.http.js`) | `/health/live` → `{"status":"ok"}`; `/api/v1/x` → 404 |
| Built web (`next start`) | `/` → 307 `/ar`; `/ar` → `<html lang="ar" dir="rtl">`; `/en` → `<html lang="en" dir="ltr">`; `/fr` → 404 |

## Definition of done (plan §1.1) — F1 applicability
- Acceptance scenarios: none assigned to F1 (toolchain slice); baseline tests in place. ✅
- Isolation suite: no scoped endpoints yet; generator arrives in F5. n/a
- lint / typecheck / test / build: green locally and in GitHub Actions on PR #1 (run 50910838918, 39 s). ✅
- Migrations, OpenAPI, permissions, audit: start in F2–F5. n/a
- ar/en screens: placeholder page checked in both directions; full a11y checks start with real screens (F4). partial
- Demo seed: starts with F3/F5. n/a

## Known issues and follow-ups
1. ESLint 9 is reported as deprecated by pnpm; move to 10 when eslint-config-next's plugins support it.
2. pnpm 12's minimum-release-age policy auto-added `minimumReleaseAgeExclude` entries for packages released in the last days (NestJS 12.7.4, typescript-eslint 8.77.0, globals 17.15.1). Remove them once those versions age past the policy window.
3. Local machine already uses ports 5432 and 6379, so the local `.env` uses 55432 and 56379 (the committed `.env.example` keeps the defaults).
4. The worker entrypoint only boots; queues arrive in F2/F7.

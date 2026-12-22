# Shorfa (شُرفة) — Real Estate Management & Marketplace SaaS

Original real estate marketplace + property management SaaS, built as a production-grade portfolio project. NestJS backend and Next.js frontend are mandatory.

## Status

- Phase 0 (business analysis) is done. The owner accepted all recommended decisions on 2026-12-21.
- 2026-12-21: the owner approved PRD v1 (`docs/prd/prd-v1.md`), the architecture (`docs/architecture/architecture-v1.md`), the implementation plan (`docs/plan/implementation-plan-v1.md`), ADR-0001…0012 (`docs/adr/`) and all PRD-Pxx / ARCH-Pxx proposals. Product name: **Shorfa** (D15).
- Done: F1 (repo and toolchain), F2 (API platform), F3 (database baseline and RLS spike), F4 (identity). Progress is tracked in `docs/progress/checklist.md`.
- **Next:** Phase 1, slice F5 (workspaces and IAM). Build slices in plan order. Each slice follows the definition of done in the plan §1.1 and ends with a report in `docs/progress/`.
- Owner inputs needed only before slice F8: VPS with SSH, domain, object storage credentials, GitHub repository.

## Sources of truth

- Approved R1 design: `docs/prd/prd-v1.md`, `docs/architecture/architecture-v1.md`, `docs/plan/implementation-plan-v1.md`, `docs/adr/`.
- Spec (primary requirements): `docs/spec/specification-v1.0.pdf`, 24 pages. Read it with page ranges.
- Phase 0 analysis: `docs/phase-0/phase-0-analysis.md`. Feature IDs `Mxx-Fyy`, contradictions `Cxx`, gaps `Gxx`, risks `Kxx`.
- Decisions: `docs/decisions/decision-register.md`. Check it before applying any business rule. Never encode a pending decision. Record each new decision there with its date.

## Accepted key decisions (summary; the register is authoritative)

- Purpose: portfolio built to production standards. External providers in sandbox/test mode only; no real money.
- Release 1 = spec phases 1–4: Foundation, Marketplace, Core operations, Finance & maintenance. Deferred: subscriptions, developer projects, services and purchase leads, calculators, AI assistant, CMS, featured listings, online rent payment.
- PostgreSQL + Prisma. Exclusion constraints, RLS policies and extensions go in customized migration SQL.
- Personal and organization workspaces with multi-membership and a role per workspace.
- Email + password auth with email verification; opaque Redis sessions in httpOnly cookies.
- Monorepo with pnpm workspaces + Turborepo: `apps/api` (NestJS, HTTP and worker entrypoints), `apps/web` (one Next.js app with route groups), `packages/api-client` (generated from OpenAPI), `packages/config`.
- Market: Egypt. Arabic default plus English (RTL/LTR), EGP, `Africa/Cairo`.
- Deployment: one VPS running Docker Compose.

## Working rules (spec §22)

- Build one approved vertical slice at a time, starting with Foundation. Each slice includes migrations, API validation, authorization, frontend integration, error states and tests. Run lint, typecheck, tests and build before calling it done.
- Never mock successful payments, legal signatures, valuations or production AI. Never hardcode secrets, plan limits or business configuration.
- When blocked, name the exact missing requirement or credential, stop that integration, and continue only with safe independent work.
- Report the files changed, the commands and tests run, and any remaining issues.
- Check current official docs before choosing versions or writing library-specific code. Pin exact versions in Phase 1.
- A phase is not done because its screens render. It needs functional acceptance, security checks and data integrity.
- Original identity only. Do not copy the reference product's brand, text, layouts or data.

## Communication

- The owner writes in Egyptian Arabic. Reply in Egyptian Arabic and keep technical terms in English.
- Write project documents in English.

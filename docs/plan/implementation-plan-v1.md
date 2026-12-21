# Implementation Plan v1 — Release 1

**Version:** 1.0 · **Status:** Approved by the owner on 2026-12-21 · **Date:** 2026-12-21
**Inputs:** `docs/prd/prd-v1.md`, `docs/architecture/architecture-v1.md`, `docs/adr/`, spec §20 and §22.

---

## 1. Principles

1. **Vertical slices.** Each slice ships migrations, API (validation, authorization, idempotency where needed), frontend screens in Arabic and English, error/empty/loading states, audit events, tests, OpenAPI update and demo seed data. Nothing is "done" because its screens render (spec §20).
2. **One slice at a time**, in the order below. A slice starts only after the previous slice's definition of done is met. Each slice ends with a short report: files changed, commands and tests run, remaining issues (CLAUDE.md).
3. **No pending decision is encoded.** If a slice reaches a rule that is not in the register or the approved PRD, work on that rule stops and the question comes to you; independent work continues.
4. **No mocked successes.** Email in development goes to a local SMTP catcher (real delivery path, fake inbox). No payment, signature, valuation or AI is faked.
5. **Versions** are checked against official docs and pinned exactly in slice F1 (ADR-0001).

### 1.1 Slice definition of done (applies to every slice)
- [ ] Acceptance scenarios for the slice's feature IDs automated and green.
- [ ] Isolation suite covers every new scoped endpoint.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` pass locally and in CI; E2E for the slice passes.
- [ ] Migrations reviewed (constraints, indexes, RLS policy for new workspace tables); forward-only.
- [ ] OpenAPI regenerated; `packages/api-client` rebuilt; web compiles against it.
- [ ] Permissions verified against the matrix (architecture §4.3) with tests for allowed and denied roles.
- [ ] Audit events for the slice's actions exist and contain no secrets.
- [ ] Screens checked in `ar` (RTL) and `en` (LTR) at 360 px and desktop; axe has no serious/critical violations.
- [ ] Demo seed updated; slice report written to `docs/progress/` and the progress checklist updated.

Size legend (relative effort, not calendar time): **S** small · **M** medium · **L** large.

---

## 2. Phase 1 — Foundation

**Goal:** a deployable skeleton where users sign up, create workspaces, invite teammates with roles, and where cross-workspace access is provably blocked.

| Slice | Content | Feature IDs / refs | Size |
|---|---|---|---|
| F1 Repo & toolchain | Check official docs; pin Node LTS, pnpm, Turborepo, NestJS, Next.js, Prisma, PostgreSQL/PostGIS, Redis, BullMQ, test tools. Monorepo, strict TS, ESLint/Prettier, commit hooks, `docker compose` for dev (postgres+postgis, redis, S3-compatible store, SMTP catcher, clamav). CI: lint, typecheck, test, build. | D12.e, ADR-0001 | M |
| F2 API platform | Config validation (fail fast), pino logging with redaction + request ID, error envelope and codes, DTO validation (whitelist/forbid), pagination helpers, rate-limit module, i18n for messages, OpenAPI generation, health endpoints, HTTP + worker entrypoints, api-client generation pipeline. | NFR-02, 04, 07, 11 | M |
| F3 Database baseline & RLS spike | Prisma setup; idempotency interceptor + `idempotency_records` table (moved from F2 on 2026-12-22: it needs the database); migration workflow with hand-written SQL; extensions (citext, pg_trgm, btree_gist, postgis); DB roles `app_migrator`/`app_user`/`app_system`; `normalize_ar_en` function; RLS helper + Prisma extension; **spike:** measure overhead with pooling, verify fail-closed and no leakage across pooled connections; update ADR-0004 with results. | A-D12.a, K12, ADR-0003/0004 | M |
| F4 Identity | Register, verify email, login/logout/logout-all, Redis sessions, CSRF, password reset, profile, email change, rate limits, security emails (via email adapter + templates), audit. Web: auth screens, account pages, app shell with locale/dir switching and original design tokens. | M01-F01–F05, F07 | L |
| F5 Workspaces & IAM | Personal/organization workspaces, settings, roles/permissions seeded as data, memberships, invitations (grant-level rule), accept/revoke, switcher, permission guard, scoped repositories, composite FKs pattern. **Isolation suite generator** from OpenAPI. Web: onboarding, switcher, team screen, settings. | M01-F09–F12, NFR-01 | L |
| F6 Platform admin base | Platform role grants, TOTP 2FA enroll/challenge, admin shell, users/workspaces metadata list, suspend/reactivate (session revocation), audit search. | D19.a, M19-F01 (shell), F02 (suspend), F06, F07 | M |
| F7 Media base | Presigned uploads, quarantine → processing worker (sniffing, WebP variants, EXIF strip, ClamAV), signed downloads, orphan cleanup. Avatar upload as first consumer. | M02-F03 base, NFR-03 | M |
| F8 Delivery | Production Dockerfile (one image for api/worker), web image, demo compose with Caddy TLS, GitHub Actions deploy, migrations job, nightly encrypted backup to object storage, first restore drill script, uptime monitor, error tracking. | D12.b, NFR-08 | M |
| F9 Account deletion | Deletion request/cancel, anonymization job (30 days), sole-owner guard. | M01-F08, D10.e | S |

**Phase 1 gate (spec: "Isolation tests pass")**
- Isolation suite green for every scoped endpoint; RLS fail-closed tests green (query with no setting returns 0 rows; cross-workspace insert rejected by policy and by composite FK).
- Auth security tests green: enumeration, lockout, token single use, session revocation on suspend/reset, CSRF rejection, log redaction.
- Demo environment deployed from CI; backup taken and restored once successfully.
- ADR-0004 updated with RLS spike numbers.

---

## 3. Phase 2 — Marketplace

**Goal:** an advertiser publishes a listing through moderation; a visitor finds it by text, filters and map, saves it, compares it and sends an inquiry the advertiser answers.

| Slice | Content | Feature IDs | Size |
|---|---|---|---|
| M1 Catalogue & geography | Categories, amenities, reason codes, expense categories (system rows), Egypt geography seed (27 governorates + main cities/areas, bilingual) with admin editors. | M19-F03, D16.b | M |
| M2 Listing authoring | Listing CRUD, validation (D02.a), gallery (≤ 20, order, cover), contact preferences, agent ownership/assignment, unit link placeholder (completed in O1), status history. Web: listing wizard, list, preview. | M02-F01, F03, F04, F05 (partial), F08 | L |
| M3 Lifecycle & moderation | State machine incl. material-edit re-review, pause/resume/archive; admin moderation queue with diff, approve/reject with reasons, takedown; listing reports; notifications (in-app store minimal + email) for decisions. | M02-F02, F09, F10, M19-F02 | M |
| M4 Public search | Search API (filters, normalization, FTS + trigram, sort, paging), map bbox + clustering, public list/map pages with SSR, Arabic query corpus tests. | M03-F01–F03 | L |
| M5 Detail, SEO, favorites, compare | Detail page (SSR, approximate pin), metadata, hreflang, sitemap job, 410 for archived, favorites, compare (browser storage), contact reveal with logging and limits. | M03-F04–F06, F09, M02-F04 | M |
| M6 Inquiries | Inquiry submission (consent, dedupe, rate limit), inbox with statuses and notes, sender's "my inquiries", notifications. | M03-F07, F08 | M |

**Phase 2 gate (spec: "Publish/search E2E passes")**
- E2E: owner creates listing → submits → moderator approves → visitor finds it by Arabic text, by filters and on the map → opens detail → signs in → favorites, compares, sends inquiry → advertiser sees and updates it. Same flow in English.
- Security: unpublished listings never appear publicly (API and sitemap); phone never in anonymous responses; upload abuse cases rejected; agent sees only own listings/inquiries.
- Search performance smoke test on 50k seeded listings meets p95 < 500 ms locally (full load test in R1 gate).

---

## 4. Phase 3 — Core operations

**Goal:** properties, units, tenants and leases with correct, exactly-once charge schedules and full history.

| Slice | Content | Feature IDs | Size |
|---|---|---|---|
| O1 Properties & units | Properties (types incl. standalone single-unit trigger), units (codes, availability rules), archive rules, supervisor assignments, property summary (permission-filtered), occupancy calculation, advertise-from-unit (completes M02-F05). | M04-F01–F05, F08, F09 (part) | L |
| O2 Documents | Versioned private documents for properties (lease and tenant reuse it), scan-gated download. | M04-F07 | S |
| O3 Tenants | Tenant records, search (normalized), ID documents with restricted permission, tenant page shell. | M06-F01–F03 | M |
| O4 Lease drafting | Lease draft CRUD, parties (primary/co/guarantor), validation, draft deletion, activation-check dry run with schedule preview, print summary. | M07-F01, F02, F03 (part), F10, F12 | M |
| O5 Activation & schedule | Charge schedule generator (pure function, table-driven tests: frequencies, anchors, month-end clamp, leap years, proration, escalation, billing start, deposit, opening balance); activation transaction (lease + charges + listing auto-pause + audit) with idempotency, exclusion constraint, concurrency tests. | M07-F04–F06, M08-F01, M02-F06 | L |
| O6 Renewal, termination, expiry | Renewal successor, termination with cancellation adjustments, expiry job, expiring views, occupancy after termination. | M07-F07–F09 | M |
| O7 Tenant portal access | Portal invitation (email-bound), acceptance, revoke, read-only after expiry; portal shell with tenancy picker and lease views. | M06-F04, F06 (leases), F11 | M |

**Phase 3 gate (spec: "Transactional activation tests pass")**
- Concurrency: N parallel activations of one lease → 1 success, 1 schedule. Parallel activations of overlapping leases on one unit → 1 success; direct SQL insert of an overlapping active lease rejected by the exclusion constraint.
- Failure injection: an error after charge insert rolls back lease status and listing pause.
- Schedule table tests green (≥ 40 cases), including 29–31 day anchors and Feb in leap/non-leap years.
- Portal isolation: a tenant cannot read another tenant's lease in the same or another workspace.

---

## 5. Phase 4 — Finance & maintenance

**Goal:** money recorded, allocated, corrected and reported to the cent; maintenance run end to end; notifications and dashboard; tenant portal complete.

| Slice | Content | Feature IDs | Size |
|---|---|---|---|
| R1 Receivables views & manual charges | Charge list with derived status (grace, business date), manual charges, adjustments (reducing only), tenant and lease balances. | M08-F01, F04–F06 (adjustments), M09-F01, M06-F05 | M |
| R2 Payments & allocations | Record payment (idempotent, unique reference), allocation proposal and editor, row-locked allocation, gapless receipts, printable receipt, reversal, tenant credit application. | M08-F02–F04, F06, F07 | L |
| R3 Refunds & deposits | Refunds against credit or paid deposit, deposit retention, reporting treatment. | M08-F10 | S |
| R4 Expenses | Categories (system + workspace), expenses by scope with evidence, void + re-record. | M09-F02, F04 (part), F05 | M |
| R5 Maintenance | Tickets (staff + portal), SLA due-by, workflow with events, assignment/reassignment, vendor text, internal vs public events, cost approval, expense link, views and overdue. | M11-F01–F09 (part), M06-F07, M09-F03 | L |
| R6 Notifications | Notification center, preferences, email deliveries with retries, template management in admin, reminder/expiry/overdue jobs with dedupe, digest. | M16-F01–F04 (part), M06-F08, M11-F08, M19-F05 (templates) | M |
| R7 Reports & exports | Statements (unit/property/tenant/lease), collected, outstanding, overdue (as-of cutoff), cash flow, NOR, occupancy, expiries; CSV exports via worker; drill-downs. | M10-F01–F07, F09, M08-F08 | L |
| R8 Dashboard | Permission-filtered widgets reconciled to reports. | M10-F08, M04-F03 (finance widgets) | M |
| R9 Portal completion & support | Portal charges, payments, receipts, maintenance, payment instructions, notifications; support/data request form; public contact form; admin support queue. | M06-F06, F10, M18-F02, M19-F05 (support) | M |
| R10 Finance reconciliation job | Nightly recompute of denormalized totals vs detail rows, alerting. | K03, K04 | S |

**Phase 4 gate (spec: "Financial reconciliation tests pass")**
- Reconciliation suite on a generated portfolio (hundreds of leases, random payments, partial allocations, reversals, adjustments, refunds, terminations): for every unit, lease, tenant and property and every month, statement formula holds to the cent; dashboard = reports = sum of rows; reconciliation job reports zero differences.
- Concurrency: parallel allocations to one charge never exceed it; 50 parallel payments get gapless receipt numbers.
- Overdue boundary tests across Cairo DST changes.
- E2E: lease activation → reminder → tenant reports repair → staff resolves and closes with approved cost → accountant records expense → payment recorded and allocated → statement and dashboard reflect it → tenant sees receipt in portal.

---

## 6. Release 1 gate (launch of the public demo)

Spec phase 7 activities limited to what R1 needs:
1. Full regression: all acceptance scenarios, isolation, E2E in both languages.
2. Load test on demo-size data (D12.d) with recorded results; fix or report any target missed — no invented numbers.
3. Threat review (STRIDE pass over auth, workspace isolation, uploads, finance, admin) and dependency/secret scans clean of critical/high.
4. Restore drill within RTO 4 h, documented.
5. Runbook: deploy, rollback, restore, rotate secrets, reset demo, handle failed jobs.
6. Demo data and demo accounts live; nightly reset verified; demo banner and legal pages published.
7. Release notes, screenshots (ar/en), known limitations.

---

## 7. Test plan

### 7.1 Levels and tools (tools confirmed and pinned in F1)
| Level | Scope | Tooling (planned) | Runs |
|---|---|---|---|
| Unit | Pure domain logic: money, schedule generator, proration, escalation, status machines (listing, lease, ticket, charge status), permission matrix, normalization, overdue logic | Jest (NestJS default) or Vitest — decided in F1 | every commit |
| Integration | Services + real PostgreSQL/Redis (Testcontainers): constraints, RLS, transactions, rollbacks, idempotency, row locks, jobs | Jest/Vitest + Testcontainers + Supertest | every commit |
| Isolation | Generated from OpenAPI: every scoped endpoint × foreign workspace × path/query/body IDs; portal cross-tenant; agent/supervisor/maintenance scope | custom generator over integration harness | every commit; build fails on uncovered endpoint |
| Contract | OpenAPI diff (no breaking changes in v1), generated client compiles in web | openapi diff tool | every PR |
| E2E | Critical journeys per phase gate in `ar` and `en`, desktop + 360 px | Playwright | every PR (smoke), nightly (full) |
| Accessibility | axe checks on every E2E page; manual keyboard pass per slice | @axe-core/playwright | with E2E |
| Security | Auth abuse, CSRF, rate limits, upload abuse, IDOR (isolation suite), headers, log redaction, CSV injection | integration + E2E + scripted checks | every PR; threat review at R1 gate |
| Performance | Search, management lists, reports on demo-size data | k6 (planned) | before R1 gate; smoke per phase |
| Reconciliation | Property-based / generated finance scenarios with invariant checks | fast-check (planned) | every commit (small), nightly (large) |

### 7.2 Mandatory suites (from spec §19 and K-risks)
- Money: decimal arithmetic, rounding half-up, no floats anywhere (lint rule banning `Number` on money DTO fields).
- Charge schedules: table-driven, ≥ 40 cases.
- State transitions: every allowed and every forbidden transition for listings, leases, tickets, inquiries, tenant access.
- DB constraints: each CHECK, UNIQUE, partial UNIQUE, EXCLUDE and composite FK has a test that proves it rejects bad data via direct SQL.
- Concurrency: activation, allocation, receipt numbering, inquiry dedupe, gallery limit.
- Jobs: idempotent re-runs, retries, time-zone slotting.
- Isolation: as above.

### 7.3 Coverage targets (proposal)
Domain modules `leases`, `receivables`, `payments`, `reports`: ≥ 90 % line and branch coverage. Whole API: ≥ 80 % lines. Coverage is a floor, not the goal; the acceptance scenarios are the goal.

### 7.4 Test data
- Deterministic factories per entity; fixed clock injected (`Clock` service) so date logic is testable; workspace time zone set explicitly in tests.

---

## 8. Demo data plan (D13.b)

| Item | Plan |
|---|---|
| Source | Synthetic only, generated by a deterministic seeder (fixed random seed) with Arabic and English fake names, Egyptian-format fake phone numbers from a reserved/fake range, `example.com`-style emails for demo users. No real people, addresses or photos of identifiable people. |
| Images | Original or openly licensed property photos (license recorded in `docs/assets-licenses.md`), or generated placeholders. Nothing from the reference product. |
| Accounts | One per role, password shown on the demo sign-in page: Owner (personal workspace), Company Owner, Admin, Manager, Accountant, Supervisor, Maintenance, Agent, Tenant (portal, two tenancies), Moderator, Support, Super Admin (2FA with a published demo TOTP seed, demo only). |
| Scenarios | **Demo Property Management Co.** (organization; clearly fictional name chosen so it cannot be mistaken for a real company): 3 properties (a building with 24 units, a compound with 12 villas, a standalone shop), 30 leases with 2 years of history: on-time payers, partial payers, overdue tenants, a terminated lease with cancellations, a renewal chain, a deposit refunded and one partly retained, expenses across categories, tickets in every state including overdue. **Independent owner** (personal): 2 apartments, 1 lease, 2 published listings. **Broker** (personal): 15 listings in various states incl. rejected and paused; inquiries in all statuses. **Marketplace:** ~300 published listings across governorates for search and map. |
| Volume seed (separate) | Load-test generator reaching D12.d volumes; never used on the public demo. |
| Reset | Nightly 04:00 Cairo on the demo environment only: truncate and reseed; dates shifted relative to "today" so dues and overdue states stay realistic. |
| Safety | Demo outbound email only to addresses that signed up and verified on the demo; seeded users' emails are undeliverable domains; demo banner on all pages; sign-up allowed but data wiped nightly (stated on the page). |

---

## 9. Progress tracking and reporting

- `docs/progress/checklist.md` — every slice with its status and gate status.
- `docs/progress/slice-<id>.md` — per-slice report: files changed, commands run with results, tests added, open issues, decisions needed.
- New decisions go to `docs/decisions/decision-register.md` with date before code depends on them.
- ADRs updated when a Phase 1 check changes a planned choice (e.g. a library swap).

---

## 10. Risks to the plan

| Risk | Plan response |
|---|---|
| K08 scope for one developer | Strict slice order; deferrals already agreed; L slices may be split further at their start. |
| K12 RLS + Prisma | Spike in F3 before any domain table; fallback documented in ADR-0004 and brought to you if needed. |
| Map / email provider free-tier terms change | Adapters behind interfaces; provider chosen in Phase 1 after checking terms; swapping is configuration. |
| ClamAV memory on a small VPS | Sizing in architecture §13; fallback is scanning on a schedule with documents blocked until scanned (never skipping the scan). |
| Arabic search quality | Query corpus from M4 onward; measurement before adding any search engine (D02.j). |

---

## 11. What I need from you to start Phase 1

1. Approval of the PRD (including proposals PRD-P01…P25 in its §9), the architecture (including ARCH-P01…P07 in its §15) and this plan — or overrides by ID.
2. ~~Product name choice (D15)~~ Done: **Shorfa** (2026-12-21).
3. Before slice F8 only: a VPS with SSH access, a domain, object storage credentials (R2 or S3), and a GitHub repository. Phase 1 slices F1–F7 need none of these.

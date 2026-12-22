# Decision Register

**Project:** Real Estate Management & Marketplace SaaS · **Phase:** 0 complete, Phase 1 next · **Last updated:** 21 Dec 2026

Rules (from spec §21): every pending item lists options, trade-offs, a recommended default, and impact on data, APIs, UX, security and schedule. Nothing marked *Pending* is encoded in code. A recommended default is a proposal, never a discovered feature of the reference product.

**How to answer:** reply "approve all recommended", or list overrides by ID (for example `D02.e: 30 images`, `D05.f: grace 5 days`).

Priority: **P1** blocks Phase 1 · **P2** blocks Phase 2 · **P3** blocks Phase 3 · **P4** blocks Phase 4 · **P5** deferred modules (decide before their phase).

Impact codes: **Data** · **API** · **UX** · **Sec** · **Sched**.

---

## Accepted

| ID | Decision | Value | Date |
|---|---|---|---|
| D13.a | Product purpose | Portfolio, production-grade. Providers in sandbox/test mode only; no real customers or money at launch. | 2026-12-21 |
| D14 | Release 1 scope | Spec phases 1–4. Deferred: M05, M12, M13, M14, M15, M17, M18 CMS, featured listings, online rent payment. | 2026-12-21 |
| D12.a | Database / ORM | PostgreSQL + Prisma; DB constraints, extensions and RLS policies through customized migration SQL. | 2026-12-21 |
| D01.a | Workspace model | Personal + organization workspaces; multi-membership with a role per workspace; verified switching; brokers use a personal workspace. | 2026-12-21 |
| P1–P4 | All decisions in sections P1–P4 below | Accepted as written: each **Recommended** value (and each **Proposed** value in D12.d, D07.a, D10.a, D10.e) is now the approved value. | 2026-12-21 |
| D15 | Product identity | Name: **Shorfa (شُرفة)**, chosen from `docs/identity/name-proposals.md`. Domain, trademark (ITDA classes 36 and 42) and social-handle checks are the owner's. Logo and visual direction still open (needed before Phase 2 UI polish). | 2026-12-21 |
| PRD-P01…P25 | R1 business-rule proposals | Accepted as written in `docs/prd/prd-v1.md` §9. | 2026-12-21 |
| ARCH-P01…P07 | R1 architecture proposals | Accepted as written in `docs/architecture/architecture-v1.md` §15. | 2026-12-21 |
| R1 design | PRD v1, architecture v1, implementation plan v1, ADR-0001…0012 | Approved; application code may start with Phase 1 slice F1. | 2026-12-21 |
| PRD-P26 | Sign-up and enumeration (M01-F01 AC1 vs AC2) | Sign-up creates no session and answers the same for new and existing emails; the user signs in afterwards with restricted access until the email is verified. Owner's choice among: no session (chosen), session at sign-up, sign-in from the verification link. | 2026-12-22 |
| K12 | RLS spike outcome (slice F3) | RLS stays on every workspace table, as approved in ADR-0004. Measured overhead is well inside NFR-09, so the fallback (RLS on finance and tenant tables only) is not needed. Numbers in ADR-0004. | 2026-12-22 |

P5 items (D06, D08, D09, D11) stay open until their modules are scheduled.

---

## P1 — blocks Phase 1 (Foundation)

### D15 — Product identity
- **Question:** Product name, domain, and visual direction (original, not the reference brand).
- **Options:** (1) You provide name and domain. (2) I propose 3 original names with availability left for you to check.
- **Recommended:** (2), then you choose. Until then the code uses a neutral working name.
- **Impact:** UX (copy, logo, colors) · Sched: none if decided before Phase 2 UI.
- **Decided 2026-12-21:** Shorfa (شُرفة). Logo and visual direction still open.

### D16 — Market and locale
- **a. Market:** Egypt · Arabic default + English · single currency EGP per workspace · time zone `Africa/Cairo` · Western digits (0–9) for money and dates in both languages.
  - Alternatives: multi-country/multi-currency from day one (more data and formatting work); Arabic-Indic digits in Arabic UI.
  - **Impact:** Data (currency and time zone on workspace) · UX (formatting, RTL) · Sched: multi-currency adds weeks.
- **b. Geography catalogue:** curated seed of Egypt's 27 governorates plus main cities/areas, bilingual names, editable by platform admin. Alternative: an external geocoding/places API (cost, key, terms).
  - **Impact:** Data (geo tables) · UX (filters, forms).
- **c. Accessibility and browsers:** WCAG 2.2 AA for core flows; last two versions of Chrome, Edge, Firefox, Safari; iOS Safari and Android Chrome; layouts down to 360 px width.
  - **Impact:** UX · tests (axe checks in E2E).

### D01.b — Owner in multiple organizations
- **Recommended:** Yes. Follows from D01.a (multi-membership).

### D01.c — Sign-in method
- **Options:** (1) Email + password with email verification; phone stored, verified later by OTP. (2) Phone OTP, passwordless. (3) Both from day one.
- **Trade-offs:** (2) and (3) need an SMS provider and OTP spend controls now; (1) works with a dev SMTP catcher and a free email provider.
- **Recommended:** (1). Phone OTP added once an SMS sandbox provider is approved.
- **Impact:** Data (`email_verified_at`, `phone_verified_at`) · API (`/auth/register`, `/login`, `/verify-email`, `/password/reset`) · Sec (rate limits, token TTL) · Sched: smallest.

### D01.d — Google / Apple sign-in
- **Options:** (1) Defer. (2) Google in R1. (3) Google + Apple in R1.
- **Trade-offs:** Apple sign-in needs a paid Apple Developer membership; both need account-linking rules.
- **Recommended:** (1) Defer; Google first when approved.
- **Impact:** Data (`identities` table) · Sched: +several days each.

### D01.e — Session strategy
- **Options:** (1) Opaque server-side sessions in Redis; httpOnly, Secure, SameSite=Lax cookie for web; the same token usable as a bearer token for a future mobile app. (2) JWT access token + rotating refresh token in cookies.
- **Trade-offs:** The spec requires deactivation to block active sessions *immediately*: (1) does this by deleting the session; (2) needs a deny-list or short token TTLs.
- **Recommended:** (1). Next.js reaches the API on the same site (reverse-proxied `/api`), so cookies stay first-party. CSRF token on state-changing requests. Proposed timeouts: idle 7 days, absolute 30 days (configurable).
- **Impact:** Data (Redis session store) · API (auth guard) · Sec (revocation, CSRF) · Sched: neutral.

### D01.f — Workspace role catalogue
- **Options:** (1) Fixed roles in R1 as permission bundles. (2) Custom roles per workspace in R1.
- **Recommended:** (1) with roles `OWNER`, `ADMIN`, `MANAGER`, `ACCOUNTANT`, `SUPERVISOR`, `MAINTENANCE`, `AGENT` (broker staff: listings and inquiries only). Permissions stored as data so custom roles can come later. Full matrix delivered with the architecture.
- **Impact:** Data (roles, permissions) · API (guards) · UX (team screen) · Sched: custom roles add about a week.

### D01.g — Property-scoped staff access
- **Recommended:** `OWNER`, `ADMIN`, `MANAGER`, `ACCOUNTANT` are workspace-wide. `SUPERVISOR` sees assigned properties only. `MAINTENANCE` sees assigned tickets only. `AGENT` sees own and assigned listings and their inquiries.
- **Alternative:** every role property-scoped (more flexible, more setup per property).
- **Impact:** Data (property assignments) · API (scoped queries) · Sec (least privilege).

### D01.h — Ownership transfer between workspaces
- **Recommended:** Defer. History is never deleted, so transfer can be added later.

### D12.b — Deployment target
- **Options:** (1) One VPS running Docker Compose (API, worker, web, PostgreSQL, Redis) behind a reverse proxy with automatic TLS; GitHub Actions builds images and deploys. (2) Managed split: web on a Next.js host, API/worker on a container PaaS, managed PostgreSQL and Redis.
- **Trade-offs:** (1) is cheap and predictable and matches the spec's containerized delivery, but you own patching and backups. (2) needs less ops work, costs more once free tiers run out, and some managed PostgreSQL plans restrict extensions.
- **Recommended:** (1). Environments: local, CI, one public demo.
- **Impact:** Sched (Phase 1 CI/CD) · Sec (server hardening) · Ops (backups are yours).

### D12.c — Object storage
- **Recommended:** S3-compatible API everywhere: a local S3-compatible container in development; Cloudflare R2 or AWS S3 for the demo. Separate private and public buckets.
- **Impact:** API (presigned uploads and downloads) · Sec (private documents).

### D12.d — Non-functional targets for the demo (targets, not benchmarks)
- **Proposed:** dataset up to 200 workspaces, 20k units, 50k listings, 500k charges · public search p95 < 500 ms at 20 req/s · management API p95 < 300 ms · uptime best effort · RPO 24 h (daily backups, restore tested) · RTO 4 h.
- **Impact:** load tests, indexes, hosting size.

### D12.e — Repository layout
- **Recommended:** monorepo with pnpm workspaces + Turborepo: `apps/api` (NestJS; HTTP and worker as two entrypoints of one codebase and one image), `apps/web` (one Next.js app with route groups for public, workspace, tenant portal and admin), `packages/api-client` (generated from OpenAPI), `packages/config`. Strict TypeScript. Framework and library versions pinned to current stable releases at Phase 1 after checking their docs.
- **Alternative:** separate repos for API and web (harder contract sharing).
- **Impact:** Sched (Phase 1 setup) · API (shared generated types).

### D13.b — Demo data policy
- **Recommended:** synthetic seed data only (fake names and phone numbers); one demo account per role; public demo reset nightly; no real personal data.
- **Impact:** Data (seeders) · Sec/Legal.

### D19.a — Platform admin roles
- **Recommended:** `SUPER_ADMIN`, `MODERATOR`, `SUPPORT`, separate from workspace roles; TOTP 2FA mandatory for platform roles; admin screens under `/admin` in the same Next.js app, protected by the API.
- **Alternative:** a single admin role (simpler, no least privilege).
- **Impact:** Data · API (platform guard) · Sec · Sched: 2FA adds about 2 days.

---

## P2 — blocks Phase 2 (Marketplace)

### D02.a — Mandatory listing fields
- **Recommended:** title, description, operation (sale/rent), category, price, currency (EGP), rent period (rent only), area m², governorate/city/area, map coordinates, at least 1 image. Rooms and bathrooms required for residential categories only.
- **Impact:** Data (constraints) · API (validation) · UX (form).

### D02.b — Listing and unit linkage
- **Options:** (1) Listing always linked to a unit. (2) Listing linked to an authorized unit or standalone. (3) Always standalone.
- **Recommended:** (2): brokers and sale listings rarely have managed units.
- **Impact:** Data (nullable `unit_id`, ownership check) · API.

### D02.c — Contact visibility
- **Recommended:** in-platform inquiry always available. Phone/WhatsApp optional per listing, revealed only to signed-in users on click; reveals are rate-limited and logged.
- **Alternative:** phone visible to everyone (more leads, more scraping and spam).
- **Impact:** Data (contact reveal log) · Sec (scraping) · UX.

### D02.d — Moderation rules
- **Recommended:** every new listing is reviewed. Material edits to a published listing (price, title, location, media) send it back to `PENDING_REVIEW`. Rejections use a reason catalogue plus free text. No auto-approval in R1.
- **Alternative:** trusted workspaces auto-publish (faster, needs a trust model).
- **Impact:** UX (time to publish) · API (state machine) · Admin workload.

### D02.e — Media limits and scanning
- **Recommended:** up to 20 images per listing; JPEG/PNG/WebP; max 10 MB each; re-encoded to WebP in three sizes with EXIF (including GPS) stripped; no SVG. Video as a YouTube link only. PDFs and documents scanned for malware in a worker before access.
- **Impact:** Data (media objects) · Sec · Cost (storage).

### D02.f — Featured listings
- **Recommended:** deferred with subscriptions (M12). R1 sorting: newest, price, area.

### D02.g — Map provider
- **Options:** (1) MapLibre GL with a free-tier vector tile provider (API key). (2) Leaflet with public OpenStreetMap tiles. (3) Google Maps.
- **Trade-offs:** (2) is free, but the public OSM tile usage policy forbids heavy use; (3) needs billing.
- **Recommended:** (1). No geocoding in R1; the advertiser drops a pin.
- **Impact:** UX · Cost · Sec (key restriction by domain).

### D02.h — Favorites and compare for visitors
- **Recommended:** favorites require sign-in. Compare works without an account (up to 4 listings, kept in the browser).
- **Impact:** API (favorites endpoints auth-only) · UX.

### D02.i — Listing content language
- **Recommended:** title and description in one language chosen by the advertiser (stored with the listing); catalogue values (types, amenities, locations) bilingual. No machine translation.
- **Impact:** Data (`language` field) · Search (both analyzers).

### D02.j — Search engine
- **Recommended:** PostgreSQL full-text search + trigram matching over normalized Arabic/English text; PostGIS for map bounding-box queries. A dedicated search engine only if measurements require it.
- **Impact:** Data (normalized columns, GIN/GiST indexes) · Sched: lowest.

### D02.k — Inquiry handling
- **Recommended:** fields: name, phone/email (prefilled), message, preferred contact method, consent checkbox. Max one open inquiry per user per listing per 24 h. Advertiser inbox statuses `NEW` / `CONTACTED` / `CLOSED`. Advertiser notified in-app and by email.
- **Impact:** Data · API · UX (inbox) · Sec (spam).

### D02.l — Users report listings
- **Recommended:** yes, with a reason catalogue, into the admin moderation queue. No automatic hiding.
- **Impact:** Data · Admin workload.

---

## P3 — blocks Phase 3 (Core operations)

### D03.a — Property hierarchy
- **Recommended:** property types `BUILDING`, `COMPOUND`, `STANDALONE`. A standalone property (villa, shop) automatically gets exactly one unit, so leases always target a unit.
- **Impact:** Data · UX.

### D03.b — Unit code uniqueness
- **Recommended:** unique within its property.

### D03.c — Shared occupancy
- **Recommended:** single occupancy only in R1 (enforced by the exclusion constraint). Room-level renting later.

### D03.d — Reserved units and listing auto-pause
- **Recommended:** no `RESERVED` state in R1. Activating a lease pauses linked rent listings automatically. Ending a lease never republishes automatically; the owner decides.

### D03.e — Co-ownership and owner statements
- **Recommended:** R1 stores an optional owner contact on the property for reference only. Co-ownership shares and owner statements/portal deferred (needed later for managed properties).
- **Impact:** Data (owner tables later) · Sched.

### D03.f — Occupancy denominator
- **Recommended:** `UNAVAILABLE` and `ARCHIVED` units are excluded from the denominator; zero denominator displays "no eligible units".

### D03.g — Bulk import
- **Recommended:** defer CSV import of units and tenants to after R1.

### D04.a — Lease templates and contract output
- **Recommended:** no generated legal contract in R1. Users upload the signed copy; the system offers a printable lease summary clearly labeled as not a contract.
- **Impact:** Legal · Sched (saves template and PDF work).

### D04.b — Activation criteria
- **Recommended:** unit available; no overlap; exactly one primary tenant; start ≤ end; rent > 0; frequency and billing start date set. Signed copy optional (warning only).

### D04.c — Frequencies and due dates
- **Recommended:** monthly, quarterly, semi-annual, annual. Rent payable in advance. Each due date is the start of its period, anchored on the lease start day; days 29–31 clamp to the last day of shorter months.
- **Impact:** charge generator logic and tests.

### D04.d — Proration
- **Options:** (1) No proration; leases must span whole periods. (2) Prorate only a final partial period by actual days.
- **Recommended:** (2).
- **Impact:** charge generator · tests.

### D04.e — Renewal
- **Recommended:** renewal creates a new lease linked to its predecessor, starting the day after it ends; the predecessor becomes `EXPIRED` at its end date. Mid-term amendments (rent change) deferred.

### D04.f — Termination
- **Recommended:** early termination sets an effective date. Unpaid charges for periods after that date are cancelled through audited cancellation adjustments, never deleted. Penalties only as a manual one-off charge.

### D04.g — Registering an existing (backdated) lease
- **Recommended:** at activation the user picks a billing start date (default: lease start). Periods before it are not generated. An optional opening-balance charge captures arrears.
- **Impact:** charge generator · onboarding UX.

### D04.h — Rent escalation
- **Options:** (1) None in R1. (2) Optional fixed annual percentage applied at each lease anniversary, generated at activation.
- **Recommended:** (2): annual increases are common in local leases.

### D04.i — Security deposit
- **Recommended:** recorded as a `DEPOSIT` charge and excluded from rental income. At lease end it is refunded or retained (fully or partly) through a recorded refund or adjustment.

### D04.j — Lease parties
- **Recommended:** exactly one `PRIMARY_TENANT`, zero or more `CO_TENANT`, zero or more `GUARANTOR` (no portal access). One unit per lease.

### D04.k — E-signature
- **Recommended:** none in R1 (spec non-goal).

### D10.b — Tenant portal invitation and post-expiry access
- **Recommended:** invitation-only, by an email link that expires after 7 days and binds the verified user to the tenant record. After a lease ends, the tenant keeps read-only access to their own past leases and receipts until the workspace revokes it.

### D10.c — Tenant identity data
- **Recommended:** minimum record: full name, phone; email optional. No national ID number in R1. Optional ID document upload to private storage with a restricted permission.
- **Impact:** Sec/Legal (data minimization).

---

## P4 — blocks Phase 4 (Finance & maintenance)

### D05.a — Manual collection methods
- **Recommended:** `CASH`, `BANK_TRANSFER`, `CHEQUE`, `CARD_TERMINAL`, `INSTAPAY`, `MOBILE_WALLET`, `OTHER`.

### D05.b — Partial payments and overpayments
- **Recommended:** partial payments allowed. Overpayment stays as an unallocated tenant credit that can be applied to later charges.

### D05.c — Allocation order
- **Recommended:** automatic oldest-due-first, with the accountant able to change the allocation before saving.

### D05.d — Charge adjustments
- **Recommended:** types `DISCOUNT`, `WAIVER`, `CORRECTION`, `CANCELLATION`; reason required; `OWNER`, `ADMIN`, `ACCOUNTANT` only.

### D05.e — Refunds
- **Recommended:** recorded manually (method, reference), linked to the original payment or deposit. No gateway refunds.

### D05.f — Overdue cutoff and grace period
- **Recommended:** a charge is overdue when the business date (workspace time zone) is after due date + grace days. Grace is a workspace setting, default 0.

### D05.g — Late fees
- **Recommended:** no automatic late fees in R1; manual one-off charge allowed.

### D05.h — Online rent payment
- **Recommended:** none in R1. The portal shows payment instructions configured by the workspace. A provider sandbox integration comes after R1 if approved.

### D05.i — Accounting basis
- **Recommended:** cash basis for cash flow and net operating result; a "billed vs collected" view for rent. Not double-entry, not tax bookkeeping.

### D05.j — Currency precision and rounding
- **Recommended:** EGP with 2 decimals; PostgreSQL `numeric(14,2)`; Prisma `Decimal` in code; half-up rounding applied only where amounts are generated (proration, escalation).

### D05.k — Non-rent charges
- **Recommended:** charge types `RENT`, `SERVICE_FEE`, `UTILITY`, `DEPOSIT`, `OTHER`. Non-rent charges are one-off manual charges in R1.

### D05.l — Who records and reverses payments
- **Recommended:** `OWNER`, `ADMIN`, `ACCOUNTANT`. Reversal requires a reason and is audited. No four-eyes approval in R1.

### D05.m — Receipt numbering
- **Recommended:** gapless sequence per workspace per year (for example `RCP-2027-000123`), issued under a row lock.

### D05.n — Expenses
- **Recommended:** system default categories plus workspace-defined ones. No approval workflow in R1 (recorded means approved). Calendar-month periods; no period closing.

### D05.o — Report exports
- **Recommended:** CSV for lists and statements in R1; PDF later.

### D07.a — Maintenance priorities and SLA
- **Recommended:** `LOW`, `MEDIUM`, `HIGH`, `URGENT`. SLA resolution targets are a workspace setting, shown as "due by" with no penalties. Proposed defaults, to approve or change: URGENT 24 h, HIGH 72 h, MEDIUM 7 days, LOW 14 days.
- **Categories:** plumbing, electrical, air conditioning, carpentry, painting, appliances, other.

### D07.b — Closing and reopening tickets
- **Recommended:** `MANAGER` or `SUPERVISOR` closes. The requester can comment that the issue is not fixed; only a manager reopens.

### D07.c — External vendors
- **Recommended:** no vendor accounts in R1; vendor name and phone recorded as text on the assignment.

### D07.d — Maintenance cost approval
- **Recommended:** `MANAGER` approves linking a cost to a ticket; `ACCOUNTANT` records the expense.

### D10.a — Notification channels and catalogue
- **Recommended channels in R1:** in-app + email (dev SMTP catcher locally; a transactional email provider's free tier for the demo). SMS/WhatsApp later through provider adapters in sandbox.
- **Proposed catalogue:** rent due (3 days before and on the due date), overdue (1 day after, then weekly), lease expiry (60 and 30 days before), maintenance status changes, inquiry received, listing approved/rejected. Templates in Arabic and English.
- **Impact:** jobs · templates · preferences.

### D10.d — Platform support access to workspace data
- **Recommended:** none in R1; platform admins see metadata only. Time-boxed, workspace-granted, audited support access later.

### D10.e — Retention and account deletion
- **Proposed:** a deletion request anonymizes the user profile after 30 days; workspace business records (leases, payments) are retained with the personal reference pseudonymized; audit logs kept 1 year; backups kept 30 days.
- **Impact:** Data (anonymization job) · Legal.

### D10.f — Consent
- **Recommended:** separate opt-in for marketing messages; explicit consent to share contact details when sending an inquiry; no non-essential cookies planned, so no cookie banner unless analytics are added.

---

## P5 — deferred modules (decide before their phase)

| ID | Module | Open questions |
|---|---|---|
| D06 | Subscriptions (M12) | Plans and prices; quotas and reset periods; what counts as a "contract" for quota (C10); trial length; upgrades/downgrades and proration; renewal; taxes; refunds; grace period; billing provider (sandbox). |
| D08 | Developer projects (M05) | Same domain as rental units or separate; reservations; sales contracts; installment receivables; sales CRM. |
| D09 | Services and purchase leads (M13–M14) | Service pricing; lead ownership and assignment; SLA; agreements; invoicing; full CRM or not; matching. |
| D11 | Tools, assistant, mobile (M15, M17) | Calculator formulas, data sources and disclaimers; assistant scope and provider; knowledge base; native app scope. |

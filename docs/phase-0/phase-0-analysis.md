# Phase 0 — Business Analysis & Requirements Validation

**Project:** Real Estate Management & Marketplace SaaS (product name: Shorfa, chosen 2026-12-21, D15)
**Source:** *Real Estate Management & Marketplace SaaS — Specification v1.0* (21 Dec 2026, 24 pages), read in full.
**Status:** Reviewed. The product owner accepted all recommended defaults in `decision-register.md` on 21 Dec 2026. Next: PRD v1, system architecture and implementation plan for approval (see §8). No application code has been written.
**Companion file:** `docs/decisions/decision-register.md` (accepted and pending decisions).

---

## 0. How to read this document

| Tag | Meaning |
|---|---|
| **R** | Reference-observed (per spec evidence lines). Not verified against private screens. |
| **P** | Proposed by the spec or by this analysis. Needs owner validation. |
| **D** | Pending decision. No value will be encoded until approved. |
| **A** | Accepted decision (recorded in `decision-register.md`). |

ID schemes: `Mxx-Fyy` features, `NFR-xx` non-functional, `Cxx` contradictions/ambiguities, `Gxx` gaps, `Kxx` risks, `Dxx` decisions (spec D01–D12 kept; sub-items `D01.a`…; new decisions D13+).

Actor codes: **V** visitor/buyer · **RU** registered user · **OW** property owner · **CA** company admin/manager · **BR** broker/developer · **AC** accountant · **SV** supervisor · **TN** tenant · **MS** maintenance staff · **PA** platform admin · **SYS** system/job.

Test codes: **U** unit · **I** integration · **E** end-to-end · **S** security/UX.

**R1 column:** `R1` = in Release 1 (per A-D14: spec phases 1–4) · `Def` = deferred · `TBD` = depends on a pending decision.

---

## 1. Accepted decisions (batch 1, 21 Dec 2026)

| ID | Decision | Accepted value |
|---|---|---|
| D13 | Product purpose | Portfolio project built to production standards. External providers (payments, SMS, WhatsApp) run in sandbox/test mode only. No real customers or money at launch. |
| D14 | Release 1 scope | Spec phases 1–4: Foundation, Marketplace, Core operations, Finance & maintenance. Deferred: subscriptions (M12), developer projects (M05), services & purchase leads (M13–M14), calculators (M15), AI assistant (M17), CMS (M18 content part). |
| D12.a | Database / ORM | PostgreSQL + Prisma. DB-level invariants (exclusion constraints, partial unique indexes, RLS policies, extensions) are added through customized migration SQL. |
| D01.a | Workspace model | Personal and organization workspaces. A user can hold memberships in many workspaces with a role per workspace and switches the active workspace only after membership verification. Independent brokers operate from a personal workspace. |

---

## 2. Confirmed scope summary

### 2.1 Product surfaces

| Surface | Audience | Spec class | R1 |
|---|---|---|---|
| Public marketplace | Visitors, buyers, renters, agents | R | R1 |
| Management workspace | Owners, companies, staff | R | R1 |
| Tenant experience (portal) | Tenants | R (records) / P (portal) | R1 |
| Platform administration | Internal staff | P | R1 (moderation, catalogue, audit) |
| Mobile application | — | R (reference has native apps) | Def — responsive web only; APIs kept mobile-ready |

### 2.2 Core capabilities in R1
Marketplace (listings, moderation, search, map, favorites, compare, inquiries) · Property operations (properties, units, tenants, lease lifecycle) · Financial operations (charges, manual payments, allocations, adjustments, expenses, statements, occupancy/collection reports) · Maintenance tickets · Notifications · Platform admin basics.

### 2.3 Out of scope
- **Spec non-goals:** copying another product's identity/text/data/assets; escrow, brokerage commission settlement, certified e-signatures, full ERP, bank reconciliation, lending; native mobile app, production AI, paid integrations, payment processor without approved scope.
- **Deferred by A-D14:** M05, M12, M13, M14, M15, M17, M18 (CMS), featured listings (depends on M12), online rent payment.

---

## 3. Requirements traceability matrix

### M01 — Authentication & user lifecycle

| ID | Requirement | Class | Actors | Rules / acceptance | Tests | R1 |
|---|---|---|---|---|---|---|
| M01-F01 | Sign up with validated name, email/phone, account type | R | V | Channel per D01.c | I, E | R1 |
| M01-F02 | Verify email / phone | R | RU | Unverified users blocked from restricted operations; OTP rate-limited | I, S | R1 |
| M01-F03 | Sign in / sign out | R | RU | Rate-limited; generic error messages | I, E | R1 |
| M01-F04 | Credential reset / recovery | P | RU | Single-use, short-lived tokens; never logged | I, S | R1 |
| M01-F05 | Session expiry and revocation | P | RU, PA | Deactivation immediately blocks active sessions (D01.e) | I | R1 |
| M01-F06 | Google / Apple sign-in | R | V | Only when configured and approved (D01.d) | I | TBD |
| M01-F07 | Profile management | R | RU | — | E | R1 |
| M01-F08 | Account deletion request with retention review | P | RU, PA | Retention policy D10.e | I | R1 |
| M01-F09 | Create personal / organization workspace | P (A) | RU | Identity separate from membership | I | R1 |
| M01-F10 | Invite teammates, assign roles, accept / revoke | R | CA | Invitation cannot grant a role above the inviter's | I, S | R1 |
| M01-F11 | Switch active workspace | P (A) | RU | Server validates membership on every scoped request; never trusts a client workspace ID alone | I, S | R1 |
| M01-F12 | Multiple roles through memberships | P (A) | RU | One role per membership (D01.f) | U | R1 |

### M02 — Listing inventory & lifecycle

| ID | Requirement | Class | Actors | Rules / acceptance | Tests | R1 |
|---|---|---|---|---|---|---|
| M02-F01 | Create / edit sale or rent listing (title, description, operation, category, price, currency, rent period, area, rooms, baths, location, address, amenities, images, optional video) | R | OW, CA, BR | Mandatory fields D02.a | I, E | R1 |
| M02-F02 | Lifecycle DRAFT → PENDING_REVIEW → PUBLISHED → PAUSED / ARCHIVED; REJECTED → DRAFT after correction | P | OW, CA, BR, PA | Invalid transitions rejected (see C03) | U, I | R1 |
| M02-F03 | Media gallery (images, optional video) | R | OW, CA, BR | MIME / size limits D02.e; malware check; ownership | I, S | R1 |
| M02-F04 | Advertiser type and contact preferences; explicit public contact visibility | P | OW, CA, BR | D02.c | I | R1 |
| M02-F05 | Link listing to an authorized unit or keep it standalone | P/D | OW, CA | D02.b; no duplicate operational record | I | R1 |
| M02-F06 | Pause rent advertisement when the unit becomes occupied | P/D | SYS | D03.d; never auto-delete listing or lease history | I | R1 |
| M02-F07 | Featured placement through plan entitlement | R | OW, CA, BR | Quota; transparent ordering | I | Def (M12) |
| M02-F08 | Server validates coordinates, media limits, ownership, featured entitlement | P | SYS | — | I, S | R1 |
| M02-F09 | Admin moderation queue | P | PA | D02.d | E | R1 |
| M02-F10 | Users report abusive / wrong listings | G05 | RU | D02.l | I | TBD |

### M03 — Property discovery

| ID | Requirement | Class | Actors | Rules / acceptance | Tests | R1 |
|---|---|---|---|---|---|---|
| M03-F01 | List view with sorting and pagination | R | V | Only PUBLISHED records | I, E | R1 |
| M03-F02 | Map view | R | V | Map provider D02.g | E | R1 |
| M03-F03 | Filters: text, category, operation, governorate/city/area, price range, area, beds/baths, amenities | R | V | Filters combine correctly; Arabic text normalization (G06) | I | R1 |
| M03-F04 | Detail page: gallery, attributes, share link, inquiry entry | R | V | No private unit data exposed | E, S | R1 |
| M03-F05 | Favorites | R | RU | D02.h | I | R1 |
| M03-F06 | Compare listings | R | RU / V | Same units and currency | U | R1 |
| M03-F07 | Submit inquiry to advertiser | R | RU | Consent; rate limit; dedupe (D02.k) | I, S | R1 |
| M03-F08 | Advertiser inquiry inbox with status | G04 | OW, CA, BR | D02.k | I | R1 |
| M03-F09 | SEO: server-rendered listing pages, metadata, sitemap | P | V | — | E | R1 |

### M04 — Property inventory & operations

| ID | Requirement | Class | Actors | Rules / acceptance | Tests | R1 |
|---|---|---|---|---|---|---|
| M04-F01 | Create / edit / filter / archive properties | R | OW, CA | Archive instead of delete when referenced; permission required | I | R1 |
| M04-F02 | Units CRUD (residential / commercial) | R | OW, CA | One building and one workspace per unit; unique code per scope (D03.b) | I | R1 |
| M04-F03 | Property summary: units, leases, finance, maintenance | P | OW, CA, SV | Finance widgets hidden without financial permission (C13) | E | R1 |
| M04-F04 | Occupancy (occupied / vacant) plus unavailable / archived | R/P | SYS | Derived from active lease (C06); reconciled transactionally | U, I | R1 |
| M04-F05 | Create or attach listing from a vacant unit | R | OW, CA | No duplicated operational record | I | R1 |
| M04-F06 | Lease and tenant history retained after access/ownership changes | P | OW, CA | — | I | R1 |
| M04-F07 | Property documents (private, versioned) | P | OW, CA | Short-lived signed access | I, S | R1 |
| M04-F08 | Staff assignment to properties | P/D | CA | D01.g | I, S | R1 |
| M04-F09 | Standalone properties, shared occupancy, reserved units, multiple owners, ownership transfer | D | — | D03.a, D03.c, D03.d, D03.e, D01.h | — | TBD |

### M05 — Projects & developer inventory (deferred)

| ID | Requirement | Class | R1 |
|---|---|---|---|
| M05-F01 | Developer directory and profile | R | Def |
| M05-F02 | Project CRUD (location, stage, amenities, images, map, master plan) | R | Def |
| M05-F03 | Phases, buildings, unit inventory, plans, pricing, availability | R | Def |
| M05-F04 | Publish projects/units; search by property, project or unit | R | Def |
| M05-F05 | Project / unit inquiries to developer staff | R | Def |
| M05-F06 | Reservations, sales contracts, installments, sales CRM | D (D08) | Def |

### M06 — Tenant management & portal

| ID | Requirement | Class | Actors | Rules / acceptance | Tests | R1 |
|---|---|---|---|---|---|---|
| M06-F01 | Tenant contact record with minimum data; optional private documents | R | OW, CA | Data minimization (D10.c) | I, S | R1 |
| M06-F02 | Search tenants in workspace; view related leases and charges | R | OW, CA, AC | Workspace-scoped | I, S | R1 |
| M06-F03 | Tenant linked to many contracts; history kept when tenant moves | P | OW, CA | — | I | R1 |
| M06-F04 | Invite tenant to portal; contact-only vs account-enabled tenant | P | OW, CA | Invitation binds a verified identity to the right tenant record (C09) | I, S | R1 |
| M06-F05 | Show due, paid, overdue amounts, contract periods, maintenance | R | OW, CA | — | E | R1 |
| M06-F06 | Portal: own lease summary, copies, charges, receipts, history | P | TN | Own data only; never owner or other-tenant data | E, S | R1 |
| M06-F07 | Portal: submit and track maintenance requests with photos | R | TN | Allowed unit relationship required | E | R1 |
| M06-F08 | Portal: due-date and renewal reminders | R | TN | — | I | R1 |
| M06-F09 | Portal: online rent payment | R/D | TN | Disabled until provider and reconciliation rules approved (D05.h) | — | Def |
| M06-F10 | Portal: account or data request via support | P | TN | — | I | R1 (simple form) |
| M06-F11 | Access after lease expiry | D | TN | D10.b | — | TBD |

### M07 — Lease contract management

| ID | Requirement | Class | Actors | Rules / acceptance | Tests | R1 |
|---|---|---|---|---|---|---|
| M07-F01 | Create draft or register existing lease (unit, tenants, dates, rent, currency, frequency, schedule, notes, terms) | R | OW, CA | End ≥ start; backdated leases per D04.g | U, I | R1 |
| M07-F02 | Attach signed copy; keep document versions | R | OW, CA | Private storage | I | R1 |
| M07-F03 | Readable contract output from an approved template | P/D | OW, CA | D04.a | — | TBD |
| M07-F04 | Validate dates, amount, availability, permissions before activation | P | OW, CA | Activation criteria D04.b; atomic | I | R1 |
| M07-F05 | Activation generates the approved charge schedule exactly once | P | SYS | Idempotent under retries and concurrency | U, I | R1 |
| M07-F06 | No overlapping active leases on a single-occupancy unit | P | SYS | DB exclusion constraint (A-D12.a) | I | R1 |
| M07-F07 | Renewal as linked new agreement or amendment | R/P | OW, CA | D04.e; previous terms and charges retained | I | R1 |
| M07-F08 | Termination with history | P | OW, CA | D04.f | I | R1 |
| M07-F09 | Expiry (ACTIVE → EXPIRED) and upcoming renewal / expiry views | R | SYS | Idempotent job | I | R1 |
| M07-F10 | List / filter by property, unit, tenant, date, status; view obligations and collections | R | OW, CA, AC | — | E | R1 |
| M07-F11 | PENDING_SIGNATURE / e-signature | D | — | Not legally certified; D04.k | — | Def |
| M07-F12 | Never hard-delete an activated contract or rewrite issued charges | P | SYS | — | I | R1 |

### M08 — Rent collection & transaction model

| ID | Requirement | Class | Actors | Rules / acceptance | Tests | R1 |
|---|---|---|---|---|---|---|
| M08-F01 | Charges created at activation per dates and frequency (lease, unit, due date, currency, amount) | R | SYS | Exact decimals (D05.j) | U, I | R1 |
| M08-F02 | Record verified payment (date, method, reference, amount) | R | AC, OW, CA | Idempotency key; unique reference per workspace | I | R1 |
| M08-F03 | Allocate a payment across one or more charges | P | AC | Allocation policy D05.c; row locking | U, I | R1 |
| M08-F04 | Partial payments; outstanding derived from valid allocations | R/P | SYS | — | U | R1 |
| M08-F05 | Overdue distinguished from unpaid by a documented cutoff | R | SYS | D05.f | U | R1 |
| M08-F06 | Corrections through auditable reversal / adjustment | P | AC | No destructive edit | I | R1 |
| M08-F07 | Optional receipt document | P | AC | Numbering D05.m | I | R1 |
| M08-F08 | Payment history, outstanding totals, overdue lists with filters | R | AC, OW, CA | — | E | R1 |
| M08-F09 | Online gateway, webhooks, reconciliation | D | — | Sandbox only (A-D13); verify signatures, dedupe events | — | Def |
| M08-F10 | Overpayment credit, refunds, deposits | D | AC | D05.b, D05.e, D04.i | U, I | TBD |

### M09 — Income & expenses

| ID | Requirement | Class | Actors | Rules / acceptance | Tests | R1 |
|---|---|---|---|---|---|---|
| M09-F01 | Other income categories (non-rent charges) | R/P | AC | D05.k | U | TBD |
| M09-F02 | Record expense by workspace / property / unit with category, date, value, evidence, notes | R | AC, OW, CA | Categories D05.n | I | R1 |
| M09-F03 | Link maintenance cost to a ticket | P | AC, CA | — | I | R1 |
| M09-F04 | Payer and expense approval status | P/D | AC, CA | D05.n | — | TBD |
| M09-F05 | Audited corrections | P | AC | — | I | R1 |

### M10 — Reports & dashboard

| ID | Requirement | Class | Actors | Rules / acceptance | Tests | R1 |
|---|---|---|---|---|---|---|
| M10-F01 | Unit and property statements with period filter and drill-down | R | OW, CA, AC | Opening balance + charges − allocations ± adjustments = closing balance | U, I | R1 |
| M10-F02 | Collected rent | R | OW, CA, AC | Sum of confirmed allocations in period; payment date ≠ due date | U | R1 |
| M10-F03 | Outstanding rent | R | OW, CA, AC | Unsettled obligations at cutoff | U | R1 |
| M10-F04 | Overdue rent | R | OW, CA, AC | Outstanding past due/grace rule | U | R1 |
| M10-F05 | Cash flow | R | OW, CA, AC | Verified inflows − paid outflows in period | U | R1 |
| M10-F06 | Net operating result | R | OW, CA, AC | Accounting basis D05.i | U | R1 |
| M10-F07 | Occupancy | R | OW, CA, SV | As-of date; eligible denominator; zero-denominator handled | U | R1 |
| M10-F08 | Dashboard KPIs (units, occupied/vacant, collections, overdue, expiries, maintenance backlog, income/expense trend) | R/P | OW, CA, AC, SV | Values reconcile with source records; permission-filtered | I, E | R1 |
| M10-F09 | Report exports | D | AC | D05.o | — | TBD |
| M10-F10 | Advanced reporting tier | R | — | Plan entitlement | — | Def (M12) |

### M11 — Maintenance & field work

| ID | Requirement | Class | Actors | Rules / acceptance | Tests | R1 |
|---|---|---|---|---|---|---|
| M11-F01 | Submit ticket for an authorized unit (description, priority/category, photos) | R | TN, CA, SV | Tenant needs an allowed unit relationship | I, S | R1 |
| M11-F02 | Workflow NEW → TRIAGED → ASSIGNED → IN_PROGRESS → RESOLVED → CLOSED; REJECTED / CANCELLED with reason | P | CA, SV, MS | Invalid transitions rejected; actor and timestamp logged | U, I | R1 |
| M11-F03 | Triage, priority, assignment, reassignment history | R | CA, SV | — | I | R1 |
| M11-F04 | Assignee progress and completion notes/photos | P | MS | Only assigned or expressly authorized tickets | I, S | R1 |
| M11-F05 | Requester sees safe status updates, not internal comments | P | TN | — | I, S | R1 |
| M11-F06 | Close ticket and link approved expense; no automatic charge | P | CA | D07.d | I | R1 |
| M11-F07 | Filters; open and overdue views | P | CA, SV | SLA D07.a | E | R1 |
| M11-F08 | Notifications on key changes | P | SYS | — | I | R1 |
| M11-F09 | External vendor accounts | D | — | D07.c | — | TBD |

### M12 — Subscriptions & entitlements (deferred)

| ID | Requirement | Class | R1 |
|---|---|---|---|
| M12-F01 | Plans, versions, intervals, prices, entitlements, quotas / unlimited flag | R/P | Def |
| M12-F02 | Subscription states with approved transitions; history; plan snapshot | P | Def |
| M12-F03 | Server-side enforcement (featured listings, contracts, report tiers, seats); atomic usage checks | P | Def |
| M12-F04 | Quota periods, usage events, idempotency | P | Def |
| M12-F05 | Billing records and provider | D (D06) | Def |

### M13–M14 — Service requests & purchase leads (deferred)

| ID | Requirement | Class | R1 |
|---|---|---|---|
| M13-F01 | Service catalogue: marketing, outsourced operations, full management | R | Def |
| M13-F02 | Request forms with consent and minimal data | P | Def |
| M13-F03 | Assignment to internal operator; NEW → CONTACTED → IN_PROGRESS → COMPLETED / CLOSED | P | Def |
| M13-F04 | Requester-visible status; private staff notes | P | Def |
| M14-F01 | Purchase request with preferences (operation, type, location, budget, contact method) | R | Def |
| M14-F02 | Dedupe / rate limit; scoped staff access | P | Def |
| M14-F03 | Matching behavior | D (not verified) | Def |

### M15–M18 — Tools, notifications, assistant, content

| ID | Requirement | Class | Actors | Rules / acceptance | Tests | R1 |
|---|---|---|---|---|---|---|
| M15-F01 | Five calculators (valuation, mortgage, rental yield, rent vs buy, down payment) | R | V | Formulas and disclaimers D11 | U | Def |
| M16-F01 | Notification store (category, reference, read status, timestamp) | P | All | — | I | R1 |
| M16-F02 | Rent due, overdue, contract expiry, maintenance, marketplace alerts | R | SYS | Idempotent jobs; preferences; time zone | I | R1 |
| M16-F03 | Notification preferences | P | RU | — | I | R1 |
| M16-F04 | Channels: email / SMS / push / WhatsApp | D | — | D10.a | — | TBD |
| M17-F01 | Smart assistant | R (menu entry only) | — | Non-goal: production AI | — | Def |
| M18-F01 | Posts, pages, SEO metadata (CMS) | R | PA | — | — | Def |
| M18-F02 | Contact / support request and feedback | R | V, RU, TN | — | I | R1 (minimal) |

### M19 — Platform administration

| ID | Requirement | Class | Actors | Rules / acceptance | Tests | R1 |
|---|---|---|---|---|---|---|
| M19-F01 | Platform dashboard (users, organizations, listings, queues, KPIs) | P | PA | — | E | R1 (basic) |
| M19-F02 | Moderate listings/media; investigate reports; suspend content/account with reason | P | PA | Every action audited | I, E | R1 |
| M19-F03 | Catalogue: property types, amenities, geography | P | PA | Required by marketplace | I | R1 |
| M19-F04 | Plans and subscriptions management | P | PA | — | — | Def |
| M19-F05 | Support tickets, notification templates, branding, settings | P | PA | — | I | R1 (support + templates) |
| M19-F06 | Audit log search, security events, permitted export | P | PA | — | I | R1 |
| M19-F07 | No automatic access to private lease/tenant records; audited support access | P | PA | D10.d | S | R1 |

### Non-functional requirements

| ID | Requirement | Tests | R1 |
|---|---|---|---|
| NFR-01 | Workspace isolation enforced at the API; RLS as second layer (A-D12.a) | I, S | R1 |
| NFR-02 | Secure cookies or protected tokens, HTTPS, secret management, rate limiting, audit trails | S | R1 |
| NFR-03 | Private documents with short-lived access; upload validation; sanitized user content; SQLi/XSS/CSRF/IDOR prevention | S | R1 |
| NFR-04 | Minimal sensitive data in logs; retention, deletion, backups, authorized support access | S | R1 |
| NFR-05 | Dependency scanning and security review | S | R1 |
| NFR-06 | Indexed, paginated queries; no N+1, unbounded lists or heavy reports on request paths; cached public data with invalidation | I | R1 |
| NFR-07 | Durable background jobs with retries, dedupe, failure visibility, configured schedule | I | R1 |
| NFR-08 | Tested backup restore, safe migrations, error tracking, structured logs, health checks, alerting | I | R1 |
| NFR-09 | Agreed load, response-time, uptime, RPO/RTO targets (no fabricated benchmarks) | — | TBD (D12.d) |
| NFR-10 | Arabic RTL and English LTR; keyboard accessibility; empty/loading/error states; consistent currency and date formatting | E, S | R1 |
| NFR-11 | Versioned OpenAPI; DTO validation; stable pagination and error envelope; separate anonymous / tenant / workspace / platform APIs | I | R1 |
| NFR-12 | UTC storage, business time zone, date-only due dates, explicit currency precision and statuses | U | R1 |
| NFR-13 | Definition of done: review, docs, migrations, permissions verified, tests passing, no critical security/financial defects, realistic demo data, screenshots, release notes | — | R1 |

---

## 4. Contradictions & ambiguities

| ID | Finding | Proposed resolution |
|---|---|---|
| C01 | MySQL was proposed while the invariants (no overlapping leases, isolation) are best enforced in the database. | **Resolved:** A-D12.a PostgreSQL. |
| C02 | Subscriptions are in the spec MVP and gate featured listings and contract quotas, but billing provider and prices are undecided and payment processing is a non-goal. | R1 defers M12 and featured listings. Code keeps one entitlement check point with no hardcoded limits, so M12 plugs in later (D06.a). |
| C03 | `REJECTED` appears in the listing text but not in the state chain. | Make `REJECTED` an explicit state that stores a reason; the owner edits and resubmits (REJECTED → DRAFT → PENDING_REVIEW). |
| C04 | "Register an existing lease" (start date in the past) conflicts with "activation generates the schedule": should past periods become charges, possibly overdue? | D04.g: a billing start date chosen at activation; optional opening-balance adjustment. |
| C05 | Renewal links a successor to its predecessor, but the lifecycle has no `RENEWED` state. | Predecessor ends as `EXPIRED` with a `renewed_by` link. No extra state. |
| C06 | Unit occupancy must be "reconciled transactionally" with leases, which risks a stored status drifting from lease data. | Occupancy is derived from active leases at an as-of date. The unit stores only operational availability (AVAILABLE / UNAVAILABLE / ARCHIVED). |
| C07 | "Property owner" is modeled as a workspace owner, but the outsourced and full-management services imply owners who are clients of a management company and need statements. | Owner reporting for managed properties is a gap (G03), deferred with M13 unless decided otherwise. |
| C08 | Platform admin "does not automatically access private records" yet performs "support interventions". | D10.d: no default access; time-boxed, workspace-granted, audited support access (post-R1). |
| C09 | `TenantContact` (a workspace record) and `User` (a platform identity) are not linked by any defined rule. One person can be a tenant in two workspaces and a marketplace user. | Tenant portal access is a separate `TenantAccess` link between `User` and `TenantContact`, created by a verified invitation. It is not a workspace membership. |
| C10 | Contract quota semantics ("draft contracts per month" vs "registered cap") are unclear. | Defined together with M12 (D06.b). Not enforced in R1. |
| C11 | Listings and leases carry a currency field and comparisons require the same currency, but all examples are EGP. | D16: single currency per workspace (EGP) in R1; currency stored on every money record for later expansion. |
| C12 | "Do not mock successful payments" vs a portfolio product without a payment processor. | No online payment in R1. When approved, a real provider sandbox is used, never a faked success. |
| C13 | Supervisor has no financial privileges by default, yet the property summary and dashboard show collections. | Widgets and endpoints are permission-filtered; supervisors see operational KPIs only. |
| C14 | "Approved marketplace alerts" are not defined (saved searches? inquiry replies?). | R1: inquiry-related alerts only. Saved searches are a gap (G20). |
| C15 | Management screens list "contacts/tenants"; "contacts" is wider than tenants (owners, vendors, leads). | R1: tenants only. Inquiries live in the inquiry inbox. |
| C16 | Property valuation is reference-observed, but "no authoritative valuations" and no price data source exists. | Deferred with M15; needs a data source decision (D11). |

---

## 5. Missing requirements (gaps)

| ID | Gap | Why it matters | Covered by |
|---|---|---|---|
| G01 | Product identity: name, domain, logo, colors, tone | Phase 0 exit requires an original identity | D15 |
| G02 | Market and locale: country, languages, default language, currency, time zone, number/date formats | Affects data, search, formatting, legal | D16 |
| G03 | Owner statements / owner portal for managed properties | Needed if companies manage other people's properties | D03.e |
| G04 | Advertiser inquiry inbox and inquiry status | Inquiries are useless without a place to answer them | D02.k |
| G05 | Users reporting listings | Admin "investigate reports" needs an input | D02.l |
| G06 | Arabic search normalization (alef/hamza forms, taa marbuta, ya/alef maqsura, diacritics) and bilingual content | Arabic search misses results without it | D02.i, D02.j |
| G07 | Geography catalogue: governorates/cities/areas, bilingual names, data source | Filters and listing forms depend on it | D16.b |
| G08 | Media policy: counts, sizes, formats, video hosting, image optimization, watermark | Storage cost, abuse, page speed | D02.e |
| G09 | Charge types beyond rent (service fees, utilities, deposit, other) and late fees | Real leases rarely have rent only | D05.k, D05.g |
| G10 | Security deposit lifecycle | Common in Egyptian leases | D04.i |
| G11 | Receipt and document numbering | Gapless numbering is a concurrency problem | D05.m |
| G12 | Bulk import/export of units and tenants | Onboarding an existing portfolio | D03.g |
| G13 | Audit event catalogue | Defines what "audited" means | Architecture deliverable |
| G14 | Notification catalogue (event × recipient × channel × timing × language) | Jobs and templates depend on it | D10.a |
| G15 | Data protection (Egypt Personal Data Protection Law No. 151 of 2020): consent, retention, deletion, ID data; privacy policy and terms | Legal exposure even for a public demo | D10.c, D10.e, D10.f |
| G16 | Non-functional targets: dataset size, p95, uptime, RPO/RTO, budget | Spec forbids fabricated benchmarks | D12.d |
| G17 | Environments and hosting: target, domain, email sender domain, storage, CDN | Needed for Phase 1 CI/CD | D12.b, D12.c |
| G18 | Accessibility level and supported browsers/devices | Acceptance criteria for UI | D16.c |
| G19 | Favorites/compare for anonymous visitors | Changes auth requirements of discovery | D02.h |
| G20 | Saved searches and alerts | Implied by "marketplace alerts" | Def |
| G21 | Platform admin role granularity (super admin, moderator, support) | Least privilege in back office | D19.a |
| G22 | Demo data and demo accounts policy (portfolio) | Public demo must not hold real personal data | D13.b |
| G23 | Abuse protection on public endpoints (inquiry spam, scraping, OTP pumping) | Cost and spam | D02.k, D01.c |
| G24 | Multi-party leases (co-tenants, guarantors) and multi-unit leases | Data model cardinality | D04.j |
| G25 | Maintenance categories, priority levels, SLA hours | Workflow configuration | D07.a |
| G26 | Expense categories (system defaults vs workspace-defined) | Reporting consistency | D05.n |
| G27 | Who may record and reverse payments; four-eyes on reversals | Financial control | D05.l |

---

## 6. Dependencies

```
Identity / Workspaces / IAM / Audit ──► every module
Catalogue (types, amenities, geography) ──► Listings ──► Discovery, Moderation, Inquiries
Media service ──► Listings, Property documents, Lease documents, Tickets
Properties ──► Units ──► Leases ◄── Tenants
Leases ──► Charges ──► Payments / Allocations / Adjustments ──► Statements, Reports, Dashboard
Units ──► Maintenance tickets ──► Expenses
Leases (expiry), Charges (due/overdue), Tickets, Inquiries ──► Notifications
Subscriptions (deferred) ──► would gate Listings (featured), Leases (quota), Reports (tier), Memberships (seats)
```

**External dependencies:** email provider (sandbox/dev SMTP), SMS/WhatsApp provider (deferred), map tiles (D02.g), object storage (D12.c), malware scanning (D02.e), payment sandbox (deferred).

**R1 phase order (spec phases 1–4):**
1. **Foundation:** repository, NestJS and Next.js foundations, PostgreSQL + Prisma migrations, auth, workspaces, memberships, RBAC, audit, media base, logging, CI, test baseline. Exit: isolation tests pass.
2. **Marketplace:** catalogue, listings, media, search, detail, favorites, compare, map, inquiries, moderation, SEO. Exit: publish/search E2E passes.
3. **Core operations:** properties, units, tenants, leases (activation, overlap, renewal, expiry, termination), charge schedules. Exit: transactional activation tests pass.
4. **Finance & maintenance:** payments, allocations, reversals, receipts, expenses, statements, maintenance, notifications, dashboard, tenant portal. Exit: financial reconciliation tests pass.

---

## 7. Risks

| ID | Risk | Type | Severity | Mitigation |
|---|---|---|---|---|
| K01 | Cross-workspace data leakage (IDOR) | Security | High | Workspace resolved server-side from membership; scoped repositories; RLS second layer; isolation test suite in CI |
| K02 | Duplicate charge generation on retries or concurrent activation | Financial | High | Unique constraint per lease and period; idempotency keys; concurrency tests |
| K03 | Rounding or precision errors | Financial | High | Exact decimals end to end; one documented rounding rule; unit tests on every money function |
| K04 | Concurrent allocations to the same charge | Financial | High | Row locks inside a transaction; constraint that allocations never exceed charge or payment amount |
| K05 | Exposure of personal data (IDs, phones, documents) | Privacy | High | Private bucket; short-lived signed URLs; minimal logging; field-level permissions; no ID numbers unless required |
| K06 | Malicious uploads (malware, oversized files, SVG scripts) | Security | Medium | Content-type sniffing; size caps; no SVG; scan in a worker before publishing |
| K07 | Public endpoint abuse (inquiry spam, scraping, OTP pumping) | Security / cost | Medium | Rate limits per IP and account; contact reveal limits; OTP spend caps |
| K08 | Scope too large for one developer | Delivery | High | R1 limited to phases 1–4; vertical slices; release gates; no phase done just because screens render |
| K09 | Legal exposure: lease templates, valuations, personal data law | Legal | Medium | No generated legal templates in R1; disclaimers; privacy policy and terms pages; demo data only |
| K10 | Date bugs: month ends, February, Egypt DST (reinstated in 2023), time zones | Financial | Medium | Date-only due dates; business time zone per workspace; table-driven schedule tests |
| K11 | Poor Arabic search quality | Product | Medium | Normalized search columns and trigram matching; test corpus of Arabic queries |
| K12 | RLS with Prisma: transaction-scoped settings, pooling, background jobs | Technical | Medium | Spike in Phase 1; app-level scoping stays the primary control; RLS is defense in depth |
| K13 | Slow reports as data grows | Performance | Medium | Indexed aggregate queries; summary tables refreshed by jobs when needed |
| K14 | Provider costs or sandbox limits (SMS OTP) | Cost | Low | Email-first verification in R1 (D01.c) |

---

## 8. Phase 0 exit — what comes next

1. You review `decision-register.md`. Reply with **"approve all recommended"**, or list overrides by ID (for example: `D02.e: 30 images`).
2. You give the product identity (D15).
3. I then deliver, for your approval:
   - **PRD v1** for Release 1, with acceptance scenarios per feature ID.
   - **System architecture:** module boundaries, workspace isolation model (API scoping + RLS), role/permission matrix, ERD with constraints and indexes, API inventory (`/api/v1`, OpenAPI outline), screen inventory per surface, NFR targets.
   - **Implementation plan:** vertical slices per phase, release gates, test plan, demo data plan.
   - **ADRs** for the accepted technical decisions.
4. Application code starts only after you approve those three documents.

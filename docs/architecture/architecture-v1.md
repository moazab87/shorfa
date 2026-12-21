# System Architecture v1 — Release 1

**Version:** 1.0 · **Status:** Approved by the owner on 2026-12-21 · **Date:** 2026-12-21
**Inputs:** `docs/prd/prd-v1.md`, `docs/decisions/decision-register.md`, spec §16–§19.
**Decisions recorded as ADRs:** `docs/adr/0001`–`0012`.
**Versions:** no library or framework version is fixed here. Exact versions are chosen and pinned at the start of Phase 1 after checking each project's current official docs (spec §16, CLAUDE.md). Where this document names a library, it is the planned choice and is confirmed in that check; any change is recorded in the matching ADR.

---

## 1. Context

```
                Browser (ar RTL / en LTR)
                          │ HTTPS
                ┌─────────▼──────────┐
                │ Reverse proxy (TLS)│  one domain: /api/* → api, everything else → web
                └───┬────────────┬───┘
                    │            │
          ┌─────────▼───┐   ┌────▼────────────┐
          │ web         │   │ api (NestJS)    │
          │ Next.js     │──►│ HTTP entrypoint │
          │ SSR/RSC     │   └──┬───────┬──────┘
          └─────────────┘      │       │ enqueue
                               │   ┌───▼────────────┐
                               │   │ worker (NestJS)│ same codebase & image, worker entrypoint
                               │   └──┬──────┬──────┘
                    ┌──────────▼──────▼┐  ┌──▼─────┐  ┌───────────┐  ┌──────────┐
                    │ PostgreSQL        │  │ Redis  │  │ S3-compat │  │ ClamAV   │
                    │ (+PostGIS,        │  │sessions│  │ storage   │  │ (clamd)  │
                    │ pg_trgm,btree_gist│  │ queues │  │ pub/priv  │  └──────────┘
                    └───────────────────┘  │ cache  │  └───────────┘
                                           └────────┘
External (sandbox/free tier): transactional email (SMTP catcher locally), map vector tiles, error tracking.
```

- **Single deployable backend** (spec §16): one NestJS codebase, two entrypoints (`main.http.ts`, `main.worker.ts`), one Docker image (ADR-0002).
- **Next.js is UI only.** It never reaches the database; it calls the API (server components forward the session cookie; client components call `/api` on the same origin) (spec §16).
- **Same-site cookies:** web and API share one origin through the proxy, so the session cookie is first-party and SameSite=Lax works (D01.e, ADR-0005).

---

## 2. Repository layout (D12.e, ADR-0001)

```
/
├─ apps/
│  ├─ api/                     NestJS (HTTP + worker entrypoints)
│  │  ├─ src/
│  │  │  ├─ main.http.ts
│  │  │  ├─ main.worker.ts
│  │  │  ├─ platform/          cross-cutting: config, logging, errors, db, rls, auth guards, idempotency, rate-limit, i18n, openapi
│  │  │  └─ modules/           one folder per bounded module (§3)
│  │  ├─ prisma/
│  │  │  ├─ schema.prisma
│  │  │  └─ migrations/        generated SQL + hand-written SQL (constraints, RLS, extensions, triggers)
│  │  └─ test/                 unit, integration (Testcontainers), isolation suite
│  └─ web/                     Next.js (App Router)
│     └─ src/app/
│        ├─ [locale]/(public)/ marketplace, auth, legal
│        ├─ app/               management workspace  (/app/…)
│        ├─ portal/            tenant portal          (/portal/…)
│        └─ admin/             platform admin         (/admin/…)
├─ packages/
│  ├─ api-client/              generated TypeScript client + types from OpenAPI
│  ├─ config/                  shared tsconfig, eslint, prettier
│  └─ ui/ (optional)           design tokens and shared components if web grows beyond one app
├─ e2e/                        Playwright suites
├─ infra/                      docker compose (dev, demo), proxy config, backup scripts
└─ docs/
```

---

## 3. Backend module boundaries

Each module owns its tables, exposes services to other modules through an exported interface, and never queries another module's tables directly. Controllers are thin; business rules live in services (spec §16 request flow).

| Module | Owns (tables) | Depends on | R1 |
|---|---|---|---|
| `platform/*` | idempotency_records | — | ✓ |
| `identity` (Auth + Users) | users, email_verification_tokens, password_reset_tokens, user_mfa, account_deletion_requests; sessions in Redis | audit, notifications (email) | ✓ |
| `workspaces` (Workspaces + IAM) | workspaces, workspace_settings, memberships, invitations, roles, permissions, role_permissions, property_assignments | identity, audit | ✓ |
| `platform-access` | platform_role_grants | identity, audit | ✓ |
| `audit` | audit_events | — | ✓ |
| `media` | media_objects | storage, queue | ✓ |
| `catalog` | property_categories, amenities, governorates, cities, areas, reason_codes, expense_categories (system rows) | — | ✓ |
| `listings` | listings, listing_amenities, listing_media, listing_status_history, contact_reveals, listing_reports | catalog, media, workspaces, properties (unit lookup) | ✓ |
| `discovery` | read models only (search queries over listings), favorites | listings, catalog | ✓ |
| `inquiries` | inquiries, inquiry_events | listings, notifications | ✓ |
| `properties` | properties, units, documents, document_versions | catalog, media, workspaces | ✓ |
| `tenants` | tenant_contacts, tenant_access | identity, media | ✓ |
| `leases` | leases, lease_parties, lease_status_history | properties, tenants, receivables, listings (pause) | ✓ |
| `receivables` | charges, charge_adjustments | leases | ✓ |
| `payments` | payments, payment_allocations, refunds, receipt_sequences | receivables, tenants | ✓ |
| `expenses` | expenses, expense_categories (workspace rows) | properties, maintenance | ✓ |
| `maintenance` | tickets, ticket_events, ticket_attachments, ticket_sequences | properties, tenants, media, notifications | ✓ |
| `reports` | read-only queries; optional summary tables later (K13) | receivables, payments, expenses, leases, properties | ✓ |
| `notifications` | notifications, notification_preferences, notification_deliveries, notification_templates, notification_dispatch_log | identity | ✓ |
| `portal` | none (composes leases, receivables, payments, maintenance through tenant scope) | tenants + above | ✓ |
| `support` | support_requests, support_request_events | identity | ✓ |
| `admin` | none (composes moderation, catalog, users/workspace metadata, audit) | all with platform guard | ✓ |
| `entitlements` | none in R1 — one `EntitlementService.check()` that allows everything and reads no constants (C02) | — | stub |
| Subscriptions, Projects, Services, Leads, CMS | — | — | deferred |

**Cross-module transactions.** Lease activation spans `leases`, `receivables` and `listings`. The leases service opens one database transaction and passes the transaction-scoped client to the other modules' services (unit-of-work pattern); no module commits on its own inside it.

**Domain events.** After commit, services publish in-process events (`lease.activated`, `payment.recorded`, `ticket.status_changed`, …). Handlers enqueue jobs (notifications, sitemap refresh). Writes that must be atomic never depend on these events.

---

## 4. Identity, workspaces and authorization

### 4.1 Request context
Every request resolves an `AuthContext` server-side:

| Field | Source |
|---|---|
| `user` | Redis session (cookie `sid`); refreshed on use for idle timeout |
| `scope` | One of `ANONYMOUS`, `USER`, `WORKSPACE`, `PORTAL`, `PLATFORM`, decided by the route group |
| `workspaceId`, `membership`, `role`, `permissions` | For `/api/v1/workspaces/{workspaceId}/…`: an ACTIVE membership of `user` in that workspace is loaded **on every request** (cached in Redis ≤ 60 s, invalidated on membership change). None → `404`. |
| `propertyScope` | For `SUPERVISOR`: set of assigned property IDs. For `MAINTENANCE`: assigned ticket filter. For `AGENT`: own/assigned listing filter. |
| `tenantAccess` | For `/api/v1/portal/tenancies/{accessId}/…`: ACTIVE or read-only `TenantAccess` of `user` → tenant_contact_id + workspace_id. None → `404`. |
| `platformRoles` | `platform_role_grants`, plus a session flag `mfaVerifiedAt` required for `PLATFORM` scope |

The client never supplies a trusted workspace ID: the path parameter is only a selector that must match a membership (M01-F11).

### 4.2 Guards (applied in this order)
`SessionGuard` → `EmailVerifiedGuard` (restricted operations) → `ScopeGuard` (workspace/portal/platform resolution) → `PermissionGuard` (`@RequirePermission('payments.record')`) → service-level **record scoping** (every repository method takes the context and filters by `workspace_id` and, where relevant, property/assignment scope) → RLS in PostgreSQL.

### 4.3 Workspace permission matrix (D01.f, D01.g, D05.d, D05.l, D07.b, D07.d, PRD §9)

Legend: ✓ all records in workspace · A assigned properties only · T assigned tickets only · O own or assigned listings only · R read-only, non-financial fields · – none.

| Permission | OWNER | ADMIN | MANAGER | ACCOUNTANT | SUPERVISOR | MAINTENANCE | AGENT |
|---|---|---|---|---|---|---|---|
| workspace.settings.manage | ✓ | ✓ | – | – | – | – | – |
| workspace.close / transfer ownership | ✓ | – | – | – | – | – | – |
| members.read | ✓ | ✓ | ✓ | – | – | – | – |
| members.invite / role change (≤ own grant level) | ✓ (any) | ✓ (≤ MANAGER) | – | – | – | – | – |
| audit.read (workspace) | ✓ | ✓ | – | – | – | – | – |
| listings.read | ✓ | ✓ | ✓ | – | – | – | O |
| listings.write / submit / pause / archive | ✓ | ✓ | ✓ | – | – | – | O |
| listings.assign | ✓ | ✓ | ✓ | – | – | – | – |
| inquiries.read / update | ✓ | ✓ | ✓ | – | – | – | O |
| properties.read (incl. units) | ✓ | ✓ | ✓ | ✓ | A | – | – |
| properties.write / archive (incl. units) | ✓ | ✓ | ✓ | – | – | – | – |
| property.assignments.manage | ✓ | ✓ | ✓ | – | – | – | – |
| documents.read / write (property, lease) | ✓ | ✓ | ✓ | read | – | – | – |
| tenants.read | ✓ | ✓ | ✓ | ✓ | A (name, phone) | – | – |
| tenants.write | ✓ | ✓ | ✓ | – | – | – | – |
| tenants.id_documents | ✓ | ✓ | ✓ | – | – | – | – |
| tenants.portal.invite / revoke | ✓ | ✓ | ✓ | – | – | – | – |
| leases.read | ✓ | ✓ | ✓ | ✓ | A, R | – | – |
| leases.write / activate / renew / terminate | ✓ | ✓ | ✓ | – | – | – | – |
| finance.read (charges, payments, balances, statements, financial reports, financial widgets) | ✓ | ✓ | ✓ | ✓ | – | – | – |
| charges.create_manual | ✓ | ✓ | ✓ | ✓ | – | – | – |
| charges.adjust | ✓ | ✓ | – | ✓ | – | – | – |
| payments.record / reverse / allocate / refund | ✓ | ✓ | – | ✓ | – | – | – |
| expenses.read | ✓ | ✓ | ✓ | ✓ | – | – | – |
| expenses.write / void | ✓ | ✓ | – | ✓ | – | – | – |
| expense_categories.manage | ✓ | ✓ | – | ✓ | – | – | – |
| reports.operational (occupancy, expiries, tickets) | ✓ | ✓ | ✓ | ✓ | A | – | – |
| exports.csv (within readable scope) | ✓ | ✓ | ✓ | ✓ | A | – | – |
| tickets.read | ✓ | ✓ | ✓ | – | A | T | – |
| tickets.create | ✓ | ✓ | ✓ | – | A | – | – |
| tickets.triage / assign / reject / cancel | ✓ | ✓ | ✓ | – | A | – | – |
| tickets.progress (start, notes, photos, resolve) | ✓ | ✓ | ✓ | – | A | T | – |
| tickets.close | ✓ | ✓ | ✓ | – | A | – | – |
| tickets.reopen | ✓ | ✓ | ✓ | – | – | – | – |
| tickets.cost.approve | ✓ | ✓ | ✓ | – | – | – | – |
| dashboard (widgets filtered by the rows above) | ✓ | ✓ | ✓ | ✓ | A | T | O |

Roles, permissions and their mapping are stored as data (`roles`, `permissions`, `role_permissions`) and seeded by migration, so custom roles can be added later without code changes (D01.f).

**Grant rule (M01-F10):** an actor can grant a role only if that role's grant level ≤ the actor's: `OWNER`=7 grants any; `ADMIN`=6 grants ≤ `MANAGER`; others grant none.

### 4.4 Tenant portal access (C09)
Not a membership. `tenant_access` links `user_id` ↔ `tenant_contact_id`. Portal queries filter by `tenant_contact_id` through `lease_parties` (roles PRIMARY_TENANT, CO_TENANT). States: `INVITED`, `ACTIVE`, `REVOKED`, `EXPIRED`. After a lease ends, access stays read-only for that lease (D10.b); maintenance submission requires an ACTIVE lease.

### 4.5 Platform roles (D19.a)

| Permission | SUPER_ADMIN | MODERATOR | SUPPORT |
|---|---|---|---|
| admin.dashboard | ✓ | ✓ | ✓ |
| moderation (listings, reports, takedown) | ✓ | ✓ | – |
| catalog.manage | ✓ | – | – |
| users/workspaces metadata read | ✓ | ✓ | ✓ |
| user/workspace suspend & reactivate | ✓ | – | ✓ |
| support_requests | ✓ | – | ✓ |
| account_deletion review | ✓ | – | ✓ |
| notification_templates | ✓ | – | – |
| audit.search | ✓ | – | – |
| audit.export | ✓ | – | – |
| platform_roles.grant | ✓ | – | – |

TOTP 2FA mandatory; the session holds `mfaVerifiedAt`, required for every `/api/v1/admin/*` call. No platform permission reads private workspace records (D10.d, M19-F07).

---

## 5. Workspace isolation (NFR-01, K01, K12, ADR-0004)

Three independent layers; any one alone blocks cross-workspace access.

1. **API scoping (primary).** Workspace resolved from membership (§4.1). Repositories require a `ScopedContext` argument — there is no unscoped repository method for workspace tables except in the worker's system context. ID lookups always use `WHERE id = $1 AND workspace_id = $2`; miss → `404`.
2. **Database integrity.** Every workspace-owned table has `workspace_id NOT NULL`. Child tables reference parents through **composite foreign keys** `(workspace_id, parent_id) → parent(workspace_id, id)`, with `UNIQUE (workspace_id, id)` on parents. A unit can therefore never point at a property in another workspace, even through a bug.
3. **PostgreSQL Row-Level Security (defense in depth).**
   - Roles: `app_migrator` (owns tables, runs migrations), `app_user` (API; RLS enforced, no `BYPASSRLS`), `app_system` (worker system jobs and seeding; `BYPASSRLS`, never used by HTTP code).
   - Each scoped operation runs in a transaction that first calls `SELECT set_config('app.workspace_id', $1, true)` (and `app.scope`, `app.tenant_contact_id` for portal). `true` = transaction-local, so pooled connections never leak settings.
   - Policy on each workspace table (generated per table in migration SQL):
     ```sql
     ALTER TABLE units ENABLE ROW LEVEL SECURITY;
     ALTER TABLE units FORCE ROW LEVEL SECURITY;
     CREATE POLICY ws_isolation ON units
       USING (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid)
       WITH CHECK (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);
     ```
     No setting → no rows (fails closed).
   - `listings` adds a public read policy: `USING (status = 'PUBLISHED' AND current_setting('app.scope', true) = 'public')`.
   - Portal scope sets `app.workspace_id` to the tenancy's workspace and the application filters to the tenant's records; RLS guarantees the workspace boundary.
   - Prisma integration: a request-scoped Prisma client extension wraps operations in a transaction that sets the config first; multi-statement services use one interactive transaction that sets it once. **Phase 1 spike (K12)** measures overhead and confirms behavior with the connection pooler; the outcome updates ADR-0004. If RLS overhead breaks the NFR-09 targets, RLS stays on financial and tenant tables at minimum and the decision comes back to you.
4. **Isolation test suite.** Generated from the OpenAPI document: for every scoped endpoint, a user of workspace B calls it with workspace A's IDs (path, query, body) and must get `404`/`403` and no data. Runs in CI on every build; a new endpoint without isolation coverage fails the build.

---

## 6. Data model (ERD)

Conventions:
- Primary keys `uuid` (UUIDv7, time-ordered; generation method confirmed in Phase 1). Public listing URLs use `slug` (`{short-id}-{transliterated-title}`); other entities are not exposed by guessable sequence numbers.
- Money `numeric(14,2)` + `currency char(3)` with `CHECK (currency = 'EGP')` in R1 (D05.j, D16.a). Percentages `numeric(5,2)`.
- Business dates `date`; instants `timestamptz` in UTC (NFR-12).
- Every table: `created_at`, `updated_at`; mutable aggregates have `version int` for optimistic locking.
- Enums are PostgreSQL enums managed by Prisma.
- `ws` = has `workspace_id uuid NOT NULL` + RLS + composite FKs.

### 6.1 Entity map

```
users ─┬─< memberships >── workspaces ──1 workspace_settings
       ├─< invitations (by email) >─┘          │
       ├─< platform_role_grants                ├─< property_assignments >── memberships
       ├─< tenant_access >── tenant_contacts ──┤
       ├─< favorites >── listings              ├─< properties ─< units ─< leases ─< lease_parties >── tenant_contacts
       └─< notifications                       │                    │       │
                                               │                    │       ├─< charges ─< charge_adjustments
                                               │                    │       │      └─< payment_allocations >── payments ─< refunds
                                               │                    ├─< listings (optional unit_id) ─< listing_media >── media_objects
                                               │                    └─< tickets ─< ticket_events, ticket_attachments
                                               ├─< expenses (property/unit/ticket optional)
                                               ├─< documents ─< document_versions >── media_objects
                                               └─< inquiries (via listing)
Catalogue (global): property_categories, amenities, governorates ─< cities ─< areas, reason_codes, expense_categories(system)
System: audit_events, idempotency_records, notification_*, support_requests, media_objects
```

### 6.2 Tables, constraints and indexes

**Identity**

| Table | Key columns | Constraints / indexes |
|---|---|---|
| users | id, email `citext`, password_hash (argon2id), full_name, phone, email_verified_at, phone_verified_at, locale (`ar`/`en`), intent, status (`ACTIVE`,`SUSPENDED`,`PENDING_DELETION`,`ANONYMIZED`), marketing_opt_in_at, last_login_at | `UNIQUE(email)`; index (status) |
| email_verification_tokens / password_reset_tokens | id, user_id, token_hash, expires_at, used_at | `UNIQUE(token_hash)`; index (user_id) |
| user_mfa | user_id PK, totp_secret_encrypted, enabled_at, recovery_code_hashes | — |
| account_deletion_requests | id, user_id, requested_at, scheduled_for, cancelled_at, completed_at | partial `UNIQUE(user_id) WHERE completed_at IS NULL AND cancelled_at IS NULL` |
| platform_role_grants | user_id, role, granted_by, granted_at, revoked_at | partial `UNIQUE(user_id, role) WHERE revoked_at IS NULL` |
| Sessions (Redis) | `sess:{hash(sid)}` → user_id, created_at, last_seen, mfa_verified_at, ip/user-agent summary; `user_sess:{user_id}` set for revoke-all | TTL = idle timeout, capped by absolute timeout |

**Workspaces and IAM**

| Table | Key columns | Constraints / indexes |
|---|---|---|
| workspaces | id, kind (`PERSONAL`,`ORGANIZATION`), name, org_type (`AGENCY`,`MANAGEMENT_COMPANY`,`OWNER`; null for personal), personal_owner_user_id, status (`ACTIVE`,`SUSPENDED`,`CLOSED`), logo_media_id | partial `UNIQUE(personal_owner_user_id) WHERE kind='PERSONAL'`; `CHECK ((kind='PERSONAL') = (personal_owner_user_id IS NOT NULL))` |
| workspace_settings | workspace_id PK, currency, time_zone, default_locale, grace_days `CHECK 0..60`, sla_hours jsonb (per priority), payment_instructions_ar/en | — |
| roles / permissions / role_permissions | code PKs; role.grant_level | seeded |
| memberships (ws) | id, workspace_id, user_id, role, status (`ACTIVE`,`REVOKED`), invited_by, joined_at, revoked_at | `UNIQUE(workspace_id, user_id)`; `UNIQUE(workspace_id, id)`; index (user_id, status) |
| invitations (ws) | id, workspace_id, email citext, role, token_hash, invited_by, expires_at, accepted_at, revoked_at | partial `UNIQUE(workspace_id, email) WHERE accepted_at IS NULL AND revoked_at IS NULL`; `UNIQUE(token_hash)` |
| property_assignments (ws) | workspace_id, property_id, membership_id | PK(property_id, membership_id); composite FKs to properties and memberships |

**Catalogue (global, no RLS; platform writes)**

| Table | Key columns | Constraints |
|---|---|---|
| property_categories | id, code, name_ar, name_en, usage (`RESIDENTIAL`,`COMMERCIAL`,`LAND`), requires_rooms bool, active, sort | `UNIQUE(code)` |
| amenities | id, code, name_ar, name_en, applies_to, active | `UNIQUE(code)` |
| governorates / cities / areas | id, parent_id, name_ar, name_en, name_norm, centroid geography(Point), active | `UNIQUE(parent_id, name_en)`; trigram index on name_norm |
| reason_codes | id, kind (`LISTING_REJECTION`,`LISTING_REPORT`,`SUSPENSION`), code, label_ar, label_en, active | `UNIQUE(kind, code)` |
| expense_categories | id, workspace_id NULL for system rows, name_ar, name_en, active | partial `UNIQUE(lower(name_en)) WHERE workspace_id IS NULL`; `UNIQUE(workspace_id, lower(name_en))`; workspace rows also checked against system names in service |

**Marketplace**

| Table | Key columns | Constraints / indexes |
|---|---|---|
| listings (ws) | id, workspace_id, slug, created_by_membership_id, assigned_membership_id, unit_id NULL, status, operation, category_id, title, description, content_locale, price, currency, rent_period, area_m2, bedrooms, bathrooms, floor, governorate_id, city_id, area_id, location geography(Point,4326), address, advertiser_type, contact_phone, show_phone, whatsapp_enabled, video_url, submitted_at, published_at, last_approved_snapshot jsonb, rejection_reason_code, rejection_note, search_doc tsvector (generated from normalized text), search_text_norm, version | `UNIQUE(slug)`; `CHECK ((operation='RENT') = (rent_period IS NOT NULL))`; `CHECK (price > 0 AND area_m2 > 0)`; composite FK (workspace_id, unit_id) → units; GIN(search_doc); GIN(search_text_norm gin_trgm_ops); GiST(location) **partial WHERE status='PUBLISHED'**; btree (status, operation, category_id, city_id, price) partial on PUBLISHED; btree (published_at DESC) partial on PUBLISHED; btree (workspace_id, status) |
| listing_amenities | listing_id, amenity_id | PK both |
| listing_media | listing_id, media_object_id, position | PK(listing_id, media_object_id); `UNIQUE(listing_id, position)`; count ≤ 20 checked in service under `SELECT … FOR UPDATE` on the listing |
| listing_status_history | id, listing_id, from_status, to_status, actor_user_id, actor_kind (`MEMBER`,`PLATFORM`,`SYSTEM`), reason_code, note, at | index (listing_id, at) |
| favorites | user_id, listing_id, created_at | PK(user_id, listing_id) |
| contact_reveals | id, listing_id, user_id, at | index (user_id, at) — rate limit window; retention 90 days |
| listing_reports | id, listing_id, reporter_user_id, reason_code, note, status (`OPEN`,`ACTIONED`,`DISMISSED`), handled_by, handled_at | partial `UNIQUE(listing_id, reporter_user_id) WHERE status='OPEN'` |
| inquiries (ws) | id, workspace_id, listing_id, sender_user_id, name, phone, email, message, preferred_contact, consent_at, status, created_at | composite FK to listings; index (workspace_id, status, created_at); index (sender_user_id, listing_id, created_at) for the 24 h rule (checked under a transaction-scoped advisory lock on (user, listing)) |
| inquiry_events (ws) | id, inquiry_id, kind (`STATUS`,`NOTE`), from, to, note, actor, at | — |

**Operations**

| Table | Key columns | Constraints / indexes |
|---|---|---|
| properties (ws) | id, workspace_id, type (`BUILDING`,`COMPOUND`,`STANDALONE`), name, category_id, governorate/city/area ids, address, location, owner_ref_name, owner_ref_phone, status (`ACTIVE`,`ARCHIVED`), notes | `UNIQUE(workspace_id, id)`; index (workspace_id, status); trigram on name_norm |
| units (ws) | id, workspace_id, property_id, code, floor, number, usage, category_id, area_m2, bedrooms, bathrooms, asking_rent, availability (`AVAILABLE`,`UNAVAILABLE`,`ARCHIVED`) | `UNIQUE(property_id, code)`; `UNIQUE(workspace_id, id)`; composite FK (workspace_id, property_id); index (workspace_id, availability). Standalone single-unit rule: deferred constraint trigger counting units per STANDALONE property ≤ 1 |
| documents (ws) | id, workspace_id, property_id NULL, lease_id NULL, tenant_contact_id NULL, kind (`PROPERTY_DOC`,`SIGNED_LEASE`,`TENANT_ID`,`OTHER`), title, current_version | `CHECK (num_nonnulls(property_id, lease_id, tenant_contact_id) = 1)`; composite FKs |
| document_versions (ws) | id, document_id, version, media_object_id, uploaded_by, at | `UNIQUE(document_id, version)` |
| tenant_contacts (ws) | id, workspace_id, full_name, name_norm, phone, email, notes, status, pseudonymized_at | `UNIQUE(workspace_id, id)`; index (workspace_id, phone); trigram (name_norm) |
| tenant_access | id, user_id, workspace_id, tenant_contact_id, status, token_hash, invited_by, expires_at, accepted_at, revoked_at | partial `UNIQUE(tenant_contact_id) WHERE status IN ('INVITED','ACTIVE')`; `UNIQUE(user_id, tenant_contact_id)`; index (user_id, status). RLS: user-or-workspace policy |
| leases (ws) | id, workspace_id, unit_id, status (`DRAFT`,`ACTIVE`,`EXPIRED`,`TERMINATED`), start_date, end_date, rent_amount, currency, frequency (`MONTHLY`,`QUARTERLY`,`SEMI_ANNUAL`,`ANNUAL`), billing_start_date, escalation_pct, deposit_amount, opening_balance_amount, opening_balance_note, renewed_from_lease_id, terminated_on, termination_reason, activated_at, activated_by, notes, terms, version, **effective_range daterange GENERATED ALWAYS AS (daterange(start_date, coalesce(terminated_on, end_date), '[]')) STORED** | `CHECK (end_date >= start_date)`; `CHECK (rent_amount > 0)`; `CHECK (billing_start_date BETWEEN start_date AND end_date)`; `CHECK (terminated_on IS NULL OR terminated_on BETWEEN start_date AND end_date)`; partial `UNIQUE(renewed_from_lease_id)`; **`EXCLUDE USING gist (unit_id WITH =, effective_range WITH &&) WHERE (status IN ('ACTIVE','EXPIRED','TERMINATED'))`** (needs `btree_gist`); index (workspace_id, status, end_date); composite FK (workspace_id, unit_id) |
| lease_parties (ws) | lease_id, tenant_contact_id, role (`PRIMARY_TENANT`,`CO_TENANT`,`GUARANTOR`) | PK(lease_id, tenant_contact_id); partial `UNIQUE(lease_id) WHERE role='PRIMARY_TENANT'`; index (tenant_contact_id) |
| lease_status_history (ws) | id, lease_id, from, to, actor, reason, at | — |

**Finance**

| Table | Key columns | Constraints / indexes |
|---|---|---|
| charges (ws) | id, workspace_id, lease_id, unit_id, tenant_contact_id (primary at creation), type (`RENT`,`SERVICE_FEE`,`UTILITY`,`DEPOSIT`,`OTHER`), source (`SCHEDULE`,`MANUAL`,`OPENING_BALANCE`), period_start, period_end, due_date, amount, currency, allocated_total, adjusted_total, description, created_by | `CHECK (amount > 0)`; `CHECK (allocated_total >= 0 AND adjusted_total >= 0 AND allocated_total + adjusted_total <= amount)`; partial **`UNIQUE(lease_id, type, period_start) WHERE source='SCHEDULE'`** (K02); index (workspace_id, due_date); index (lease_id, due_date); index (tenant_contact_id, due_date) partial `WHERE allocated_total + adjusted_total < amount` (open charges) |
| charge_adjustments (ws) | id, charge_id, type (`DISCOUNT`,`WAIVER`,`CORRECTION`,`CANCELLATION`), amount, reason, created_by, created_at | `CHECK (amount > 0)`; append-only (UPDATE/DELETE revoked from app_user) |
| payments (ws) | id, workspace_id, tenant_contact_id, lease_id NULL, received_on, method, reference, amount, currency, allocated_total, refunded_total, status (`RECORDED`,`REVERSED`), receipt_number, reversed_at, reversed_by, reversal_reason, idempotency_key, notes | `CHECK (amount > 0)`; `CHECK (allocated_total + refunded_total <= amount)`; partial `UNIQUE(workspace_id, reference) WHERE reference IS NOT NULL`; `UNIQUE(workspace_id, receipt_number)`; `UNIQUE(workspace_id, idempotency_key)`; index (workspace_id, received_on) |
| payment_allocations (ws) | id, payment_id, charge_id, amount, created_by, created_at, reversed_at, reversed_by | `CHECK (amount > 0)`; partial `UNIQUE(payment_id, charge_id) WHERE reversed_at IS NULL`; index (charge_id) |
| refunds (ws) | id, payment_id NULL, deposit_charge_id NULL, amount, method, reference, refunded_on, reason, created_by | `CHECK (num_nonnulls(payment_id, deposit_charge_id) = 1)`; `CHECK (amount > 0)` |
| deposit_retentions (ws) | id, deposit_charge_id, amount, reason, retained_on, created_by | `CHECK (amount > 0)` |
| receipt_sequences (ws) | workspace_id, year, last_value | PK(workspace_id, year); incremented with `UPDATE … RETURNING` inside the payment transaction (row lock → gapless, D05.m) |
| expenses (ws) | id, workspace_id, property_id NULL, unit_id NULL, ticket_id NULL, category_id, spent_on, amount, currency, payee, notes, evidence_media_id, status (`RECORDED`,`VOIDED`), void_reason, voided_by, voided_at | `CHECK (amount > 0)`; `CHECK (unit_id IS NULL OR property_id IS NOT NULL)`; composite FKs; index (workspace_id, spent_on); index (property_id, spent_on) |

**Money invariants** (K03, K04): `allocated_total`, `adjusted_total`, `refunded_total` are denormalized for fast reports and are updated only inside the same transaction that inserts or reverses the detail row, after `SELECT … FOR UPDATE` on the affected charge and payment rows (locked in ascending ID order to avoid deadlocks). CHECK constraints make over-allocation impossible even if service code is wrong. A nightly reconciliation job recomputes them from detail rows and alerts on any difference.

**Maintenance**

| Table | Key columns | Constraints / indexes |
|---|---|---|
| tickets (ws) | id, workspace_id, number, property_id, unit_id, requester_user_id, requester_kind (`TENANT`,`STAFF`), tenant_contact_id NULL, category, priority, title, description, status, due_by, assignee_membership_id NULL, vendor_name, vendor_phone, cost_approved_amount, cost_approved_by, cost_approved_at, resolved_at, closed_at, close_reason, version | `UNIQUE(workspace_id, number)`; composite FKs; index (workspace_id, status, priority); index (assignee_membership_id, status); index (workspace_id, due_by) partial on open statuses |
| ticket_sequences (ws) | workspace_id PK, last_value | gaps allowed (display numbers like `MT-000123`) |
| ticket_events (ws) | id, ticket_id, kind (`STATUS`,`ASSIGNMENT`,`COMMENT`,`COST_APPROVAL`), from_status, to_status, visibility (`PUBLIC`,`INTERNAL`), body, actor_user_id, at | index (ticket_id, at); append-only |
| ticket_attachments (ws) | id, ticket_id, event_id NULL, media_object_id, visibility | ≤ 5 per submission, checked in service |

**System**

| Table | Key columns | Constraints / indexes |
|---|---|---|
| media_objects | id, workspace_id NULL (user avatars have none), owner_user_id, bucket (`PUBLIC`,`PRIVATE`), object_key, purpose (`LISTING_IMAGE`,`DOCUMENT`,`TICKET_PHOTO`,`EVIDENCE`,`AVATAR`,`LOGO`,`EXPORT`), declared_type, detected_type, size_bytes, sha256, status (`PENDING_UPLOAD`,`PROCESSING`,`READY`,`REJECTED`), variants jsonb, rejection_reason | `UNIQUE(object_key)`; index (workspace_id, status) |
| notifications | id, user_id, workspace_id NULL, category, ref_type, ref_id, title_key, params jsonb, read_at, created_at, dedupe_key | `UNIQUE(dedupe_key)`; index (user_id, read_at, created_at DESC) |
| notification_preferences | user_id, category, email_enabled | PK(user_id, category) |
| notification_deliveries | id, notification_id NULL, user_id, channel (`EMAIL`), template_code, locale, status (`QUEUED`,`SENT`,`FAILED`), attempts, provider_message_id, last_error | index (status, created_at) |
| notification_templates | id, code, channel, locale, subject, body, version, active, updated_by | `UNIQUE(code, channel, locale, version)` |
| audit_events | id, at, actor_user_id, actor_kind, workspace_id NULL, action, entity_type, entity_id, request_id, ip_hash, user_agent_hash, changes jsonb (redacted) | append-only (app_user has INSERT only); index (workspace_id, at); index (actor_user_id, at); index (entity_type, entity_id); monthly range partitions; retention 1 year (D10.e) |
| idempotency_records | scope_key (workspace or user), idempotency_key, route, request_hash, status (`IN_PROGRESS`,`DONE`), response_status, response_body, created_at, expires_at | PK(scope_key, idempotency_key); same key + different request_hash → `422 IDEMPOTENCY_KEY_REUSED`; expires after 24 h |
| support_requests | id, user_id NULL, email, category, message, status, assignee, created_at | index (status, created_at) |
| support_request_events | id, request_id, kind, body, actor, at | — |

**Extensions:** `citext`, `pg_trgm`, `btree_gist`, `postgis`, `unaccent` is **not** used for Arabic (custom normalization function instead, §8).

### 6.3 Audit event catalogue (G13)
`auth.*` (signed_up, email_verified, login_succeeded, login_failed, login_locked, password_reset_requested, password_changed, sessions_revoked, mfa_enrolled, mfa_failed) · `user.*` (profile_updated, email_change_requested, deletion_requested, deletion_cancelled, anonymized, suspended, reactivated) · `workspace.*` (created, settings_updated, suspended, reactivated) · `membership.*` (invited, invitation_revoked, joined, role_changed, revoked, left) · `property.*`, `unit.*` (created, updated, archived, availability_changed, assignment_added, assignment_removed) · `document.*` (uploaded, version_added, downloaded) · `tenant.*` (created, updated, archived, id_document_viewed, portal_invited, portal_accepted, portal_revoked) · `lease.*` (created, updated, deleted_draft, activated, renewed, terminated, expired) · `charge.*` (generated_schedule, created_manual, adjusted) · `payment.*` (recorded, allocated, allocation_reversed, reversed, refunded, credit_applied) · `deposit.*` (retained, refunded) · `expense.*` (recorded, voided) · `ticket.*` (created, transitioned, assigned, cost_approved, reopened) · `listing.*` (created, submitted, approved, rejected, taken_down, paused, resumed, archived, auto_paused, contact_revealed) · `inquiry.*` (status_changed) · `admin.*` (catalog_changed, template_changed, platform_role_granted, platform_role_revoked, audit_exported) · `export.*` (requested, downloaded).
Audit rows never contain passwords, tokens, full card or ID numbers; `changes` stores field names and non-sensitive before/after values.

---

## 7. API inventory (`/api/v1`, OpenAPI outline)

### 7.1 Conventions (NFR-11, ADR-0010)
- **Groups (OpenAPI tags & path prefixes):** `public` (anonymous), `auth`, `me` (any signed-in user), `workspace` (`/workspaces/{workspaceId}/…`), `portal` (`/portal/…`), `admin` (`/admin/…`).
- **Validation:** DTO classes with whitelist + forbid unknown properties; IDs validated as UUID; dates `YYYY-MM-DD`; money as **decimal strings** (`"10000.00"`) in JSON, never JS numbers.
- **Errors:** `{"error":{"code":"LEASE_OVERLAP","message":"<translated>","details":[{"field":"startDate","code":"…"}],"requestId":"…"}}`. Codes are stable and listed in OpenAPI. 401 unauthenticated · 403 permission/verification · 404 not found or not in scope · 409 state/uniqueness conflict · 422 business validation · 429 rate limit.
- **Pagination:** workspace/portal/admin lists use cursors: `?limit=25&cursor=…` → `{"data":[…],"page":{"nextCursor":…,"limit":25}}`, max limit 100. Public search uses page numbers (`?page=3`, 24 per page, max page 200) for shareable SEO URLs.
- **Idempotency:** `Idempotency-Key` header **required** on: lease activate/renew/terminate, payment record/reverse, allocation, refund, deposit retention, manual charge, adjustment, expense record/void. Optional elsewhere.
- **Concurrency:** mutable aggregates return `version`; updates send `If-Match: <version>` → `409 STALE_VERSION` on mismatch.
- **CSRF:** unsafe methods require header `X-CSRF-Token` equal to the session's token (from `GET /auth/csrf`), plus `Origin` check.
- **Locale:** `Accept-Language` (`ar`/`en`) picks message language.
- **Compatibility:** additive changes only within `/v1`; removals/renames need `/v2` with a deprecation period; the generated client is rebuilt on every API change in CI and type-checked against `apps/web`.

### 7.2 Endpoints
`W` = `/workspaces/{workspaceId}`. Permission names refer to §4.3.

**Auth & me**
| Method & path | Purpose | Notes |
|---|---|---|
| POST /auth/register | Sign up | rate-limited |
| POST /auth/verify-email · POST /auth/verify-email/resend | Email verification | |
| POST /auth/login · POST /auth/logout · POST /auth/logout-all | Session | |
| GET /auth/csrf | CSRF token | |
| POST /auth/password/forgot · POST /auth/password/reset | Reset | |
| POST /auth/mfa/totp/enroll · /verify · /challenge | Platform 2FA | |
| GET /me · PATCH /me · POST /me/email · POST /me/password | Profile | |
| POST /me/deletion-request · DELETE /me/deletion-request | Account deletion | |
| GET /me/workspaces · PUT /me/default-workspace | Memberships & switch | |
| GET /me/tenancies | Portal tenancies | |
| GET /me/favorites · PUT /me/favorites/{listingId} · DELETE /me/favorites/{listingId} | Favorites | |
| GET /me/inquiries | Sent inquiries | |
| GET /me/notifications · POST /me/notifications/{id}/read · POST /me/notifications/read-all · GET/PUT /me/notification-preferences | Notifications | |
| POST /me/media/uploads | Presigned upload for avatar | |

**Public**
| GET /public/catalog/categories · /amenities · /geo/governorates · /geo/governorates/{id}/cities · /geo/cities/{id}/areas | Catalogue | cached |
|---|---|---|
| GET /public/listings | Search (filters, sort, page) | |
| GET /public/listings/map | Bounding-box search, clusters | |
| GET /public/listings/{slug} | Detail | 404 unless PUBLISHED |
| POST /public/listings/{slug}/contact-reveal | Phone reveal | signed-in, verified, rate-limited |
| POST /public/listings/{slug}/inquiries | Inquiry | signed-in, verified, dedupe |
| POST /public/listings/{slug}/reports | Report | signed-in |
| POST /public/compare | Compare up to 4 IDs | |
| POST /public/contact | Contact/support form | rate-limited, honeypot |
| GET /public/sitemap/listings | Sitemap source | |

**Workspace — setup & team**
| POST /workspaces | Create organization | |
|---|---|---|
| POST /workspaces/personal | Create-or-get personal workspace | |
| GET/PATCH W · GET/PATCH W/settings | Workspace & settings | settings.manage |
| GET W/members · PATCH W/members/{id} · DELETE W/members/{id} | Members | |
| GET/POST W/invitations · DELETE W/invitations/{id} · POST W/invitations/{id}/resend | Invitations | |
| POST /invitations/{token}/accept | Accept (user scope) | |
| GET W/audit-events | Workspace audit | audit.read |

**Workspace — marketplace**
| GET/POST W/listings · GET/PATCH W/listings/{id} | Listings | |
|---|---|---|
| POST W/listings/{id}/submit · /pause · /resume · /archive | Lifecycle | |
| PUT W/listings/{id}/assignee | Assign agent | |
| POST W/listings/{id}/media · PATCH W/listings/{id}/media/order · DELETE W/listings/{id}/media/{mediaId} | Gallery | |
| GET W/inquiries · GET/PATCH W/inquiries/{id} · POST W/inquiries/{id}/notes | Inbox | |

**Workspace — operations**
| GET/POST W/properties · GET/PATCH W/properties/{id} · POST W/properties/{id}/archive | Properties | |
|---|---|---|
| GET W/properties/{id}/summary | Summary (permission-filtered) | |
| GET/PUT W/properties/{id}/assignments | Supervisor assignment | |
| GET/POST W/properties/{id}/units · GET/PATCH W/units/{id} · POST W/units/{id}/availability | Units | |
| POST W/units/{id}/listing | Advertise from unit | |
| GET/POST W/documents · POST W/documents/{id}/versions · GET W/documents/{id}/versions/{v}/download-url | Documents | |
| GET/POST W/tenants · GET/PATCH W/tenants/{id} · POST W/tenants/{id}/archive | Tenants | |
| POST W/tenants/{id}/portal-invitation · DELETE W/tenants/{id}/portal-access | Portal access | |
| GET W/tenants/{id}/balance | Balance | finance.read |
| GET/POST W/leases · GET/PATCH/DELETE W/leases/{id} | Leases (DELETE draft only) | |
| POST W/leases/{id}/activation-check | Dry-run of activation criteria + schedule preview | |
| POST W/leases/{id}/activate · /renew · /terminate | Lifecycle | idempotent |
| GET W/leases/{id}/summary-print | Printable summary | |

**Workspace — finance**
| GET W/charges · POST W/charges (manual) · GET W/charges/{id} | Charges | |
|---|---|---|
| POST W/charges/{id}/adjustments | Adjustment | idempotent |
| GET W/payments · POST W/payments · GET W/payments/{id} | Payments | idempotent |
| POST W/payments/allocation-proposal | Oldest-first proposal | |
| POST W/payments/{id}/allocations · POST W/payments/{id}/reverse | Allocate credit / reverse | idempotent |
| GET W/payments/{id}/receipt | Printable receipt | |
| POST W/refunds · POST W/deposits/{chargeId}/retentions | Refunds, retention | idempotent |
| GET/POST W/expenses · GET W/expenses/{id} · POST W/expenses/{id}/void | Expenses | |
| GET/POST/PATCH W/expense-categories | Categories | |

**Workspace — reports, maintenance, exports**
| GET W/dashboard | Widgets by permission | |
|---|---|---|
| GET W/reports/statement?scope=unit\|property\|tenant\|lease&id=…&from&to | Statement | |
| GET W/reports/collected-rent · /outstanding · /overdue · /cash-flow · /net-operating-result · /occupancy · /lease-expiries | Reports | |
| POST W/exports · GET W/exports/{id} | CSV export job + signed link | |
| GET/POST W/tickets · GET/PATCH W/tickets/{id} | Tickets | |
| POST W/tickets/{id}/transition · /assign · /comments · /attachments · /cost-approval | Ticket actions | |

**Workspace — media**
| POST W/media/uploads | Presigned upload (purpose, size, type) → upload URL + media ID | |
|---|---|---|
| POST W/media/{id}/complete | Client signals upload done → processing job | |

**Portal** (`/portal/tenancies/{accessId}/…`)
| GET …/overview · …/leases · …/leases/{id} · …/leases/{id}/documents/{docId}/download-url | Leases | |
|---|---|---|
| GET …/charges · …/payments · …/payments/{id}/receipt | Finance (own) | |
| GET/POST …/tickets · GET …/tickets/{id} · POST …/tickets/{id}/comments | Maintenance (public events only) | |
| GET …/payment-instructions | Workspace instructions text | |
| POST /portal/support-requests | Support/data request | |

**Admin** (`/admin/…`, platform scope + MFA)
| GET /admin/dashboard | KPIs | |
|---|---|---|
| GET /admin/moderation/listings · GET /admin/moderation/listings/{id} · POST …/approve · …/reject · …/take-down | Moderation | |
| GET /admin/reports · POST /admin/reports/{id}/dismiss | Listing reports | |
| GET /admin/users · GET /admin/users/{id} · POST …/suspend · …/reactivate | Users (metadata) | |
| GET /admin/workspaces · GET /admin/workspaces/{id} · POST …/suspend · …/reactivate | Workspaces (metadata) | |
| CRUD /admin/catalog/{categories,amenities,governorates,cities,areas,reason-codes,expense-categories} | Catalogue | |
| GET/PATCH /admin/support-requests · POST /admin/support-requests/{id}/events | Support | |
| GET/POST /admin/notification-templates · POST …/{id}/preview | Templates | |
| GET /admin/audit-events · POST /admin/audit-events/export | Audit | |
| GET /admin/jobs/failed · POST /admin/jobs/{id}/retry | Failed jobs | |
| GET/POST/DELETE /admin/platform-roles | Platform role grants | SUPER_ADMIN |
| GET /admin/deletion-requests | Deletion queue | |

**Health:** `GET /health/live`, `GET /health/ready` (DB, Redis, storage reachable) — not under `/api/v1`, not public through the proxy except `live`.

---

## 8. Search (D02.j, ADR-0008)

- `normalize_ar_en(text)` SQL function (IMMUTABLE) + an identical TypeScript implementation (tested for equality): lower-case Latin; remove Arabic diacritics and tatweel; أ إ آ ٱ → ا; ى → ي; ة → ه; ؤ → و; ئ → ي; Arabic-Indic digits → 0–9; collapse whitespace.
- `search_doc` = `to_tsvector('simple', normalized title || category names || area names)` weighted (title A, location B, description C). `simple` config (no stemming) because PostgreSQL has no Arabic stemmer; trigram similarity on `search_text_norm` handles near-matches and typos.
- Query: filters on indexed columns first, then `search_doc @@ plainto_tsquery('simple', normalized q)` OR `search_text_norm % normalized q`, ranked by `ts_rank` + similarity, then the chosen sort.
- Map: `location && ST_MakeEnvelope(...)` on the partial GiST index; clustering by grid (`ST_SnapToGrid`) server-side when > 500 points.
- Arabic query test corpus (≥ 50 queries) is part of the integration suite (K11).
- Caching: public search responses cached in Redis 60 s keyed by normalized query; listing detail cached until a listing change event invalidates it; Next.js uses ISR/tag revalidation for detail pages triggered by the API.

---

## 9. Media and documents (D02.e, D12.c, ADR-0009)

1. Client asks `POST …/media/uploads` with purpose, file name, size, declared type → API checks limits and permission, creates `media_objects(PENDING_UPLOAD)`, returns a presigned PUT URL to the **private quarantine** prefix (5 min).
2. Client uploads directly to storage, then calls `…/complete`.
3. Worker job `media.process`: reads bytes, sniffs magic bytes, rejects mismatches; images → decode/re-encode to WebP at 3 widths (e.g. 400/1024/1920), strip all metadata, write to the **public bucket** (listing images, avatars, workspace logos) or the **private bucket** (ticket photos, expense evidence images); documents (PDF/JPEG/PNG) → scanned by ClamAV; clean → private bucket; infected → `REJECTED` + audit.
4. Only `READY` media can be attached. Private downloads: API checks permission, then returns a presigned GET URL valid 5 minutes with `Content-Disposition: attachment`.
5. Orphaned `PENDING_UPLOAD` objects older than 24 h are deleted by a job.

Buckets: `public-media` (CDN-friendly, immutable keys), `private-docs`, `quarantine`, `exports` (lifecycle: delete after 7 days), `backups` (separate credentials).

---

## 10. Background jobs (NFR-07, ADR-0007)

BullMQ queues on Redis, processed by the worker entrypoint. Every job has a deterministic `jobId` or a database dedupe key; handlers are idempotent; retries with exponential backoff (max 5); failures land in a failed set visible in admin.

| Job | Trigger | Schedule (workspace TZ) | Idempotency |
|---|---|---|---|
| media.process | upload complete | — | media status check |
| email.send | notification created | — | delivery row status |
| leases.expire | scheduler | daily 00:15 | status transition guarded by `WHERE status='ACTIVE'` |
| reminders.rent_due / overdue / lease_expiry | scheduler | daily 08:00 | `notification_dispatch_log UNIQUE(kind, ref_id, recipient, period_key)` |
| digest.overdue | scheduler | daily 08:00 | same |
| tickets.overdue | scheduler | hourly | same |
| sitemap.rebuild | listing published/unpublished + hourly | — | single-flight lock |
| exports.csv | user request | — | export row status |
| accounts.anonymize | scheduler | daily 02:00 Cairo | request status |
| finance.reconcile | scheduler | daily 03:00 Cairo | read-only; alerts |
| media.cleanup_orphans | scheduler | daily | — |
| demo.reset (demo env only) | scheduler | daily 04:00 Cairo | env flag |

Scheduled jobs that depend on workspace time run hourly and process the workspaces whose local time has reached the slot, so each workspace gets its run once per local day.

---

## 11. Frontend architecture (ADR-0012)

- One Next.js app (App Router). Route groups: `[locale]/(public)` (SSR/ISR, SEO, `ar` default, `en`), `app/`, `portal/`, `admin/` (authenticated, rendered dynamically; locale from user preference, `dir` set on `<html>`).
- Data: server components call the API with the forwarded cookie through the generated client; client mutations use the same client via a query/cache library with CSRF header. No business rules in the web app beyond form hints; the API is authoritative.
- i18n: message catalogs `ar.json` / `en.json`; ICU plurals; `Intl.NumberFormat('ar-EG-u-nu-latn')` for Western digits in Arabic (D16.a); dates formatted in the workspace time zone.
- RTL: CSS logical properties only (`margin-inline-start`, etc.); icons that imply direction are mirrored; tests run both directions.
- Design system: original tokens (color, type, spacing), components built on accessible headless primitives; focus states visible; target sizes ≥ 24 px.
- Route guards in the web app only improve UX; every protection is enforced by the API.

### 11.1 Screen inventory

**Public** `/{locale}/…`
| Screen | Route | Features |
|---|---|---|
| Home | `/` | search entry, latest listings, categories by governorate |
| Search (list + map toggle) | `/search` | M03-F01–F03 |
| Listing detail | `/l/{slug}` | M03-F04, F07, M02-F04, F10 |
| Compare | `/compare` | M03-F06 |
| Favorites | `/favorites` | M03-F05 |
| My inquiries | `/account/inquiries` | M03-F07 |
| Sign up / sign in / verify / forgot / reset | `/auth/*` | M01-F01–F04 |
| Account: profile, security, notifications, deletion | `/account/*` | M01-F07, F08, M16-F03 |
| Invitation accept (team / tenant) | `/invite/{token}` | M01-F10, M06-F04 |
| Onboarding (start managing / advertising / create organization) | `/start` | M01-F09 |
| Contact, privacy, terms, about | `/contact`, `/privacy`, `/terms`, `/about` | M18-F02, §8 |
| 404 / 410 / error | — | |

**Management** `/app/{workspaceId}/…`
| Screen | Features |
|---|---|
| Workspace switcher (global) | M01-F11 |
| Dashboard | M10-F08 |
| Listings list, editor (wizard), preview, status history | M02-F01–F06 |
| Inquiries inbox and detail | M03-F08 |
| Properties list, property detail (summary, units, leases, tickets, documents, assignments tabs), property form | M04-F01–F08 |
| Unit detail (leases history, listing link, availability), unit form | M04-F02, F04, F05 |
| Tenants list, tenant detail (leases, balance, documents, portal access), form | M06-F01–F05 |
| Leases list (filters, expiring views), lease wizard, activation check, lease detail (schedule, charges, payments, documents, renewal/termination), print summary | M07-* |
| Charges (receivables) list with status filters; manual charge form; adjustment dialog | M08-F01, F06 |
| Payments list, record payment (with allocation editor), payment detail, receipt print, reversal dialog, refunds | M08-F02–F08, F10 |
| Expenses list, form, void dialog; categories | M09-* |
| Reports: statements, collected, outstanding, overdue, cash flow, NOR, occupancy, expiries; CSV export | M10-* |
| Maintenance queue (list/board), ticket detail (timeline, assignment, cost approval), new ticket | M11-* |
| Team: members, invitations, roles explanation | M01-F10 |
| Settings: workspace profile, time zone, grace days, SLA, payment instructions, audit log | M01-F09, D05.f, D07.a |
| Notifications | M16-F01 |

**Tenant portal** `/portal/…`
| Screen | Features |
|---|---|
| Tenancy picker (if > 1) | M06-F06 |
| Overview (next due, balance, open tickets) | M06-F05/F06 |
| Leases and lease detail (documents) | M06-F06, F11 |
| Charges and payments, receipt view | M06-F06 |
| Maintenance list, new request, request detail | M06-F07 |
| Payment instructions | D05.h |
| Notifications, account, support request | M06-F08, F10 |

**Admin** `/admin/…`
| Screen | Features |
|---|---|
| 2FA enroll / challenge | D19.a |
| Dashboard | M19-F01 |
| Moderation queue, listing review (diff) | M02-F09 |
| Reports queue | M02-F10 |
| Users, user detail (metadata), suspend | M19-F02 |
| Workspaces, workspace detail (metadata), suspend | M19-F02, F07 |
| Catalogue editors (categories, amenities, geography, reason codes, expense categories) | M19-F03 |
| Support requests | M19-F05 |
| Notification templates (edit, preview, versions) | M19-F05 |
| Audit log search and export | M19-F06 |
| Failed jobs | NFR-07 |
| Platform roles | D19.a |

---

## 12. Security design (NFR-02–05)

| Topic | Design |
|---|---|
| Passwords | argon2id, parameters tuned in Phase 1 to ~100–250 ms on the VPS; breached/common password list check |
| Sessions | 256-bit random ID; only its hash stored in Redis; rotated at login and privilege change (2FA); idle 7 d / absolute 30 d (D01.e) |
| CSRF | SameSite=Lax + synchronizer token header + Origin check |
| Rate limits | Redis sliding window per IP and per account; values in config: login 5/15 min per email+IP, register 10/h per IP, reset 3/h per email, verify resend 3/h, inquiries 20/day/user, contact reveals 20/day/user, uploads 100/h/user, public search 60/min/IP, contact form 5/h/IP |
| Headers | HSTS, CSP (nonce-based scripts, map tile and storage origins whitelisted), X-Content-Type-Options, Referrer-Policy strict-origin-when-cross-origin, frame-ancestors 'none' |
| Input/output | DTO whitelist; text fields stored as plain text and escaped on output (React); no HTML input in R1; CSV injection escaping |
| IDOR | §5 layers + isolation suite |
| Files | §9; no SVG; content sniffing; ClamAV; signed URLs 5 min |
| Secrets | environment variables from a server-side `.env` with 600 permissions, injected by Compose; CI secrets in GitHub encrypted secrets; nothing in the repo; startup validation fails fast on missing config |
| Logs | pino JSON; redaction paths for auth headers, cookies, passwords, tokens, email, phone; request ID propagated web → api → jobs |
| Supply chain | lockfile committed; `pnpm audit` + dependency review + secret scanning in CI; Renovate-style update PRs reviewed manually |
| Platform | 2FA mandatory; admin actions audited; no private-record endpoints |
| Data protection (G15) | data minimization (no national ID number), consent records, deletion/anonymization job, retention per D10.e, privacy policy |

---

## 13. Deployment and operations (D12.b, ADR-0011)

- **Demo VPS** (suggested starting size 4 vCPU / 8 GB RAM / 160 GB SSD; ClamAV alone needs ~1.5 GB RAM) running Docker Compose: `proxy` (Caddy, automatic TLS), `web`, `api`, `worker`, `postgres` (with PostGIS), `redis` (AOF persistence), `clamav`. Object storage external (R2 or S3, D12.c); local development uses an S3-compatible container.
- **CI/CD (GitHub Actions):** lint → typecheck → unit → integration (Testcontainers) → isolation suite → build images → E2E against compose → push images to GHCR → deploy job (SSH, `docker compose pull && up -d`, migrations run by a one-off `api migrate` container before the new API starts).
- **Migrations:** forward-only, reviewed SQL; expand/contract for breaking changes; migration runs with `app_migrator`.
- **Backups:** nightly `pg_dump` (custom format) encrypted and pushed to the backups bucket, 30-day retention (D10.e); Redis is not a system of record (sessions and queues can be rebuilt; queued jobs are re-derivable from DB state). Monthly automated restore into a scratch container with row-count and checksum verification; RPO 24 h, RTO 4 h (D12.d).
- **Observability:** structured logs to files with rotation (and optionally a hosted log sink later); error tracking with a hosted free tier or a self-hosted alternative (choice in Phase 1, ARCH-P02); uptime check on `/health/live` from an external free monitor; alerts by email on 5xx spikes, failed jobs, backup failure, disk > 80 %.
- **Environments:** local (compose), CI (ephemeral), demo (public). No separate staging in R1 (D12.b); release candidates are validated on CI's full-stack E2E environment.

---

## 14. NFR targets and how they are checked

| Area | Target | Check |
|---|---|---|
| Data volume (D12.d) | 200 workspaces, 20k units, 50k listings, 500k charges | load-test seed generator |
| Public search | p95 < 500 ms at 20 req/s | k6 (or equivalent) against demo-size data on demo-size hardware |
| Management API | p95 < 300 ms for list/detail endpoints at 10 req/s | same |
| Reports | statement and dashboard p95 < 1 s for a 500-unit workspace; larger → export job | same |
| Availability | best effort; health checks + restart policies | uptime monitor |
| RPO / RTO | 24 h / 4 h | restore drill |
| Accessibility | WCAG 2.2 AA core flows | axe in Playwright, manual keyboard pass |
| Security | zero open critical/high findings at release | CI scans + threat review |

---

## 15. Open architecture proposals (approve with this document)

| ID | Proposal | Alternative |
|---|---|---|
| ARCH-P01 | Workspace in the URL path (`/workspaces/{id}/…` and `/app/{id}/…`) rather than a header or session-only selection. Explicit, cacheable, testable; membership still checked every request. | `X-Workspace-Id` header |
| ARCH-P02 | Error tracking: hosted free tier (e.g. Sentry) with PII scrubbing; fall back to self-hosted if terms don't fit. | logs only |
| ARCH-P03 | Transactional email for the demo: a provider's free tier; locally an SMTP catcher. Provider chosen in Phase 1 after checking free-tier terms. | SMTP from the VPS (poor deliverability) |
| ARCH-P04 | Map tiles: MapLibre GL + a free-tier vector tile provider with a domain-restricted key (D02.g); provider chosen in Phase 1. | self-hosted tiles (heavy) |
| ARCH-P05 | Money in JSON as decimal strings. | numbers (unsafe) |
| ARCH-P06 | Composite foreign keys with `workspace_id` on all workspace tables. | single-column FKs + RLS only |
| ARCH-P07 | No staging environment in R1; full-stack E2E in CI is the pre-deploy gate. | a second VPS |

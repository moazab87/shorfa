# PRD v1 — Release 1

**Product:** Shorfa (شُرفة) — Real Estate Management & Marketplace SaaS (name chosen 2026-12-21, D15)
**Version:** 1.0 · **Status:** Approved by the owner on 2026-12-21 · **Date:** 2026-12-21
**Sources:** `docs/spec/specification-v1.0.pdf` (spec), `docs/phase-0/phase-0-analysis.md` (feature IDs, Cxx, Gxx, Kxx), `docs/decisions/decision-register.md` (Dxx, authoritative).
**Companions:** `docs/architecture/architecture-v1.md`, `docs/plan/implementation-plan-v1.md`, `docs/adr/`.

---

## 0. How to read this PRD

- Every requirement keeps its Phase 0 ID (`Mxx-Fyy`). Acceptance scenarios are numbered `Mxx-Fyy.ACn` and written as **Given / When / Then**. Each scenario becomes at least one automated test (test level in brackets: U unit, I integration, E end-to-end, S security/UX).
- Business rules cite the accepted decision they come from (`D04.c`). A rule with no citation is either in the spec itself or is a **new proposal** listed in §9 (`PRD-Pxx`) and needs your approval with this PRD.
- Actor codes follow Phase 0: V visitor · RU registered user · OW owner · CA company admin/manager · BR broker · AC accountant · SV supervisor · TN tenant · MS maintenance staff · PA platform admin · SYS system/job.
- Workspace roles (D01.f): `OWNER`, `ADMIN`, `MANAGER`, `ACCOUNTANT`, `SUPERVISOR`, `MAINTENANCE`, `AGENT`. Platform roles (D19.a): `SUPER_ADMIN`, `MODERATOR`, `SUPPORT`. The full permission matrix is in the architecture document §4.

---

## 1. Product summary

### 1.1 Problem
Owners, brokers and small property-management companies in Egypt advertise units on one tool and run the tenancy that follows (contracts, rent, expenses, repairs) on paper, spreadsheets and chat. The product joins the two: a public marketplace that brings tenants and buyers in, and a management workspace that runs what happens after a unit is rented.

### 1.2 Purpose of Release 1 (D13.a)
A portfolio product built to production standards. It runs as a public demo with synthetic data. External providers run in sandbox or test mode. No real money moves through the system.

### 1.3 Release 1 goals
| # | Goal | Evidence at release |
|---|---|---|
| G1 | A visitor can find a published listing by text, filters or map and send an inquiry the advertiser can answer. | Phase 2 gate E2E |
| G2 | An owner or company can register properties, units, tenants and leases, and activating a lease produces the correct charge schedule exactly once. | Phase 3 gate concurrency tests |
| G3 | An accountant can record payments, allocate them, correct mistakes without deleting history, and produce statements that reconcile to the cent. | Phase 4 gate reconciliation tests |
| G4 | A tenant can see only their own lease, charges and receipts, and report a repair. | Isolation suite + portal E2E |
| G5 | No user can read or change another workspace's data. | Isolation suite in CI on every build |
| G6 | Arabic (RTL, default) and English (LTR) work on every screen down to 360 px width. | E2E + axe checks |

### 1.4 Non-goals for Release 1
Spec non-goals (escrow, commission settlement, certified e-signature, full ERP, bank reconciliation, lending, native app, production AI, payment processing) plus the deferred modules from D14: subscriptions and plans (M12), featured listings (M02-F07), developer projects (M05), service requests and purchase leads (M13–M14), calculators and valuation (M15), assistant (M17), CMS content (M18-F01), online rent payment (M06-F09, M08-F09), Google/Apple sign-in (D01.d), phone OTP (D01.c), SMS/WhatsApp (D10.a), bulk import (D03.g), PDF exports (D05.o), owner statements for managed properties (D03.e), support access to private workspace data (D10.d).

Code keeps one entitlement check point that always allows in R1 and reads no hardcoded limits, so M12 can plug in later (C02).

---

## 2. Surfaces and users

| Surface | Route root | Users | R1 content |
|---|---|---|---|
| Public marketplace | `/{locale}/…` | V, RU | Home, search (list + map), listing detail, compare, favorites, auth, legal pages, contact form |
| Management workspace | `/app/…` | OW, CA, BR, AC, SV, MS (by role) | Dashboard, listings, inquiries, properties, units, tenants, leases, charges, payments, expenses, statements, reports, maintenance, team, settings |
| Tenant portal | `/portal/…` | TN | Overview, leases, charges and receipts, maintenance requests, notifications, account |
| Platform administration | `/admin/…` | PA | Dashboard, moderation queue, reports, users and workspaces (metadata), catalogue, support requests, notification templates, audit log |

One person can be all of these at once: a marketplace user, a member of several workspaces with a role in each (D01.a), and a tenant in other workspaces through portal access (C09).

---

## 3. Global product rules

| Rule | Value | Source |
|---|---|---|
| Market | Egypt | D16.a |
| Languages | Arabic default, English; full RTL/LTR; Western digits for money and dates in both | D16.a |
| Currency | EGP, 2 decimals, `numeric(14,2)`; currency stored on every money record; one currency per workspace | D05.j, C11 |
| Rounding | Half-up, only where the system generates an amount (proration, escalation) | D05.j |
| Time | Stored in UTC; business time zone per workspace, default `Africa/Cairo`; due dates, lease dates and expense dates are date-only | D16.a, NFR-12 |
| Business date | "Today" for a workspace = current date in its time zone | D05.f |
| Deletion | Records referenced by other records are archived, never deleted. Activated leases, charges, payments, allocations, adjustments and audit events are never deleted or rewritten. | M04-F01, M07-F12, M08-F06 |
| Corrections | Through reversal, adjustment or void records with a reason, actor and timestamp | M08-F06, M09-F05 |
| Accessibility | WCAG 2.2 AA on core flows; keyboard-operable; layouts to 360 px | D16.c |
| Browsers | Last two versions of Chrome, Edge, Firefox, Safari; iOS Safari; Android Chrome | D16.c |
| States in UI | Every list and form has loading, empty, error and permission-denied states | NFR-10 |
| Errors | Users never see stack traces or internal IDs of other workspaces; messages are translated | NFR-11 |
| Configuration | Grace days, SLA hours, payment instructions, expense categories, notification templates, rate limits are data or environment configuration, never constants in code | Spec §22 |

---

## 4. Release 1 scope by module

`R1` in scope · `Def` deferred · `Part` partly in scope (what is in is stated).

| Module | R1 features | Deferred |
|---|---|---|
| M01 Auth & workspaces | F01–F05, F07–F12 | F06 (social sign-in) |
| M02 Listings | F01–F06, F08–F10 | F07 (featured) |
| M03 Discovery | F01–F09 | — |
| M04 Properties | F01–F08; F09 Part: standalone properties (D03.a) and owner reference contact (D03.e) | F09: shared occupancy, reserved units, co-ownership, transfer |
| M05 Projects | — | all |
| M06 Tenants & portal | F01–F08, F10, F11 | F09 (online payment) |
| M07 Leases | F01, F02, F03 Part (printable summary, not a contract, D04.a), F04–F10, F12 | F11 (e-signature) |
| M08 Collections | F01–F08, F10 | F09 (gateway) |
| M09 Income & expenses | F01 (manual non-rent charges, D05.k), F02, F03, F04 Part (payee only, no approval workflow, D05.n), F05 | — |
| M10 Reports | F01–F09 (F09 = CSV, D05.o) | F10 (advanced tier) |
| M11 Maintenance | F01–F08, F09 Part (vendor name/phone as text, D07.c) | vendor accounts |
| M12–M15, M17 | — | all |
| M16 Notifications | F01–F03, F04 Part (in-app + email, D10.a) | SMS, WhatsApp, push |
| M18 Content | F02 (contact/support form) | F01 (CMS) |
| M19 Admin | F01 (basic), F02, F03, F05 Part (support requests + templates), F06, F07 | F04 (plans) |

---

## 5. Key workflows and state machines

### 5.1 Listing (M02-F02, C03, D02.d)
```
DRAFT ──submit──► PENDING_REVIEW ──approve──► PUBLISHED ──pause──► PAUSED ──resume──► PENDING_REVIEW*
  ▲                     │                        │   ▲                │
  │                  reject                 material edit            archive
  │                     ▼                        │   │                ▼
  └──────edit─────── REJECTED ◄──takedown (PA)───┘   │             ARCHIVED (terminal)
                                                 resume (no material change since approval) → PUBLISHED
```
- Any non-archived state can be archived by the advertiser. ARCHIVED is terminal.
- *Resume returns straight to PUBLISHED when no material field changed while paused; otherwise it goes to PENDING_REVIEW (D02.d).
- Material fields: price, title, description, location (governorate/city/area/coordinates/address), media set (D02.d; description added as PRD-P11).
- Moderator takedown of a published listing moves it to REJECTED with a reason (PRD-P12). No extra state.
- Lease activation on a linked unit pauses linked RENT listings that are PUBLISHED (D03.d); the system never republishes.

### 5.2 Lease (spec §M07, C05, D04.*)
```
DRAFT ──activate──► ACTIVE ──(end date passes, job)──► EXPIRED
  │                   │
delete (PRD-P01)   terminate (effective date) ──► TERMINATED
```
- Renewal creates a new DRAFT lease linked by `renewed_from`; the predecessor ends as EXPIRED at its end date (C05, D04.e). One successor per lease.
- No `PENDING_SIGNATURE` in R1 (D04.k).

### 5.3 Charge (derived status, M08-F04/F05)
A charge has an amount; its outstanding amount = amount − active allocations − adjustments. Displayed status is derived at the business date:
`CANCELLED` (fully adjusted by CANCELLATION) · `PAID` (outstanding = 0) · `PARTIALLY_PAID` · `OVERDUE` (outstanding > 0 and business date > due date + grace days) · `DUE` (outstanding > 0, due date ≤ business date ≤ due + grace) · `UPCOMING` (due date in the future).

### 5.4 Payment
`RECORDED ──reverse (reason)──► REVERSED`. Reversal removes its allocations' effect through reversal records; it does not delete anything.

### 5.5 Maintenance ticket (M11-F02, D07.b)
```
NEW ──triage──► TRIAGED ──assign──► ASSIGNED ──start──► IN_PROGRESS ──resolve──► RESOLVED ──close──► CLOSED
 │                 │                   │  ▲ reassign           │                     │               │
 └──reject────────┴──reject (reason)  │  └──────────────────────┘                  reopen (MANAGER)  reopen (MANAGER)
 cancel (reason) from NEW/TRIAGED/ASSIGNED                                          → ASSIGNED or TRIAGED (PRD-P21)
```
Terminal: CLOSED (until reopened), REJECTED, CANCELLED. Every transition records actor, time, from, to and optional reason.

### 5.6 Inquiry (D02.k)
`NEW → CONTACTED → CLOSED`, plus `NEW → CLOSED`. Advertiser-only transitions.

### 5.7 Tenant portal access (C09, D10.b)
`INVITED ──accept (verified email)──► ACTIVE ──revoke──► REVOKED`; `INVITED ──7 days──► EXPIRED`.

---

## 6. Functional requirements and acceptance scenarios

### M01 — Authentication, users and workspaces

**M01-F01 Sign up.** Fields: full name, email, password, optional phone, preferred language, account intent (looking for property / owner / broker / company; drives onboarding only, never permissions, PRD-P09), acceptance of terms and privacy policy, separate optional marketing opt-in (D10.f). Password policy: minimum 10 characters, checked against a list of common passwords; no composition rules.
- AC1 [I,E] Given a new email, when a visitor submits valid data, then an `UNVERIFIED` user is created, a verification email is sent in the chosen language, and the visitor is signed in with restricted access.
  - *Amended 2026-12-22 (PRD-P26):* sign-up does **not** create a session, so AC2's identical response holds (a session cookie only for new emails would reveal which addresses exist). The visitor signs in with their password afterwards and has restricted access until the email is verified.
- AC2 [I,S] Given an email already registered, when someone signs up with it, then the response is the same as AC1 ("check your email") and the existing owner receives a "someone tried to register" email; no account enumeration.
- AC3 [I] Given terms are not accepted, then sign-up is rejected with a field error.
- AC4 [S] Given 10 sign-ups from one IP within the configured window, then further attempts get `429` with a translated message.

**M01-F02 Verify email.** Single-use link, valid 24 h, hashed at rest. Phone stored unverified (D01.c).
- AC1 [I] Given a valid unused link, when opened, then `email_verified_at` is set and the token is consumed.
- AC2 [I] Given a used or expired link, then the user sees "link invalid or expired" and can request a new one (rate-limited: 3 per hour).
- AC3 [I,S] Given an unverified user, when they call a restricted operation (create workspace, submit inquiry, record anything), then the API returns `403 EMAIL_NOT_VERIFIED`. Browsing, favorites and profile still work.

**M01-F03 Sign in / sign out.**
- AC1 [I,E] Given correct credentials, then an opaque session is created in Redis and set as an httpOnly, Secure, SameSite=Lax cookie (D01.e).
- AC2 [S] Given a wrong password or unknown email, then the same generic error is returned in similar time.
- AC3 [S] Given 5 failed attempts for one email+IP within 15 minutes (configurable), then further attempts are refused for the window and a security event is audited.
- AC4 [I] Given a signed-in user, when they sign out, then the session is deleted server-side and the cookie cleared; replaying the old cookie returns `401`.
- AC5 [I] Given a user, when they choose "sign out of all devices", then all their sessions are deleted.

**M01-F04 Password reset.** Single-use token, 30 min, hashed at rest, never logged.
- AC1 [I] Given a reset request for any email, then the response is identical whether or not the account exists.
- AC2 [I] Given a valid token, when a new password is set, then all existing sessions of that user are revoked and a notification email is sent.
- AC3 [S] Given request logs, then no token, password or reset link appears in logs (log redaction test).

**M01-F05 Session expiry and revocation.** Idle timeout 7 days, absolute 30 days, configurable (D01.e).
- AC1 [I] Given a session idle longer than the idle timeout, then the next request returns `401` and the session is deleted.
- AC2 [I] Given a platform admin suspends a user, then every session of that user stops working on the next request (no waiting for expiry).
- AC3 [I] Given a membership is revoked, then the next request scoped to that workspace returns `403`, without signing the user out of other workspaces.

**M01-F07 Profile.** Name, phone, language, avatar (image rules as listing images, 1 image), notification preferences link, change email (re-verification of new address, old one notified), change password (requires current password).
- AC1 [E] Given a profile change, then it is saved and audited (without secret values).
- AC2 [I] Given an email change, then the old email stays active until the new one is verified.

**M01-F08 Account deletion request.** (D10.e)
- AC1 [I] Given a user requests deletion and confirms with their password, then the account is marked `PENDING_DELETION`, sessions are revoked and the user can cancel by signing in within 30 days.
- AC2 [I] Given 30 days have passed, then the job anonymizes the profile (name, email, phone, avatar), keeps workspace business records with the personal reference pseudonymized, and audits the action.
- AC3 [I] Given the user is the only `OWNER` of an organization workspace with other members, then the request is blocked until ownership is transferred to another member.

**M01-F09 Create workspace.** Personal workspace: at most one per user, created on demand from onboarding ("start managing" or "start advertising"), PRD-P08. Organization workspace: name, optional logo, contact phone; creator becomes `OWNER`. Workspace settings: currency EGP (fixed in R1), time zone (default `Africa/Cairo`), default language, grace days (default 0, D05.f), SLA hours per priority (D07.a defaults), tenant payment instructions text (D05.h).
- AC1 [I] Given a verified user without a personal workspace, when they start managing, then one personal workspace is created with them as `OWNER`; a second attempt returns the existing one.
- AC2 [I] Given a verified user, when they create an organization, then it is created with them as its only `OWNER`.
- AC3 [I] Given an unverified user, then creation returns `403 EMAIL_NOT_VERIFIED`.

**M01-F10 Invitations and membership.** Invite by email with a role; link valid 7 days, single use. Personal workspaces cannot invite (they hold one member) — a user who needs a team creates an organization (PRD-P08).
- AC1 [I,S] Given an `ADMIN`, when they invite someone as `OWNER`, then the API refuses (`403 ROLE_ABOVE_GRANTOR`). Only an `OWNER` can grant `OWNER` or `ADMIN`; `ADMIN` can grant `MANAGER` and below.
- AC2 [I] Given a pending invitation, when the invitee signs in with the same verified email and accepts, then an active membership with that role is created and the invitation consumed.
- AC3 [I,S] Given a signed-in user whose email differs from the invitation's, then acceptance is refused.
- AC4 [I] Given an `OWNER` revokes a membership, then the member loses access immediately (M01-F05.AC3); their past actions stay attributed in history.
- AC5 [I] Given the last `OWNER` tries to leave or be demoted, then the API refuses.
- AC6 [I] Given a duplicate pending invitation for the same email, then the existing one is re-sent instead of creating another.

**M01-F11 Switch active workspace.**
- AC1 [I,S] Given a user with memberships in A and B, when they request any `/workspaces/{B}/…` endpoint, then the API checks an active membership in B on that request; a workspace ID without membership returns `404` (not `403`, so existence is not revealed).
- AC2 [E] Given the workspace switcher, when the user picks B, then the UI loads B's dashboard and remembers B as the default for the next sign-in.

**M01-F12 Multiple roles through memberships.** One role per membership (D01.f).
- AC1 [U] Given a membership, then exactly one role is stored; a role change replaces it and is audited.

### M02 — Listings

**M02-F01 Create/edit listing.** Mandatory (D02.a): title, description, operation (SALE/RENT), category, price > 0, currency EGP, rent period (RENT only: monthly, quarterly, semi-annual, annual, daily is not offered), area m² > 0, governorate, city, area, map pin inside Egypt's bounding polygon, ≥1 image before submission. Rooms and bathrooms required for residential categories. Optional: amenities, address line, floor, finishing, YouTube video URL (D02.e), contact preferences (F04). Content language chosen per listing (D02.i).
- AC1 [I] Given a draft missing mandatory fields, when submitted for review, then the API returns `422` with one error per missing field; saving the draft itself is allowed.
- AC2 [I] Given a SALE listing with a rent period, then validation fails.
- AC3 [I,S] Given an `AGENT`, when they edit a listing they neither created nor are assigned to, then the API returns `404` (D01.g).
- AC4 [E] Given an owner on a 360 px Arabic screen, when they complete the form, then the listing is saved with all fields shown correctly RTL.

**M02-F02 Lifecycle.** As §5.1.
- AC1 [U] Given each state, then only the transitions in §5.1 are allowed; every other transition returns `409 INVALID_TRANSITION`.
- AC2 [I] Given a PUBLISHED listing, when its price changes, then it becomes PENDING_REVIEW and disappears from public search until approved (D02.d).
- AC3 [I] Given a PUBLISHED listing, when only non-material fields change (amenities, rooms, contact preferences), then it stays PUBLISHED.
- AC4 [I] Given a REJECTED listing, when the advertiser edits it, then it returns to DRAFT and can be resubmitted.
- AC5 [I] Given any transition, then a status history row stores from, to, actor, reason and time.

**M02-F03 Media gallery.** Up to 20 images, JPEG/PNG/WebP, max 10 MB each; re-encoded to WebP in three sizes; EXIF and GPS stripped; no SVG; order editable; first image is the cover (D02.e).
- AC1 [I,S] Given a file whose bytes are not JPEG/PNG/WebP (regardless of extension or declared type), then the upload is rejected.
- AC2 [I] Given a 21st image, then it is rejected with `LIMIT_REACHED`.
- AC3 [I] Given an uploaded image, then it is not publicly reachable until processing finishes, and processed variants contain no EXIF metadata.
- AC4 [S] Given an image belonging to workspace A, when workspace B tries to attach its media ID to B's listing, then the API refuses.

**M02-F04 Advertiser type and contact preferences.** Advertiser type is derived: personal workspace whose owner chose "owner" → OWNER; personal workspace of a broker → BROKER; organization → its declared type (agency, management company, owner). Contact phone and WhatsApp are optional per listing and never shown to anonymous visitors (D02.c).
- AC1 [I,S] Given an anonymous visitor, then the listing detail API never contains the phone number.
- AC2 [I] Given a signed-in verified user, when they press "show phone", then the number is returned and a reveal is logged; more than 20 reveals per user per day (configurable) returns `429`.

**M02-F05 Link listing to a unit.** Optional; the unit must belong to the same workspace and be visible to the actor (D02.b).
- AC1 [I,S] Given a unit ID from another workspace, then linking fails with `404`.
- AC2 [I] Given a listing linked to a unit, then the public page shows only listing fields, never unit operational data (tenant, lease, finance).

**M02-F06 Auto-pause on occupancy.** (D03.d)
- AC1 [I] Given a PUBLISHED RENT listing linked to a unit, when a lease on that unit is activated, then the listing becomes PAUSED in the same transaction and the advertiser is notified.
- AC2 [I] Given that lease later ends, then the listing stays PAUSED.

**M02-F08 Server validation.** Coordinates within Egypt; media count; ownership; numeric ranges (price ≤ 10^12, area ≤ 10^6).
- AC1 [S] Given a request with unknown fields, then it is rejected (`400`) rather than ignored.

**M02-F09 Moderation queue.** `MODERATOR`, `SUPER_ADMIN`. Oldest first; shows the diff of material fields for re-reviews; approve, or reject with a reason from the catalogue plus free text.
- AC1 [E] Given a submitted listing, when a moderator approves it, then it becomes PUBLISHED, appears in search, and the advertiser is notified in-app and by email.
- AC2 [I] Given a rejection without a reason code, then it is refused.
- AC3 [I] Given every moderation action, then an audit event with moderator, listing, decision and reason exists.

**M02-F10 Report a listing.** (D02.l) Signed-in users; reason catalogue (wrong information, already rented/sold, fraud, offensive, duplicate, other + text); one open report per user per listing.
- AC1 [I] Given a report, then it appears in the admin reports queue linked to the listing; the listing stays visible.
- AC2 [I] Given a moderator takes the listing down, then the listing becomes REJECTED with the reason and the report is marked ACTIONED.

### M03 — Discovery

**M03-F01 List view.** Only PUBLISHED listings. Sort: newest (default), price ascending/descending, area (D02.f). 24 per page, page numbers in the URL.
- AC1 [I,S] Given listings in all states, then the public search returns only PUBLISHED ones.
- AC2 [E] Given page 3 of a search, when the URL is shared, then the same results page opens.

**M03-F02 Map view.** MapLibre GL with a vector tile provider (D02.g); markers clustered; search limited to the visible bounding box; max 500 markers per request (clusters beyond).
- AC1 [E] Given the map is moved, then the list and markers update to listings inside the new bounds that match current filters.

**M03-F03 Filters.** Text, category, operation, governorate/city/area, price range, area range, bedrooms, bathrooms, amenities (all-of). Arabic normalization (alef forms, hamza, taa marbuta/haa, yaa/alef maqsura, diacritics, tatweel) applied equally to query and content (G06).
- AC1 [I] Given filters A and B, then results satisfy both.
- AC2 [I] Given listings titled "شقة بالإسكندرية" and a query "اسكندريه", then the listing is found.
- AC3 [I] Given an English query "villa", then English listings and listings in the Villa category are found.

**M03-F04 Listing detail.** Server-rendered; gallery, attributes, map pin (approximate: rounded to ~100 m), share link, inquiry button, report button.
- AC1 [S] Given any listing, then the detail response includes no unit, tenant, lease or workspace member data.
- AC2 [I] Given a listing that is not PUBLISHED, then the public detail returns `404` (advertiser preview uses the workspace API).

**M03-F05 Favorites.** Signed-in users (D02.h).
- AC1 [I] Given a signed-in user, when they toggle a favorite twice, then the final state is not favorited and no duplicate rows exist.
- AC2 [I] Given a favorited listing that is later paused, then it shows in favorites as "no longer available" without details.

**M03-F06 Compare.** Up to 4 listings, kept in the browser, no account needed (D02.h). Same-unit display (m², EGP).
- AC1 [E] Given 4 listings in compare, when a 5th is added, then the user is asked to remove one.
- AC2 [U] Given listings with different rent periods, then rents are displayed with their period and not normalized silently.

**M03-F07 Inquiry.** Signed-in, verified users; fields per D02.k; consent checkbox required; max one inquiry per user per listing per 24 h.
- AC1 [I] Given a valid inquiry, then it is stored, the advertiser workspace is notified in-app and by email, and the sender sees a confirmation.
- AC2 [I] Given a second inquiry for the same listing within 24 h, then it is refused with `409 DUPLICATE_INQUIRY`.
- AC3 [I] Given consent is not ticked, then the inquiry is refused.
- AC4 [S] Given 20 inquiries per user per day (configurable), then further inquiries return `429`.

**M03-F08 Inquiry inbox.** `OWNER`, `ADMIN`, `MANAGER` see all; `AGENT` sees inquiries on own/assigned listings. Statuses per §5.6; private notes.
- AC1 [I,S] Given an `AGENT`, then inquiries for listings not theirs are not returned.
- AC2 [I] Given a status change, then it is recorded with actor and time.

**M03-F09 SEO.** Server-rendered public pages with title, description, canonical URL, Open Graph image, `hreflang` for ar/en, XML sitemap of PUBLISHED listings regenerated by a job, `robots.txt`.
- AC1 [E] Given a newly published listing, then it appears in the sitemap within the next generation cycle (≤ 1 h).
- AC2 [E] Given an archived listing URL, then it returns HTTP 410 with links to similar searches.

### M04 — Properties and units

**M04-F01 Properties.** Types BUILDING, COMPOUND, STANDALONE (D03.a). Fields: name, type, category, governorate/city/area, address, optional map pin, optional owner reference contact (name, phone; reference only, D03.e), notes. Archive instead of delete.
- AC1 [I] Given a STANDALONE property, when it is created, then exactly one unit is created with it and a second unit cannot be added.
- AC2 [I] Given a property with any unit that has an active lease, then archiving is refused with `409 HAS_ACTIVE_LEASES`.
- AC3 [I] Given a property without history, then it can be archived; hard delete is not offered.

**M04-F02 Units.** Code unique within its property (D03.b), floor, number, usage (residential/commercial), category, area, rooms, bathrooms, optional asking rent, amenities, availability AVAILABLE/UNAVAILABLE/ARCHIVED.
- AC1 [I] Given a duplicate code in the same property, then the API returns `409 DUPLICATE_CODE`; the same code in another property is allowed.
- AC2 [I] Given a unit covered by an ACTIVE lease, then setting it to UNAVAILABLE or ARCHIVED is refused (PRD-P25).
- AC3 [S] Given a property ID from another workspace in the create-unit request, then the API returns `404` and the DB composite foreign key also rejects it.

**M04-F03 Property summary.** Units with occupancy, active leases, upcoming expiries, open tickets; financial widgets (billed, collected, outstanding) only for roles with financial read permission (C13).
- AC1 [I,S] Given a `SUPERVISOR`, then the summary response contains no financial fields at all (not just hidden in UI).

**M04-F04 Occupancy.** Derived: a unit is OCCUPIED on date d if an ACTIVE lease (or an EXPIRED/TERMINATED lease whose effective range covers d, for historical dates) covers d; otherwise VACANT. Availability is stored separately (C06). Occupancy rate excludes UNAVAILABLE and ARCHIVED units (D03.f).
- AC1 [U] Given 10 units, 2 UNAVAILABLE, 6 with active leases today, then occupancy = 6/8 = 75 %.
- AC2 [U] Given 0 eligible units, then the UI shows "no eligible units" instead of a percentage.

**M04-F05 Listing from a vacant unit.** Prefills listing fields from the unit and links it (no copy of operational data).
- AC1 [I] Given a vacant unit, when "advertise" is used, then a DRAFT listing linked to the unit is created with category, area, rooms, bathrooms, location and asking rent copied as editable defaults.

**M04-F06 History retention.**
- AC1 [I] Given a tenant moves out and a new lease starts, then the unit's lease history shows both leases with their tenants.

**M04-F07 Property documents.** Private storage, versioned, PDF/JPEG/PNG up to 20 MB, malware-scanned before download; downloads via signed URLs valid 5 minutes.
- AC1 [I,S] Given a document still being scanned or flagged, then download is refused.
- AC2 [I] Given a new version is uploaded, then the old version stays listed and downloadable.
- AC3 [S] Given a signed URL older than 5 minutes, then storage refuses it.

**M04-F08 Staff assignment.** `OWNER`, `ADMIN`, `MANAGER` assign `SUPERVISOR` members to properties (D01.g).
- AC1 [I,S] Given a `SUPERVISOR` assigned to property P1 only, then listing properties, units, tickets or leases returns only P1's records, and direct requests for P2 records return `404`.

**M04-F09 (Part).** Standalone properties per M04-F01.AC1; owner reference contact per M04-F01. Others deferred.

### M06 — Tenants and tenant portal

**M06-F01 Tenant record.** Required: full name, phone. Optional: email, notes, ID document upload (private, restricted permission). No national ID number field (D10.c).
- AC1 [I] Given a tenant without phone, then creation fails.
- AC2 [I,S] Given an `ACCOUNTANT` or `SUPERVISOR`, then ID documents are neither listed nor downloadable.

**M06-F02 Search tenants.** By name (Arabic-normalized), phone, email; shows leases and balance (balance only with financial read).
- AC1 [I,S] Given two workspaces with a tenant of the same phone, then each workspace sees only its own record.

**M06-F03 Tenant across leases.**
- AC1 [I] Given a tenant on two leases over time, then both appear on the tenant page with status and dates.

**M06-F04 Portal invitation.** Requires the tenant record to have an email. Link valid 7 days. Accepting requires sign-in or sign-up with that exact email, verified (D10.b, C09).
- AC1 [I,S] Given an invitation to `a@x.com`, when a user signed in as `b@x.com` opens it, then acceptance is refused.
- AC2 [I] Given acceptance, then a `TenantAccess` ACTIVE link between the user and that tenant record is created; no workspace membership is created.
- AC3 [I] Given a tenant record already linked to an active user, then a new invitation is refused until access is revoked.

**M06-F05 Tenant balances in management UI.**
- AC1 [I] Given charges and allocations, then the tenant page shows due, paid and overdue totals that equal the sum of the listed charges.

**M06-F06 Portal: own data.** Lease summaries (all leases where the tenant is PRIMARY_TENANT or CO_TENANT), signed copies, charges with status, payments and receipts, history. Guarantors get no access (D04.j).
- AC1 [S] Given tenant T1, when they request a lease, charge, receipt or document ID of T2 (same or other workspace), then the API returns `404`.
- AC2 [S] Given portal responses, then they contain no owner personal data, no other tenant's data, and no internal notes.
- AC3 [E] Given a tenant with leases in two workspaces, then the portal lists both, each labeled with the workspace display name.

**M06-F07 Portal maintenance requests.** Only for units of the tenant's ACTIVE leases.
- AC1 [I,S] Given a unit ID not on an active lease of the tenant, then submission returns `404`.
- AC2 [E] Given a submitted ticket, then the tenant sees it with public status updates only.

**M06-F08 Reminders.** Per D10.a catalogue, to tenants with ACTIVE portal access (PRD-P05).
- AC1 [I] Given a charge due in 3 days, when the daily reminder job runs twice, then exactly one reminder exists for that charge and kind.

**M06-F10 Portal support/data request.** Simple form (category: account, data access, data correction, other) into the admin support queue (M19-F05).
- AC1 [I] Given a request, then it is stored with the user ID, not linked to the workspace's private data.

**M06-F11 Post-expiry access.** (D10.b) Read-only access to own past leases and receipts until the workspace revokes it.
- AC1 [I] Given an expired lease, then the tenant still sees it but cannot submit maintenance requests on its unit.
- AC2 [I] Given access revoked, then the portal shows no data from that workspace on the next request.

### M07 — Leases

**M07-F01 Create lease.** One unit (D04.j); parties: exactly one PRIMARY_TENANT, any CO_TENANTs, any GUARANTORs; start date, end date, rent amount per period, frequency (monthly, quarterly, semi-annual, annual, D04.c), billing start date (default start date, D04.g), optional annual escalation % (D04.h), optional deposit amount (D04.i), optional opening balance amount with description (D04.g), notes, free-text terms.
- AC1 [U] Given end date before start date, then validation fails.
- AC2 [I] Given a draft, then it can be saved with incomplete data; activation checks completeness (F04).

**M07-F02 Signed copy.** Private document, versioned, same rules as M04-F07.
- AC1 [I] Given an ACTIVE lease, when a new signed copy is uploaded, then previous versions remain.

**M07-F03 (Part) Printable lease summary.** HTML print view labeled "Lease summary — not a contract" in both languages (D04.a).
- AC1 [E] Given an active lease, then the print view shows parties, unit, dates, rent, schedule and the label.

**M07-F04 Activation validation.** Criteria (D04.b): unit AVAILABLE; no overlapping lease; exactly one primary tenant; start ≤ end; rent > 0; frequency and billing start date set; billing start within [start, end]. Missing signed copy shows a warning only.
- AC1 [I] Given any criterion fails, then activation returns `422` with a code per failed criterion and nothing changes.
- AC2 [I] Given all criteria pass, then in one transaction: status → ACTIVE, charges generated (F05), linked rent listings paused (M02-F06), audit event written. A failure in any step rolls back all of them.

**M07-F05 Charge schedule, exactly once.** Rules:
- Periods start at the lease start date and advance by the frequency; the period's day-of-month is anchored on the start day, clamped to the last day of shorter months (D04.c). Example: start 31 Jan monthly → 31 Jan, 28/29 Feb, 31 Mar, 30 Apr.
- Due date = period start (rent in advance, D04.c).
- Only periods starting on or after the billing start date are generated (D04.g).
- A final partial period is prorated by actual days (D04.d), formula PRD-P17.
- Escalation: rent for periods starting on or after each lease anniversary = previous year's rent × (1 + p/100), rounded half-up to 2 decimals (D04.h, compounding PRD-P16).
- Deposit: one `DEPOSIT` charge due on the start date (D04.i). Opening balance: one `OTHER` charge with source OPENING_BALANCE due on the billing start date (D04.g).
- AC1 [U] Table-driven tests: monthly/quarterly/semi-annual/annual × start on 1st, 15th, 28th–31st × leap and non-leap years × with/without final partial period × with/without escalation; expected dates and amounts listed in the test file.
- AC2 [I] Given two concurrent activation requests for the same lease, then exactly one succeeds, the other gets `409`, and exactly one schedule exists (unique key per lease, type, period start).
- AC3 [I] Given the same activation request is retried with the same `Idempotency-Key`, then the original response is returned and no charges are added.
- AC4 [U] Given lease 1 Jan 2027–31 Dec 2027, monthly, EGP 10,000, then 12 charges of 10,000.00 are produced with due dates on the 1st.

**M07-F06 No overlap.** Database exclusion constraint on the unit and the lease's effective date range for ACTIVE, EXPIRED and TERMINATED leases (C06, D03.c).
- AC1 [I] Given an active lease 2027-01-01..2027-12-31 on unit U, when a second lease on U for 2027-06-01..2028-05-31 is activated, then activation fails with `409 LEASE_OVERLAP` — even if the application check is bypassed (test inserts directly).
- AC2 [I] Given a lease terminated effective 2027-06-30, then a new lease starting 2027-07-01 can be activated.

**M07-F07 Renewal.** Creates a DRAFT successor starting the day after the predecessor's end, copying unit, parties and terms; rent editable. Activation rules apply. Predecessor stays ACTIVE until its end date, then EXPIRED (D04.e).
- AC1 [I] Given a lease that already has a successor, then a second renewal is refused.
- AC2 [I] Given a renewal, then the predecessor's charges are unchanged.

**M07-F08 Termination.** Effective date ≥ start date and ≤ end date; reason required. Charges with period start after the effective date that are not fully paid get CANCELLATION adjustments for their outstanding amount; paid ones stay and show as credit to refund or re-apply (D04.f). The period containing the effective date is not prorated automatically; staff may add a manual adjustment. Optional manual penalty charge.
- AC1 [I] Given termination effective 15 Mar on a monthly lease, then charges for April onwards are cancelled through adjustments, March is unchanged, and nothing is deleted.
- AC2 [I] Given termination, then the unit is VACANT from the day after the effective date.

**M07-F09 Expiry.** Daily job at 00:15 workspace time sets ACTIVE leases whose end date < business date to EXPIRED; idempotent. Views: expiring in 30/60/90 days, recently expired.
- AC1 [I] Given the job runs twice on the same day, then each lease changes status once and one audit event exists.

**M07-F10 List and filter leases.** By property, unit, tenant, status, start/end date range; lease page shows charges, payments and balance (financial roles).
- AC1 [I] Given a `SUPERVISOR`, then lease lists return parties, unit, dates and status without rent or balance fields (PRD-P07).

**M07-F12 No destructive changes.**
- AC1 [I] Given an ACTIVE, EXPIRED or TERMINATED lease, then delete and edits to dates, unit, rent or frequency are refused; notes and documents remain editable.
- AC2 [I] Given a DRAFT lease, then it can be deleted (PRD-P01).

### M08 — Collections

**M08-F01 Charges.** Generated at activation (M07-F05) or created manually (types `SERVICE_FEE`, `UTILITY`, `OTHER`, and penalties as `OTHER`, D05.k) on an ACTIVE lease by `OWNER`, `ADMIN`, `MANAGER`, `ACCOUNTANT` (PRD-P02).
- AC1 [U] Given any charge, then amount > 0 with exactly 2 decimals, currency = workspace currency.

**M08-F02 Record payment.** Fields: tenant, lease (optional when it applies across leases of the tenant in the workspace), received date (≤ business date), method (D05.a), reference (unique per workspace when given), amount > 0, notes. Requires `Idempotency-Key`. Roles: `OWNER`, `ADMIN`, `ACCOUNTANT` (D05.l).
- AC1 [I] Given the same request twice with one idempotency key, then one payment exists.
- AC2 [I] Given a reference already used in the workspace, then `409 DUPLICATE_REFERENCE`.
- AC3 [I,S] Given a `MANAGER`, then recording a payment returns `403`.

**M08-F03 Allocation.** Default proposal: oldest due date first across the tenant's outstanding charges, accountant may edit before saving (D05.c). Allocations never exceed a charge's outstanding or the payment's unallocated amount.
- AC1 [U] Given charges 10,000 (1 Jun) and 10,000 (1 Jul) and a payment of 15,000, then the proposal is 10,000 → June, 5,000 → July.
- AC2 [I] Given two concurrent payments allocating to the same charge with outstanding 4,000, each for 4,000, then exactly one succeeds and the other gets `409 OVER_ALLOCATION` (row locks).
- AC3 [I] Given the spec example (charge 10,000 due 1 Jun; allocate 6,000; then 4,000), then outstanding goes 10,000 → 4,000 → 0.

**M08-F04 Partial payments and outstanding.**
- AC1 [U] Given allocations and adjustments, then outstanding = amount − Σ active allocations − Σ adjustments, never negative.

**M08-F05 Overdue.** Overdue when business date > due date + grace days (D05.f).
- AC1 [U] Given due 1 Jun, grace 0, business date 1 Jun → DUE; 2 Jun → OVERDUE. Given grace 5 → OVERDUE from 7 Jun.
- AC2 [U] Given workspace time zone Africa/Cairo and UTC time 22:30 on 1 Jun (01:30 on 2 Jun in Cairo during DST), then the business date is 2 Jun.

**M08-F06 Corrections.** Payment reversal (reason, audited) reverses its allocations; charge adjustments `DISCOUNT`, `WAIVER`, `CORRECTION`, `CANCELLATION` (reason, `OWNER`/`ADMIN`/`ACCOUNTANT`, D05.d) only reduce outstanding (PRD-P03).
- AC1 [I] Given a reversed payment, then its allocations are marked reversed, charges' outstanding returns to the previous value, and the payment and allocations remain visible as reversed.
- AC2 [I] Given an adjustment larger than the outstanding amount, then it is refused.

**M08-F07 Receipts.** Every recorded payment gets a receipt number `RCP-{year}-{6 digits}`, gapless per workspace per year under a row lock (D05.m, PRD-P04). Printable receipt in the workspace language. A reversed payment's receipt stays with a VOID mark.
- AC1 [I] Given 50 concurrent payments in one workspace, then receipt numbers are 1..50 without gaps or duplicates.

**M08-F08 Payment history and lists.** Filters: property, unit, tenant, lease, method, date range, status. Outstanding and overdue lists by tenant and by property. CSV export (M10-F09).
- AC1 [E] Given filters, then totals shown equal the sum of the rows.

**M08-F10 Credits, refunds, deposits.** Unallocated payment amount = tenant credit, applied later by the accountant to new charges (D05.b, PRD-P14). Refunds recorded manually against a payment's credit or a deposit charge's paid amount (D05.e). Deposits are `DEPOSIT` charges excluded from rental income; at lease end the paid deposit is refunded fully/partly and/or retained (retained part reported as other income, D04.i).
- AC1 [I] Given a refund larger than the available credit or paid deposit, then it is refused.
- AC2 [U] Given a deposit charge paid, then collected-rent reports exclude it.

### M09 — Income and expenses

**M09-F01 Other income.** Manual non-rent charges per M08-F01 (D05.k).
- AC1 [I] Given a paid SERVICE_FEE charge, then it appears in cash flow inflows but not in "collected rent".

**M09-F02 Expenses.** Scope: workspace, property or unit; category (system defaults + workspace-defined, D05.n); date; amount; payee (text); notes; evidence file (private). Recorded = approved (D05.n). Roles: `OWNER`, `ADMIN`, `ACCOUNTANT`.
- AC1 [I] Given a unit-scoped expense, then the unit must belong to the chosen property and workspace.
- AC2 [I] Given a workspace-defined category with the same name as a system category, then creation is refused.

**M09-F03 Maintenance cost link.** An expense may reference a ticket only after a `MANAGER` (or `OWNER`/`ADMIN`) approved a cost on that ticket (D07.d).
- AC1 [I] Given a ticket without cost approval, then linking an expense to it is refused.

**M09-F04 (Part) Payee.** Payee text field; no approval workflow.

**M09-F05 Expense corrections.** Void with reason (audited) and record a new one; voided expenses stay visible and are excluded from totals (PRD-P20).
- AC1 [I] Given a voided expense, then reports exclude it and the audit log shows who voided it and why.

### M10 — Reports and dashboard

All reports: scope (workspace, property, unit), period (from–to, business dates), as-of date where relevant; computed by indexed aggregate queries; values reconcile with source rows (drill-down lists the rows behind each number).

**M10-F01 Statements (unit, property, tenant, lease).** Opening balance at period start + charges in period − allocations in period − adjustments in period = closing balance. Lines in date order with drill-down.
- AC1 [U,I] Given seeded data, then for every unit statement the formula holds to the cent and closing balance of period N = opening balance of period N+1.

**M10-F02 Collected rent.** Σ active allocations to `RENT` charges where payment received date is in the period.
- AC1 [U] Given a payment on 3 Jul allocated to the 1 Jun charge, then it counts in July's collected rent, and the June charge shows paid late.

**M10-F03 Outstanding rent.** Σ outstanding of `RENT` charges with due date ≤ cutoff.
**M10-F04 Overdue rent.** Outstanding rent where cutoff > due date + grace.
- AC1 [U] Outstanding and overdue computed at a past cutoff use allocations and adjustments created on or before that cutoff only.

**M10-F05 Cash flow.** Inflows: payments received in period (not reversed) − refunds paid in period; outflows: expenses dated in period (not voided). Cash basis (D05.i).
**M10-F06 Net operating result.** Cash basis: rent and other income collected (excluding deposits held; including retained deposits) − operating expenses, in period (D05.i). A "billed vs collected" view for rent.
- AC1 [U] Given fixture data, then cash flow and NOR match hand-computed values in the test.

**M10-F07 Occupancy report.** As M04-F04 at an as-of date, by property.

**M10-F08 Dashboard.** Total units, occupied/vacant, collected this month, overdue total, leases expiring in 60 days, open tickets by priority, overdue tickets, 12-month income vs expense trend. Widgets are permission-filtered: financial ones need financial read; `SUPERVISOR` sees operational widgets for assigned properties; `MAINTENANCE` sees assigned tickets only.
- AC1 [I] Given seeded data, then every dashboard number equals the corresponding report's number for the same scope and date.

**M10-F09 CSV export.** Lists and statements; UTF-8 with BOM so Excel shows Arabic; amounts with dot decimal; generated in the worker for > 5,000 rows and downloaded through a signed link.
- AC1 [I] Given an export, then row count and totals equal the on-screen report.
- AC2 [S] Given a cell starting with `=`, `+`, `-` or `@`, then it is escaped (CSV injection).

### M11 — Maintenance

**M11-F01 Submit ticket.** By tenant (portal, active lease unit) or staff (`OWNER`, `ADMIN`, `MANAGER`, `SUPERVISOR` on visible units). Category (D07.a list), priority (staff sets; tenant suggests), title, description, up to 5 photos.
- AC1 [I] Given a new ticket, then its "due by" = created time + SLA hours of its priority from workspace settings.

**M11-F02 Workflow.** §5.5.
- AC1 [U] Given each state, then invalid transitions return `409 INVALID_TRANSITION`.
- AC2 [I] Given each transition, then an event row stores actor, from, to, reason and time.

**M11-F03 Triage and assignment.** Assignee is a `MAINTENANCE`, `SUPERVISOR` or `MANAGER` member, or an external vendor recorded as name + phone text (D07.c). Reassignments kept in history.
- AC1 [I] Given reassignment, then the previous assignee loses access to the ticket (if `MAINTENANCE`) and history shows both.

**M11-F04 Assignee updates.** `MAINTENANCE` sees and updates only tickets assigned to them; they see unit address and the requester's first name and phone only for contact, no lease or financial data.
- AC1 [S] Given a `MAINTENANCE` member, when they request a ticket not assigned to them, then `404`.

**M11-F05 Requester visibility.** Events are PUBLIC or INTERNAL; tenants see PUBLIC events and status only.
- AC1 [S] Given an INTERNAL comment, then the portal API never returns it.

**M11-F06 Close and cost.** `MANAGER`/`SUPERVISOR` close (D07.b); cost approval by `MANAGER` (D07.d); no automatic charge to the tenant.
- AC1 [I] Given a closed ticket with an approved cost, then no charge is created.

**M11-F07 Views.** Filters: property, unit, status, priority, assignee, date; "open" and "overdue" (now > due by and not RESOLVED/CLOSED/REJECTED/CANCELLED).

**M11-F08 Notifications.** Requester on status changes; assignee on assignment; managers on new tickets and overdue.

### M16 — Notifications

**M16-F01 Notification center.** Bell with unread count; list with category, reference link, read state, time; mark one/all read.
- AC1 [I] Given a notification for user U, then no other user can read or mark it.

**M16-F02 Catalogue (D10.a, PRD-P05).**
| Event | Recipients | Channels | Timing |
|---|---|---|---|
| Rent due | Tenant with portal access | in-app, email | 3 days before, on due date |
| Overdue | Tenant with portal access; daily digest to OWNER/ADMIN/ACCOUNTANT | in-app, email | 1 day after grace, then weekly while overdue |
| Lease expiry | OWNER/ADMIN/MANAGER; tenant with access | in-app, email | 60 and 30 days before end |
| Maintenance status change | Requester; assignee; managers | in-app, email (requester) | on change |
| Inquiry received | Listing creator/assignee + OWNER/ADMIN/MANAGER | in-app, email | on create |
| Listing approved / rejected / taken down | Listing creator + OWNER/ADMIN | in-app, email | on change |
| Membership/portal invitation | Invitee | email | on create |
| Security (password changed, email change) | User | email | on change |
Jobs run at 08:00 workspace time, are idempotent (one notification per event, recipient, kind and period) and respect preferences. Templates in Arabic and English, user language.
- AC1 [I] Given the reminder job runs twice, then no duplicate notification or email.
- AC2 [I] Given an email provider failure, then the delivery is retried with backoff and failures are visible in the admin queue view.

**M16-F03 Preferences.** Per category: in-app always on; email on/off. Security emails cannot be turned off.

### M18 — Contact

**M18-F02 Contact/support form.** Public (with rate limit and a honeypot field) and signed-in; goes to the admin support queue.
- AC1 [S] Given 5 submissions per IP per hour (configurable), then further ones return `429`.

### M19 — Platform administration

**M19-F01 Dashboard (basic).** Counts: users, workspaces, published listings, pending moderation, open reports, open support requests, failed jobs.
**M19-F02 Moderation and suspension.** Listing approve/reject/take down (M02-F09/F10); suspend/reactivate user (revokes sessions) or workspace (its listings disappear from public; members can still sign in and see a suspension notice), reason required (PRD-P13).
- AC1 [I] Given a suspended workspace, then its listings are not returned by public search and its members get read-only access with a notice.
- AC2 [I] Given every admin action, then an audit event exists.

**M19-F03 Catalogue.** Property categories, amenities, geography (governorate/city/area, bilingual, D16.b), rejection reasons, report reasons. Deactivate instead of delete when referenced.
- AC1 [I] Given a category used by listings, then delete is refused and deactivate hides it from new listings only.

**M19-F05 (Part) Support requests and templates.** Support queue (NEW/IN_PROGRESS/CLOSED, internal notes, reply by email); notification templates editable per locale with a preview and version history.
**M19-F06 Audit log.** Search by actor, workspace, action, entity, date; CSV export by `SUPER_ADMIN` only (itself audited).
**M19-F07 No access to private records.** Admin APIs return workspace metadata only (name, kind, member count, listing count, status, created date) (D10.d).
- AC1 [S] Given a `SUPER_ADMIN`, then no admin endpoint returns leases, tenants, charges, payments, expenses, tickets or documents of a workspace.

Platform roles require TOTP 2FA on every sign-in (D19.a).
- AC2 [S] Given a platform user without 2FA set up, then admin endpoints return `403 MFA_REQUIRED` until enrolled.

---

## 7. Non-functional requirements (R1 targets)

| ID | Target | Verified by |
|---|---|---|
| NFR-01 | Workspace isolation: API scoping on every scoped query, composite foreign keys, PostgreSQL RLS as a second layer | Isolation suite (every scoped endpoint × foreign workspace) in CI |
| NFR-02 | HTTPS only, HSTS; httpOnly Secure SameSite=Lax session cookie; CSRF token on state changes; secrets from environment, never in the repo; rate limits on auth, inquiry, contact reveal, contact form, uploads; audit trail | Security tests, header checks |
| NFR-03 | Private files via signed URLs (5 min); content sniffing; malware scan; no SVG; output encoding and Markdown-free text fields; parameterized queries only | Security tests |
| NFR-04 | Logs redact passwords, tokens, cookies, phone, email (hashed where needed); audit kept 1 year; backups kept 30 days (D10.e) | Log redaction test |
| NFR-05 | Dependency audit and secret scan in CI; high/critical findings block release | CI |
| NFR-06 | Lists paginated (max 100 per page); no unbounded queries; heavy exports in the worker; public listing pages cached with invalidation on change | Query review, load test |
| NFR-07 | Jobs durable with retries, deduplication keys and a failed-jobs view | Integration tests |
| NFR-08 | Daily backups, monthly restore test, health checks, structured logs, error tracking, alerting on failed jobs and 5xx rate | Restore drill at release gate |
| NFR-09 | Demo targets (D12.d): 200 workspaces, 20k units, 50k listings, 500k charges; public search p95 < 500 ms at 20 req/s; management API p95 < 300 ms; RPO 24 h; RTO 4 h; uptime best effort | Load test on demo-size data |
| NFR-10 | Arabic RTL/English LTR, WCAG 2.2 AA core flows, 360 px | Playwright + axe |
| NFR-11 | `/api/v1`, OpenAPI generated from code, DTO validation rejecting unknown fields, one error envelope, stable pagination, separate public/portal/workspace/admin API groups | Contract tests |
| NFR-12 | UTC timestamps, date-only business dates, explicit currency, explicit statuses | Unit tests |
| NFR-13 | Definition of done (spec §20) applies to every slice | Release checklist |

---

## 8. Content, legal and identity

- Privacy policy and terms pages in Arabic and English, written for a demo product, stating that data is synthetic and the product is not a legal or financial service (K09, G15).
- Every page of the public demo shows a small "demo" banner.
- Original brand, copy, illustrations and layouts; no reference-product assets (spec §1).

---

## 9. New proposals introduced by this PRD (approve with the PRD)

These fill gaps the register does not cover. Each has a default; reply with overrides by ID.

| ID | Proposal | Why |
|---|---|---|
| PRD-P01 | A DRAFT lease (never activated, no charges) can be deleted; every other lease is kept forever. | Drafts made by mistake add noise; no history is lost. |
| PRD-P02 | Manual one-off charges (service fee, utility, other, penalty) can be created by `OWNER`, `ADMIN`, `MANAGER`, `ACCOUNTANT`. | D04.f lets managers add penalties at termination. |
| PRD-P03 | Adjustments only reduce a charge. An increase is a new manual charge. | Keeps "outstanding never exceeds amount" simple and auditable. |
| PRD-P04 | Every recorded payment gets a receipt number automatically; a reversed payment keeps its number with a VOID mark. | Gapless numbering (D05.m) needs every number used once. |
| PRD-P05 | Tenant reminders go only to tenants with active portal access (verified email). Contact-only tenants are not emailed in R1. | No consent or verified address for contact-only tenants. |
| PRD-P07 | `SUPERVISOR` sees lease parties, dates and status for assigned properties, never rent or balances; sees tenant name and phone only. | C13; supervisors coordinate access to units. |
| PRD-P08 | Personal workspace is created on demand, at most one per user, and cannot invite members; teams use an organization workspace. | Keeps personal workspaces simple; D01.a. |
| PRD-P09 | Account intent at sign-up only tailors onboarding; it grants no permissions. | Spec "account type" without a permission meaning. |
| PRD-P11 | Description counts as a material field for re-moderation (in addition to D02.d's list). | Descriptions can carry spam or contact details. |
| PRD-P12 | A moderator takedown moves a published listing to REJECTED with a reason (no new state). | Reuses the existing fix-and-resubmit path. |
| PRD-P13 | Suspending a workspace hides its listings and makes it read-only for members; suspending a user revokes sessions and blocks sign-in. | M19-F02 "suspend content/account". |
| PRD-P14 | Tenant credit is applied to new charges by an accountant action (with an oldest-first suggestion), not automatically. | Avoids silent allocation decisions. |
| PRD-P16 | Rent escalation compounds yearly on the previous year's rent; each period amount rounded half-up to 2 decimals. | D04.h states a fixed annual % but not compounding. |
| PRD-P17 | Final partial period amount = periodic rent × (days in partial period ÷ days in the full period that would start on the same date), rounded half-up. | D04.d says "by actual days" without the denominator. |
| PRD-P20 | Expense correction = void with reason + new expense. | M09-F05; no destructive edit. |
| PRD-P21 | A manager reopens a RESOLVED or CLOSED ticket to ASSIGNED (if it still has an assignee) or TRIAGED. | D07.b allows reopening but sets no target state. |
| PRD-P25 | A unit covered by an ACTIVE lease cannot be set to UNAVAILABLE or ARCHIVED. | Keeps occupancy and availability consistent (C06). |
| PRD-P26 | Sign-up returns the same "check your email" response for new and existing emails and creates no session; the user then signs in (restricted until verified). Decided by the owner 2026-12-22. | Resolves the conflict between M01-F01 AC1 (sign in at sign-up) and AC2 (no enumeration). |

(IDs P06, P10, P15, P18, P19, P22–P24 were absorbed into accepted decisions while drafting and are intentionally unused.)

---

## 10. Release 1 acceptance (exit criteria)

1. All acceptance scenarios in §6 automated and passing in CI.
2. Phase gates passed: isolation (Phase 1), publish/search E2E (Phase 2), transactional activation (Phase 3), financial reconciliation (Phase 4).
3. NFR targets in §7 measured on demo-size data; results recorded, not assumed.
4. Threat review done; no open critical or high security or financial defects.
5. Backup restore drill completed within RTO.
6. Demo data seeded; one demo account per role; nightly reset working.
7. Screenshots of original UI in Arabic and English, release notes, known limitations.

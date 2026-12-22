# Slice F4 — Identity

**Date:** 2026-12-22 · **Branch:** `feat/f4-identity` · **Plan ref:** implementation plan §2 (F4); PRD M01-F01–F05, F07; ADR-0005 and ADR-0007 addenda

## Scope delivered
| Area | What | Where |
|---|---|---|
| Data | `users` (citext email, argon2id hash, locale, intent, status, terms and marketing consent times), `email_verification_tokens` (also used for email change), `password_reset_tokens`, `audit_events` (append-only for `app_user`); UUIDv7 keys from PostgreSQL 18 `uuidv7()` | `prisma/schema.prisma`, `prisma/migrations/*_identity` |
| Sign up (F01) | Validated body (unknown fields rejected); password policy (10–128 chars, 9,185 common passwords, no name/email parts); same `202` for new and existing emails, "someone tried to register" email to the owner; no session at sign-up (PRD-P26); 10/h per IP | `src/modules/identity/` |
| Verify email (F02) | 256-bit single-use tokens, SHA-256 at rest, 24 h; resend with identical answer, 3/h per email; `@VerifiedEmail()` → `403 EMAIL_NOT_VERIFIED` for restricted operations | same |
| Sign in/out (F03) | Opaque Redis sessions, `httpOnly; SameSite=Lax; Path=/` cookie (`__Host-sid` when Secure); one argon2 on both paths (same error, similar time); lockout after 5 failures per email+IP in 15 min, audited; logout, logout-all; new session ID on every sign-in | `session.store.ts`, `auth.guard.ts` |
| Reset (F04) | Identical answer for any email, 3/h per email; 30 min single-use token; reset revokes every session and notifies; tokens only in URL fragments, never in logs or audit rows | `identity.service.ts` |
| Sessions (F05) | Idle 7 d / absolute 30 d from env; user re-read on every request, so suspension acts at the next request | `auth.guard.ts` |
| Profile (F07) | `GET/PATCH /me`, password change (current password; other devices signed out), email change (current password; old address active until the new one is verified, old address notified); all audited without secret values | `me.controller.ts` |
| CSRF | Global guard: foreign `Origin` refused (also login CSRF); sessions need `X-CSRF-Token` | `auth.guard.ts` |
| Email | BullMQ `email` queue → worker → Nodemailer SMTP; Arabic and English templates (original wording) | `src/platform/mail/` |
| Audit | `AuditService` with HMAC-hashed IP and user agent; events `auth.*`, `user.profile_updated`, `user.email_change_requested` | `src/platform/audit/` |
| Web | App shell (brand, language switch that keeps the page, user menu), original design tokens (logical CSS only), screens: register, sign in, verify email (with resend), forgot and reset password, account (profile, email, password, sign out everywhere); Arabic and English catalogs; `/api/v1` proxied to the API in development | `apps/web/src/` |
| E2E | Playwright + axe: Arabic sign-up → email → verify → sign in → edit profile → sign out; English wrong password → reset (common password refused) → sign in; language switch. Desktop and 360 px. New CI job runs it against compose services | `apps/web/e2e/`, `.github/workflows/ci.yml` |

## Decisions in this slice
- **PRD-P26 (owner, 2026-12-22):** sign-up creates no session, so new and existing emails get an identical response; the user signs in afterwards. PRD M01-F01 AC1 is annotated; register row added.
- UUIDv7 primary keys via PostgreSQL 18 `uuidv7()` (ADR-0003 addendum).
- argon2id via Node's built-in `crypto.argon2` instead of a native package (ADR-0005 addendum).

## Deviations from the architecture (recorded, to close later)
1. `audit_events` is a plain table for now, not monthly range partitions (architecture §6.2). Prisma Migrate does not model partitions; partitioning plus the 1-year retention job come together with the jobs work. The volume in the demo is small.
2. Email templates are code-defined; the admin-editable `notification_templates` and `notification_deliveries` rows come with the notifications slice.
3. Avatar upload (M01-F07) needs media (F7). The notification-preferences link comes with notifications.
4. Web messages are typed TypeScript catalogs (`ar.ts` / `en.ts`, key parity tested) instead of JSON with ICU plurals. Plurals are added when the first plural string appears.

## Commands run and results
| Command | Result |
|---|---|
| `pnpm verify --force` | 12/12 tasks successful |
| `pnpm format:check` | clean |
| API tests | 165 passed. New: identity e2e (39), covering every acceptance criterion above plus CSRF, unknown fields, hash format, token hashing, append-only audit; email queue through BullMQ → worker → Mailpit (Testcontainers); password hasher and policy, templates, cookie unit tests |
| Web unit tests | 21 passed (catalog parity, field-error mapping, token parsing, safe redirect) |
| `pnpm e2e` (Playwright, local stack) | 6 passed (3 journeys × desktop and 360 px); axe: no serious or critical violations |
| `prisma migrate dev` | identity migration applied with shadow database |

## Known issues and follow-ups
1. The rate-limit IP behind the development `/api` rewrite is the Next.js server's. In deployment the reverse proxy sends `/api` straight to the API (F8, `TRUST_PROXY_HOPS=1`).
2. argon2 cost is the OWASP minimum until it is measured on the VPS (F8): target 100–250 ms per hash.
3. If queueing an email fails (Redis down), the account change stands and the error is logged; the user can ask again (resend, forgot password). An outbox comes with the notifications slice if needed.
4. Platform 2FA (`/auth/mfa/*`) is in F6 with the platform roles.
5. A security-event email for the sign-in lockout is not sent; the lock is audited (AC3 requires audit only).

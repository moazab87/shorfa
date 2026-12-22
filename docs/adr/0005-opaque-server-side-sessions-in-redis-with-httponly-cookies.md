# ADR-0005: Opaque server-side sessions in Redis with httpOnly cookies

- **Status:** Accepted 2026-12-21 (basis: D01.c, D01.e).
- **Date:** 2026-12-21

## Context
Deactivation must block active sessions immediately; web and future mobile clients need auth.

## Decision
Email + password (argon2id) with email verification. Random 256-bit session IDs; only their hash stored in Redis with user ID and metadata; cookie `httpOnly; Secure; SameSite=Lax; Path=/`. Idle 7 days, absolute 30 days (configurable). Revocation deletes the session(s). CSRF: synchronizer token header + Origin check on unsafe methods. Same token usable as a bearer token by a future mobile client. Web and API share one origin through the reverse proxy.

## Consequences
- **Positive:** Immediate revocation; no token deny-lists; simple mental model.
- **Negative / follow-up:** Redis becomes required for auth; it is run with persistence and monitored.

## Addendum — implementation in slice F4 (2026-12-22)
- **Passwords:** argon2id through Node's built-in `crypto.argon2` (Node ≥ 24.7; no native add-on). Stored in PHC format (`$argon2id$v=19$m=…,t=…,p=…$salt$hash`). Cost from `ARGON2_MEMORY_KIB` / `ARGON2_PASSES`, defaulting to the OWASP minimum (19 MiB, 2 passes); it is tuned on the server in F8, and older hashes are re-hashed on the next successful sign-in. Policy (PRD M01-F01): 10–128 characters, not in a list of 9,185 common passwords (SecLists, MIT), and not containing a 4+ character part of the user's name or email.
- **Sessions:** Redis hash `sess:{sha256(sid)}` (user ID, CSRF token, created and last-seen times) and set `user_sess:{userId}` for revoke-all. The idle timer is refreshed at most once a minute; the Redis TTL is `min(idle, remaining absolute)`. Cookie `__Host-sid` when Secure (default in production), `sid` on plain-HTTP development. A new session ID on every sign-in. The user row is re-read on every request, so suspension takes effect at the next request.
- **CSRF:** one global guard. A state-changing request with a foreign `Origin` is refused even without a session (login CSRF); with a session it also needs `X-CSRF-Token` equal to the session's token (`GET /auth/csrf`, also returned at sign-in). Allowed origins: `WEB_BASE_URL` plus `CSRF_EXTRA_ORIGINS`.
- **Enumeration:** sign-up, forgot-password and resend-verification answer the same for unknown and known addresses; sign-up creates no session (PRD-P26); sign-in runs one argon2 verification on both paths. Per-email limits are keyed by the address whether or not it exists.
- **Links:** verification and reset tokens travel in the URL fragment (`/{locale}/verify-email#token=…`), which browsers never send to servers, so no access log can hold them; the page removes the fragment from the address bar.
- **Bearer tokens** for a mobile client are not implemented in R1.

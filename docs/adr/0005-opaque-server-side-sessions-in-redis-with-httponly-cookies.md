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

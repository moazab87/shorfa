# ADR-0012: One Next.js app with route groups, Arabic RTL default

- **Status:** Accepted 2026-12-21 (basis: D12.e, D16.a, D16.c, spec §15).
- **Date:** 2026-12-21

## Context
Four surfaces (public, workspace, portal, admin) share auth, design system and client; the public part needs SEO.

## Decision
One Next.js App Router app: `[locale]/(public)` server-rendered with ISR and tag revalidation for SEO; `app/`, `portal/`, `admin/` rendered dynamically behind sign-in. Server components call the API with the forwarded cookie through the generated client; no database access from Next.js. i18n catalogs for ar/en, `dir` on `<html>`, CSS logical properties, Western digits in both languages. Original design tokens and accessible components; WCAG 2.2 AA on core flows. UI guards are convenience only; the API enforces everything.

## Consequences
- **Positive:** One build, one design system, shared auth handling.
- **Negative / follow-up:** Admin code ships in the same app; it is protected by the API and route-level code splitting, not by obscurity.

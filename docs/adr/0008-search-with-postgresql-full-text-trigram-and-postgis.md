# ADR-0008: Search with PostgreSQL full-text, trigram and PostGIS

- **Status:** Accepted 2026-12-21 (basis: D02.j, G06, K11).
- **Date:** 2026-12-21

## Context
Search must handle Arabic spelling variants and map queries at demo scale without extra infrastructure.

## Decision
A shared Arabic/English normalization (SQL function + identical TypeScript, tested for equality). `simple` text search configuration over normalized text (no Arabic stemmer in PostgreSQL) plus pg_trgm similarity for near matches; PostGIS geography points with a partial GiST index on published listings for bounding-box map search and grid clustering. A dedicated search engine is added only if measurements against NFR-09 require it.

## Consequences
- **Positive:** No additional service to run; transactional consistency between listings and search.
- **Negative / follow-up:** Relevance tuning is manual; an Arabic query corpus guards quality.

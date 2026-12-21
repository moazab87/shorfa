# ADR-0011: Deployment on one VPS with Docker Compose

- **Status:** Accepted 2026-12-21 (basis: D12.b, D12.d).
- **Date:** 2026-12-21

## Context
Portfolio demo with predictable cost; containerized delivery required by the spec.

## Decision
Compose stack: Caddy (automatic TLS), web, api, worker, PostgreSQL+PostGIS, Redis (AOF), ClamAV; external object storage. GitHub Actions builds images, runs the full test pipeline, pushes to a registry and deploys over SSH; migrations run as a one-off container before the new API starts. Nightly encrypted pg_dump to object storage, 30-day retention, monthly automated restore test. Environments: local, CI, demo.

## Consequences
- **Positive:** Low, fixed cost; whole system reproducible locally.
- **Negative / follow-up:** Server patching, backups and monitoring are our responsibility; no staging environment in R1 (CI full-stack E2E is the gate).

# ADR-0002: Modular monolith with HTTP and worker entrypoints

- **Status:** Accepted 2026-12-21 (basis: Spec §16, D12.e).
- **Date:** 2026-12-21

## Context
The spec asks for one deployable backend and no microservices without a measured need. Reminders, media processing and exports must run outside the request path.

## Decision
One NestJS codebase organized into modules with explicit exported services (architecture §3). Two entrypoints, `main.http.ts` and `main.worker.ts`, built into one Docker image and run as two containers. Modules never read each other's tables. Cross-module atomic work uses a shared transaction passed down (unit of work); after-commit work uses in-process domain events that enqueue jobs.

## Consequences
- **Positive:** Simple deployment and debugging; module boundaries keep later extraction possible.
- **Negative / follow-up:** Discipline on module boundaries is enforced by lint rules (import restrictions) and review, not by the network.

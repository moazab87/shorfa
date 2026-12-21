# ADR-0004: Workspace isolation: API scoping, composite foreign keys and PostgreSQL RLS

- **Status:** Accepted 2026-12-21 (basis: D01.a, D12.a, NFR-01, K01, K12).
- **Date:** 2026-12-21

## Context
Cross-workspace data leakage is the highest product risk. The spec forbids trusting client-supplied workspace IDs.

## Decision
Layer 1: workspace resolved from an active membership on every request; repositories require a scoped context. Layer 2: `workspace_id` on every workspace table and composite foreign keys `(workspace_id, parent_id)`. Layer 3: RLS policies, enabled and forced, keyed on the transaction-local setting `app.workspace_id` (set with `set_config(..., true)`), fail-closed when unset; app role without BYPASSRLS; a separate system role for the worker's cross-workspace jobs. An isolation test suite generated from OpenAPI runs on every build.

## Consequences
- **Positive:** Defense in depth: a bug in one layer does not leak data.
- **Negative / follow-up:** Per-request transactions add overhead. **Open until the F3 spike**: measured overhead and pooling behavior will be recorded here. If RLS cannot meet NFR-09 targets, the fallback (RLS kept on finance and tenant tables at minimum) comes back to the owner for a decision.

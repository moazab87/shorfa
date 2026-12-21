# ADR-0009: S3-compatible object storage with a quarantine pipeline

- **Status:** Accepted 2026-12-21 (basis: D02.e, D12.c, K06).
- **Date:** 2026-12-21

## Context
Listings need public images; leases, tenants and tickets need private files; uploads can be malicious.

## Decision
S3 API everywhere (S3-compatible container locally; R2 or S3 for the demo). Buckets: quarantine, public-media, private-docs, exports, backups. Presigned direct uploads to quarantine; a worker sniffs content, re-encodes images to WebP variants with metadata stripped, scans documents with ClamAV, then moves clean files. Private downloads via 5-minute presigned URLs after a permission check. No SVG.

## Consequences
- **Positive:** API servers never stream large files; nothing unscanned is ever served.
- **Negative / follow-up:** ClamAV needs memory on the VPS; scanning adds seconds before a document is available.

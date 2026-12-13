# ADR 0002 — Local-first, no backend in MVP

- **Status:** Accepted
- **Date:** 2026-12-13

## Context
Trading data is sensitive. A backend means hosting, auth, security, privacy policy, and cost. For a single-user MVP with a habit-forming use case, network dependency is a liability.

## Decision
Store all data in the browser via **IndexedDB (Dexie)**. No accounts, no sync, no telemetry, no external requests in MVP. Benchmark values are entered manually. Backup via versioned **JSON export/import**, with a periodic export reminder.

## Consequences
- Zero hosting cost, zero auth surface, maximal privacy.
- Works fully offline.
- Data can be lost if the user clears site data → mitigated by export reminder and easy export/import.
- No cross-device sync (accepted for MVP).
- Benchmark data is manual (accepted friction; auto-fetch is a later opt-in behind a `BenchmarkProvider` interface, possibly a Cloudflare Worker proxy).

## Alternatives rejected
- **Firebase/Supabase:** auth + sync + cost + privacy overhead for one user.
- **Local + thin proxy for quotes now:** breaks "no backend" early; deferred behind an interface.

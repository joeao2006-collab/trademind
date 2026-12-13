# Architecture — TradeMind

- **Status:** Draft v0.2 — per-market model (decided, implementation pending)
- **Last updated:** 2026-12-13
- **Implementation status:** M1 (core + persistence) and M2 (single-market ritual) built. The per-market model in this document is **not yet implemented**; it supersedes the single-day model.

## 1. Shape

Single codebase, two deliverables:

```
            ┌─────────────────────────────┐
            │        React + TS (SPA)     │
            │   Vite · Tailwind · Recharts│
            └──────────────┬──────────────┘
                           │
                 ┌─────────▼─────────┐
                 │   IndexedDB (Dexie)│
                 └─────────┬─────────┘
                           │
        ┌──────────────────┴──────────────────┐
        │                                     │
   ┌────▼─────┐                        ┌──────▼──────┐
   │  PWA     │                        │ Capacitor   │
   │ (Pages)  │                        │ (Android)   │
   └──────────┘                        └─────────────┘
```

No backend. No accounts. No network calls in MVP except static asset loading.

## 2. Stack

| Concern | Choice | Why |
| --- | --- | --- |
| Language | TypeScript (strict) | Type safety across a growing feature set |
| UI | React 18 | Ecosystem, hiring/contributor familiarity |
| Build | Vite | Fast, PWA plugin, simple Pages deploy |
| Styling | Tailwind CSS | Fast iteration, consistent tokens |
| Charts | Recharts (curves) + custom SVG (heatmap) | Heatmap is bespoke; curves are standard |
| Persistence | Dexie (IndexedDB) | Offline, structured queries, migrations |
| i18n | i18next + react-i18next | Key-based strings from day one |
| Dates | date-fns | Tree-shakeable, explicit |
| Tests | Vitest + Testing Library | Unit + component |
| E2E | Playwright (post-MVP) | Deferred |
| Mobile shell | Capacitor (post-MVP packaging) | Reuse the same web build |
| CI/CD | GitHub Actions | Lint, typecheck, test, deploy Pages |
| Lint/format | ESLint + Prettier | Consistent contributions |

## 3. Module boundaries

Feature modules live under `src/features/<name>/` with `components/`, `hooks/`, `logic/`, `types.ts`, `index.ts`. Cross-module imports go through `index.ts` only.

```
src/
  app/            # bootstrap, routing, providers, layout shell
  features/
    calendar/     # per-market heatmap, overview, day cell, market switcher
    questionnaire/# ordered flow (per market), color derivation
    rules/        # user rule CRUD, templates, state scoping
    events/       # event entries, user tags, reason codes, severity
    ledger/       # net worth (per account), cash flows, holdings, TWR
    benchmarks/   # benchmark selection + manual values
    analytics/    # curves, per-market attribution, cohorts, sample guards
    review/       # weekly review page
    settings/     # accounts/FX, language, export/import, friction stats
  core/
    db/           # Dexie schema, migrations, repositories
    domain/       # pure types + pure functions (color, TWR, attribution, streaks)
    i18n/         # locale resources, config
    calendar/     # market registry, session/close times, trading-day helpers
    utils/        # dates, numbers, ids
  components/     # shared dumb UI (Button, Card, Sheet, ...)
  styles/
```

**Dependency rule:** `features/* → core/* → (nothing)`. Features may not import each other directly; shared logic goes to `core/domain`.

## 4. Core domain logic (pure, testable)

All business rules live in `core/domain` as pure functions with no React/Dexie imports. `now` is **always injected**, never read from the global clock.

- `resolveTargetSession(market, now) -> TradingDate` — the most recently closed session, using the market's fixed zone. Replaces any day-boundary logic.
- `isBackfilled(recordedAt, sessionClose, graceHours) -> boolean`
- `deriveMarketDayColor(outcomes, isTradingDay, answered, directColor) -> DayState`
- `applyOverride(autoColor, finalColor, reason) -> { ok, overridden, error }`
- `isUnexplained(color, eventCount) -> boolean`
- `computeTWR(points, flows) -> number` (per account, single currency)
- `computeForwardExcess(account, benchmark, index, horizon) -> number | null` (per market)
- `aggregateAttribution(input) -> { buckets, skipped }` with **min-n suppression**
- `mergeAccounts(cnSeries, usSeries, fxSeries) -> MergedSeries` (display only)
- `evaluateGate(check, value) -> boolean`
- `rulesForState(rules, market, state) -> { gates, constraints }` — filters continuous rules by `when`
- `deriveStreaks(marketDays) -> { recorded: number; allGreen: number }`

These are the unit-test targets. Time-dependent functions take `now: Date` and a market zone, and are tested across DST transitions, leap years, and year boundaries.

## 5. Persistence

Dexie schema with explicit versioned migrations (`core/db/migrations.ts`). Repositories wrap tables so features never touch Dexie directly. See `DATA_MODEL.md`.

Export = a single versioned JSON document. Derived data is excluded. Import snapshots the current DB first, validates the version (refuses downgrade), and replaces atomically.

`navigator.storage.persist()` is requested at startup; an export reminder with a last-exported timestamp is shown when stale.

## 6. PWA & offline

- `vite-plugin-pwa`, service worker precaches the app shell.
- All data local; app fully functional offline.
- Install prompt on supported browsers.
- Android packaging via Capacitor in a later milestone (same `dist/`).

## 7. Deployment

- GitHub Pages via Actions on `main`.
- `base` path configured for project pages.
- No secrets, no server.

## 8. Security & privacy

- No telemetry, no analytics, no external requests in MVP.
- Data never leaves the device unless the user exports it.
- Export reminder to mitigate IndexedDB loss (clearing site data wipes it).

## 9. Accessibility & UX baseline

- Keyboard navigable heatmap and dialogs.
- Color is never the only signal: each state also has an icon/label (color-blind safe).
- Respect `prefers-reduced-motion`.
- Mobile-first layouts; touch targets ≥ 44px.

## 10. Testing strategy

- Unit: all `core/domain` functions (color, TWR, FX merge, attribution, gates, streaks, calendar).
- Component: questionnaire flow, override reason enforcement, heatmap rendering.
- Integration: Dexie repositories with fake-indexeddb; export/import round-trip.
- Manual: offline, install, mobile viewport.

## 11. Future extension points (designed for, not built)

- Broker CSV adapters behind `core/domain/importers/` interface.
- Cloud sync behind a repository interface (swap Dexie for a sync layer).
- Benchmark auto-fetch behind a `BenchmarkProvider` interface (proxy later).
- Visual questionnaire editor serializing to the same rule schema.

## 12. Risks

| Risk | Mitigation |
| --- | --- |
| Entry friction kills the habit | Daily required = color + one line; everything else weekly/optional |
| IndexedDB data loss | Export reminder + easy JSON export/import |
| Hindsight contaminates color | P&L hidden during questionnaire; color lock at day boundary |
| Scope creep in a solo project | Strict MVP cut; features behind modules; roadmap gates |
| Manual benchmark entry is tedious | Weekly batch entry UI; auto-fetch is a later opt-in |

# Roadmap — TradeMind

- **Status:** Draft v0.2 — per-market model
- **Last updated:** 2026-12-13

Milestones are gates, not dates. Each milestone ends with a usable artifact and a DEVLOG entry.

## M0 — Design — ✅ done 2026-12-13
- [x] Requirements interview
- [x] PRD, Architecture, Data Model, Questionnaire specs
- [x] Roadmap, DEVLOG, ADRs
- [x] Workflow / contribution docs
- [x] Founder sign-off to start coding

**Exit met:** founder said "開始".

## M1 — Skeleton & persistence — ✅ done 2026-12-13
- [x] Vite + React + TS + Tailwind + Dexie project scaffold
- [x] `core/domain` pure functions (color, gates, TWR, FX merge, attribution, streaks, calendar) **with unit tests**
- [x] Dexie schema v1 + seeding + versioned JSON export/import
- [x] i18n setup (zh-Hant default, en) with key-parity test
- [x] Minimal app shell + placeholder heatmap
- [x] CI: lint + typecheck + test + build on PR

**Exit met:** 107 tests green, schema round-trips in tests, build + PWA succeed.

## M2 — Single-market daily ritual — ✅ done 2026-12-13 (superseded by M2.5)
- [x] Heatmap with CN+US calendar + bundled holidays
- [x] Ordered questionnaire flow → auto color; gate checkboxes; continuous constraints
- [x] Direct red/yellow escape hatch (`unexplained`)
- [x] Override with mandatory reason
- [x] Events (severity + optional description), daily note field
- [x] Color lock + grace window (`backfilled`)
- [x] Accounts (CN/CNY, US/USD), per-account net worth entry
- [x] Two streak counters
- [x] Three rule templates (`momentum`, `value-hold`, `index-etf`)
- [x] PWA installable + offline

**Exit met:** persistence round-trips, 147 tests green. **Design revised after review** — see M2.5.

## M2.5 — Per-market redesign + honesty fixes — ✅ done 2026-12-13
- [x] Schema v2: `marketDays` `[market+date]`, `revisions`, `events.reasonCode`, dropped `marketCalendar`/`days.status`, dropped merged-total net worth
- [x] `resolveTargetSession(market, now)` (most recently closed session; no boundary hour)
- [x] `backfilled` measured from market close (24h), not from a day boundary
- [x] Per-market heatmaps + `[A 股] [美股] [總覽]` switcher (overview display-only)
- [x] Questionnaire asks **flat/holding** every day; continuous constraints filtered by `when`
- [x] **Passive violations → red** (holding + violation with zero trades)
- [x] Append-only revisions; first submission is the analysis record
- [x] Streaks: primary = consecutive recorded (red does not break); secondary = all-green; coverage ratio
- [x] `navigator.storage.persist()` at startup
- [x] Migrate v1 → v2 data (ambiguous rows flagged, excluded from attribution)
- [x] Export reminder UI + import pre-snapshot (`BackupPanel`, `persistence.ts`)
- [ ] Pause (travel/illness) UI

**Exit met:** 178 tests green; revisions and passive violations covered; v1→v2 migration tested.
**Pending:** the 7-day real-use trial.

## M2.75 — Trial gate (2–4 weeks of real use)
Not code — a checkpoint. Collect: recording completion rate per market, median submit duration, and the share of `unexplained` / `backfilled` / `missing`. These numbers decide whether M3 starts with analytics or with friction work.

- [x] `submitDurationMs` written on first submission (never overwritten by an edit)
- [x] Trial metrics panel on the analytics page (`computeTrialMetrics`)

## M3a — Data input completeness — ✅ done 2026-12-13
- [x] Weekly review page (backfill net worth, benchmark, holdings)
- [x] Benchmark entry via CSV paste (near-daily, required for h=1)
- [x] Holdings weekly snapshot per account
- [ ] Weekly FX rate entry (merged curve only; not yet needed)
- [ ] Holdings pie chart

**Exit met:** h=1 forward returns are computable when the benchmark has rows.

## M3b — Curves & returns — ✅ done 2026-12-13
- [x] Per-account cumulative curves, week/month/year period returns
- [x] Benchmark overlay (aligned, rebased)
- [x] Coverage indicator
- [ ] Golden-dataset reconciliation against a spreadsheet

## M3c — Attribution — ✅ done 2026-12-13
- [x] Per-market yellow/red vs forward 1/5/20-day excess return
- [x] n per bucket, n-effective, mean suppressed when n < 30
- [x] Association-only language, skipped-day count
- [x] Override / unexplained / revised cohorts as separate rows
- [x] Trial metrics panel (completion, median submit time, backfilled/unexplained/missing share)
- [ ] Pooled-across-markets headline + per-market drill-down
- [ ] Event-level outcomes as the primary signal

## M4 — Polish & open-source launch
- Bilingual README, screenshots, demo data
- Accessibility pass, mobile pass
- Playwright E2E (core flows)
- GitHub Pages deploy on `main`
- MIT LICENSE, CONTRIBUTING, issue templates

**Exit:** public repo, installable PWA, docs complete.

## Backlog — principal vs. gains split (founder, 2026-12-14)

Today a deposit increases net worth, which the curve shows as growth. That is
wrong: a deposit is **new principal**, not a gain. TWR already neutralizes the
*return* distortion via cash flows, but the app never shows the split, so the
founder cannot see "how much of my balance is money I put in vs. money I made".

Plan (after M3):
- Track `initialCapital` per account (already in the schema) plus all cash flows.
- Derive, per account: **principal = initial + cumulative deposits − withdrawals**;
  **gains = current net worth − principal**.
- Show the split on the analytics page (a stacked bar or two lines) and in the
  net-worth log.
- Requires reliable cash-flow entry; currently `cashFlows` exists but has no UI.
- Inter-account transfers must be recorded as a linked pair (`transferGroupId`,
  already in the schema) so moving money is not counted as a deposit + withdrawal.

## M5+ — Extensions (not committed)
- Capacitor Android build / Play Store
- Broker CSV importers
- Benchmark auto-fetch via optional proxy or scheduled CI build
- Visual questionnaire editor (JSON tree)
- Numeric gate auto-judgment (app computes pass/fail from entered values)
- Flat-state constraint editor (`when: 'flat' | 'always'`)
- Event-level outcomes entered at weekly review (preferred attribution signal)
- Pre-trade plan cards
- Consistency cross-checks (holdings changed but "no trade" reported)
- Export encryption (optional passphrase)
- CSV export for spreadsheet analysis
- Cloud sync (opt-in)
- Daily FX / multi-currency
- Multi-portfolio
- Custom domain / isolated GitHub org for origin isolation

## Sequencing rule
Do not start an M(n+1) feature until M(n) exit criteria are met. New ideas go to the backlog section of DEVLOG, not into the current milestone.

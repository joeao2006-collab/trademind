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

## M2.5 — Per-market redesign + honesty fixes (next)
The per-market model in PRD v0.2 / DATA_MODEL v0.2. This is a **rework**, not an additive feature.

- [ ] Schema v2: `marketDays` `[market+date]`, `revisions`, `events.reasonCode`, drop `marketCalendar`/`days.status`, drop merged-total net worth
- [ ] `resolveTargetSession(market, now)` (most recently closed session; no boundary hour)
- [ ] `isBackfilled` measured from market close (24h), not from a day boundary
- [ ] Per-market heatmaps + `[A 股] [美股] [總覽]` switcher (overview display-only)
- [ ] Questionnaire asks **flat/holding** every day; continuous constraints filtered by `when`
- [ ] **Passive violations → red** (holding + violation with zero trades)
- [ ] Append-only revisions; first submission is the analysis record
- [ ] Streaks: primary = consecutive recorded (red does not break); secondary = all-green; pause
- [ ] `navigator.storage.persist()` + export reminder + last-exported timestamp
- [ ] Import: snapshot current DB, summary, refuse downgrade
- [ ] Migrate v1 → v2 data

**Exit:** 7 consecutive recorded market-days in both markets; revisions and passive violations covered by tests; v1 data migrates cleanly.

## M2.75 — Trial gate (2–4 weeks of real use)
Not code — a checkpoint. Collect: recording completion rate per market, median submit duration, and the share of `unexplained` / `backfilled` / `missing`. These numbers decide whether M3 starts with analytics or with friction work.

## M3a — Data input completeness
- Weekly review page (gaps per market)
- Benchmark entry: **near-daily** series (CSV paste import) — required for h=1
- Weekly FX rate entry
- Holdings weekly snapshot per account + pie chart

**Exit:** h=1 forward returns computable for both markets on real data.

## M3b — Curves & returns
- Per-account TWR curves (weekly / monthly / yearly) vs primary benchmark
- Optional merged curve (display only, weekly granularity)

**Exit:** curves reconcile with an independent spreadsheet calculation (golden dataset).

## M3c — Attribution
- Per-market yellow/red vs forward 1/5/20-day excess return
- **n per bucket; mean suppressed when n < 30**
- Override / unexplained / revised cohorts
- Association-only language

**Exit:** attribution report readable, sample-guarded, and matches the golden dataset.

## M4 — Polish & open-source launch
- Bilingual README, screenshots, demo data
- Accessibility pass, mobile pass
- Playwright E2E (core flows)
- GitHub Pages deploy on `main`
- MIT LICENSE, CONTRIBUTING, issue templates

**Exit:** public repo, installable PWA, docs complete.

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

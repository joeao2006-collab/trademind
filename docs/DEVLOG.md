# Development Log — TradeMind

Newest entries on top. One entry per working session or decision. Keep it factual: what changed, what was decided, what broke, what's next.

Template:

```
## YYYY-MM-DD — <short title>
**Done:** ...
**Decided:** ...
**Issues:** ...
**Next:** ...
```

---

## 2026-12-15 — Live end-to-end test of the deployed PWA

**Method:** headless Chrome with a throwaway profile, driven over CDP. Recorded
a CN day, entered net worth with real input events, visited every tab, reloaded,
and read the React props feeding the chart. No console errors at any step.

**Verified working:** questionnaire → save; per-market counts; 365-cell heatmap
with the recorded cell colored; analytics curve/attribution/trial panel;
weekly review; export; record survives reload; empty-store banner clears.

**Bugs found and fixed:**
- **Principal split lied.** With no `initialCapital` (seed default 0), the first
  net-worth entry was reported as *entirely profit* (本金 0 / 收益 +100,000).
  `splitPrincipalAndGains` now treats the first observation as the baseline
  principal unless an explicit initial capital or a prior flow exists.
- **Curve axis fabricated 400%.** When every TWR value was 0 (a single
  net-worth point), Recharts auto-scaled to 0–400%. The Y domain is now padded
  from the real range with a small minimum span.
- **Currency shown twice**: account labels rendered "A 股帳戶（CNY） (CNY)".

**Added:** a Starting capital panel in Settings, so the split is exact from day
one instead of relying on the fallback.

**Tests:** 431.

## 2026-12-15 — "my records disappeared": root cause and guards

**Report:** the founder said previously entered records were gone.

**Investigation (verified against the browser profile on disk):**
- The records were **not deleted**. They live in the IndexedDB of the **VS Code
  built-in browser** at `http://localhost:5173`
  (`%APPDATA%\Code\Partitions\vscode-browser\IndexedDB\`), which holds v2 rows
  (`firstSubmittedAt`, `answered`, `revisionCount`, CN/US 2026-12-11 days,
  revisions, events). Chrome and the published site's store were empty.
- Cause: **IndexedDB is isolated per browser and per origin**. Switching browser
  or URL shows a blank journal; nothing was lost.

**A real bug found while investigating:** `migrateV1toV2` did
`if (targets.length === 0) continue` — a v1 day with no `marketsOpen` and no
event market was **silently dropped** on upgrade. Fixed: such rows now fall back
to US and are flagged `migrated-ambiguous` (still excluded from per-market
attribution). Regression test added.

**Guards added so this cannot be silent again:**
- `getDatabaseStatus()` + `StoreStatus` in the header: shows the origin and
  record counts; an empty store explains per-origin isolation instead of
  looking like data loss.
- Export reminder now also appears on the Today card when records exist but the
  store has never been exported.
- README (both languages) documents per-origin isolation and that export is the
  only way to move data between stores.

**Tests:** 426 (was 421).

## 2026-12-15 — P1: trial instrumentation, trial panel, attribution cohorts

**Done:**
- **`submitDurationMs`** is now written on the first submission, measured from
  the questionnaire mounting to Save. A later edit never overwrites it (the
  first submission is the ritual's real cost). `persistAnswers` passes it
  through; `saveMarketDay` prefers the existing value.
- **Trial metrics panel** (`core/domain/trialMetrics.ts`, `computeTrialMetrics`)
  on the analytics page: recording completion, median submit time, and the
  backfilled / unexplained / missing share for the selected market and range.
  Pure and derived; nothing stored.
- **Attribution cohorts** (`Cohort = 'overridden' | 'unexplained' | 'revised'`):
  `aggregateAttribution` now buckets cross-color cohorts with the same
  `MIN_SAMPLE_N` guard, and `buildMarketAnalytics` projects them onto the
  calendar. The analytics page renders them as a separate table.
- Fixed a doc inconsistency: net worth backfill is 365 days, not 7.

**Tests:** 421 (was 406). Verified under the host zone (UTC+8) and `TZ=UTC`.

**Next:** real-use trial (M2.75); then decide between friction work and the
pooled-across-markets headline.

## 2026-12-13 (i) — M3 implemented: curves, attribution, weekly review

**Done (M3a/b/c in one pass):**
- **Weekly review page**: backfill net worth (last 7 days), choose the primary
  benchmark per market, paste benchmark CSV (`date,close[,changePct]`), record
  weekly holdings (`name, weight%`; the remainder is cash).
- **Series layer** (`core/domain/series.ts`): ISO week / month / year keys,
  period returns, cumulative series, benchmark-aligned cumulative series,
  coverage ratio. Nulls are preserved, never interpolated.
- **Analytics page**: per-market account curve, optional benchmark overlay,
  period table, coverage %, and an attribution table (n, n-effective, median)
  with means suppressed below the minimum sample size and an explicit
  "association, not causation" note.
- **buildMarketAnalytics**: projects account, benchmark and day colors onto the
  market's own trading calendar with `denseSeries`.

**Bugs found and fixed during the build:**
- `buildMarketAnalytics` did not filter `marketDays` by market, so a US record
  could color the CN attribution series. Caught by a test; now filtered
  defensively.
- jsdom has no `ResizeObserver`, which Recharts needs; added `src/test-setup.ts`.

**Design notes:**
- Attribution still reports per market only; the pooled-across-markets headline
  and event-level outcomes remain deferred (see (h)).
- Benchmark data is pasted, not fetched; h=1 needs near-daily rows, and the UI
  states that a missing benchmark disables attribution rather than faking it.

**Tests:** 235 passing.

**Next:** founder's one-shot bug review after using M3.

## 2026-12-13 (h) — M2.5 implemented: per-market model

**Done:**
- Git initialized; baseline tag `v0.2.0-baseline` + `docs/VERSIONING.md`.
- `core/calendar/markets.ts`: market registry, `resolveTargetSession`, `computePromptness`. The cell is the market's most recently closed session (no boundary hour, DST-safe).
- Schema v2: `marketDays [market+date]`, `revisions`, `events.reasonCode`; dropped `marketCalendar`/`days.status`; v1→v2 migration flags ambiguous rows instead of duplicating them (STAT-7).
- `saveMarketDay` appends revisions and preserves the first submission; `overrideColor` keeps events (fixes destructive override).
- Questionnaire asks state (flat/holding) every day; continuous constraints run on no-trade days too → passive violations are red (D2).
- Attribution measures h on the trading-day calendar with `denseSeries` (null on gaps), so a weekly benchmark cannot pose as h=1 (STAT-1); effective sample size + min-n suppression (STAT-2).
- Streaks: primary = consecutive recorded (red does not break), secondary = all-green, plus a coverage ratio.
- UI: single Today card, read-only per-market heatmap with `[A 股] [美股] [總覽]`, override-as-revision.
- `navigator.storage.persist()` at startup.
- 178 tests, typecheck, lint, build all green.

**Applied from the review:** UX-1 (single entry surface), UX-2 (one-tap constraints), UX-3 (constraints phrased as facts), UX-6/UX-7 (revision, no destructive override), UX-9/STAT-3 (honest small-sample handling), STAT-1/2/5/7.

**Deliberately deferred (recorded, not forgotten):**
- Event-level outcomes as the primary attribution signal (STAT-3) — M3.
- Pooled-across-markets headline with per-market drill-down (UX-9) — M3.
- `missing`-day cohort + coverage header in attribution (STAT-5) — M3.
- Pre-registered primary comparison (STAT-8) — M3.
- The "next time, what will you do?" field on red days (UX-10) — next small addition.
- Near-daily benchmark import (C1/STAT-9) — M3a.

**Next:** trial the single card for a few days; then decide whether the red-day "next time" field or benchmark import comes first.

## 2026-12-13 (g) — Review response: docs realigned to the per-market model

**Done:**
- Read the external review (now archived at `docs/reviews/2026-12-13-external-review.md`) and **verified every claim against the code** — the review only saw docs.
- Rewrote `PRD.md`, `QUESTIONNAIRE.md`, `DATA_MODEL.md`, `ARCHITECTURE.md`, `ROADMAP.md` to the per-market model; added ADR 0005; amended ADR 0004 with small-sample honesty.
- Computed (not guessed) that a 21:00 boundary mis-assigns the A-share session, and that 05:00/08:00/09:00 are correct for both — which drove the decision below.

**Verified as real bugs (confirmed in code):** D2 (no-trade days never ask continuous constraints — the worst one), D1 (re-answering overwrites, no revision history), D3 (red breaks streak), A1 (next-morning US record marked backfilled), B1 (merged-total entry has no storage), B6 (`reasonCode` stored in `tags`), E1 (no `storage.persist()`, no export reminder), C1 (weekly benchmark cannot support h=1), C2 (cross-market color contamination).

**Verified as review false-positives:** B2 (`marketCalendar` PK is already `[date+market]` in code — the doc was stale), 365 hard-coding (dates are generated, leap-safe), F8 (direct color does not require an override reason; `autoColor` null short-circuits).

**Decided (founder):**
- Per-market tracking primary, switcher `[A 股] [美股] [總覽]`.
- Cell = most recently closed session; fixed market zones; backfilled = 24h after close.
- Daily questionnaire always asks flat/holding; continuous constraints filtered by `when`.
- **Holding a rule-violating position without acting = red** (passive violations count).
- Streaks: primary = consecutive recorded (red does not break); secondary = all-green; pause allowed.
- MVP ships only `holding` constraints; `flat`/`always` reserved in schema.
- Drop merged-total net worth entry.
- Their worst trade was regretted **after** ordering → pre-trade plan cards deprioritized.

**Not yet done:** all code changes (M2.5). Docs are ahead of the code.

**Next:** await go-ahead to implement M2.5 (schema v2 + per-market UI + honesty fixes).

## 2026-12-13 (f) — M2: daily ritual wired to persistence

**Done:**
- Bundled CN/US holiday tables (2025–2027) and a `buildDayCell` composer that
  merges calendar + record + events + lock state into one heatmap cell.
- Pure `deriveQuestionnaireOutcome` implementing the ordered tree from
  `QUESTIONNAIRE.md`, with per-market gate scoping.
- Repository layer (`saveDay`, `saveNetWorth`, `setReflection`) in one transaction;
  `unexplained` is computed, never passed in.
- `useCalendar` / `useDayCell` live queries over Dexie.
- Real `Heatmap` (year grid + month calendar, click-to-open, streak bar,
  backfilled ring), `DaySheet` (questionnaire, direct red/yellow with optional
  note, override with mandatory reason, per-account net worth), `QuestionnaireFlow`
  (step-by-step, P&L hidden, gate checkboxes).
- 147 tests pass; typecheck, lint, build all green.

**Decided:**
- An **unchecked gate counts as failed**, not as "unanswered". Otherwise skipping
  the gate step would yield a green day — a self-deception hole. Found by a test.
- Overriding to the same color is not an override; a real change requires a reason.
- `isToday` decides `backfilled` for net worth at entry time.

**Issues / open:**
- `unexplained` days are stored but not yet surfaced in analytics (M3).
- Event tags currently store reason slugs (`gate-failed`, …) rather than user tags;
  tag picking UI is deferred.
- No editing of a saved day yet beyond override/net worth (re-answering overwrites).

**Next:**
- M3: curves (TWR, merged + per-account), manual benchmark entry, weekly FX,
  attribution per market, weekly review page, holdings snapshots.

## 2026-12-13 (e) — M1: scaffold, core domain, persistence

**Done:**
- Scaffolded Vite + React 18 + TypeScript (strict) + Tailwind + Dexie + i18next + Vitest.
- Implemented `src/core/domain` as pure, framework-free functions:
  `deriveDayState`, `applyOverride`, `isUnexplained`, `computeDailyReturns`,
  `computeTWR`, `computeTWRSeries`, `evaluateGate(s)`, `forwardReturn`,
  `forwardExcess`, `aggregateAttribution`, `alignSeries`, `deriveStreaks`,
  `resolveTradingDate`, `lockStatus`, `marketsOpenOn`, `mergeAccounts`.
- Dexie schema v1 (14 tables incl. composite keys `[accountId+date]`), idempotent
  `seedDefaults` with three rule templates, versioned JSON export/import.
- i18n (zh-Hant default + en) with a parity test that fails on key drift.
- Minimal app shell + `HeatmapPreview` (full-year cells, calendar-driven states).
- 107 tests pass; typecheck, eslint, `vite build`, and PWA generation all green.
- Dev server verified responding (HTTP 200) and stopped.

**Decided:**
- Vitest `globals: true` so Testing Library auto-cleans between component tests.
- Streak counters are "current streak counted backward from the latest trading
  day"; a backfilled green ends the strict all-green streak by default.

**Issues / open:**
- `HeatmapPreview` is a placeholder: it does not yet read `days`/`events` from
  the DB (that is M2 work).
- Market holiday tables are still empty; real CN/US holiday data lands in M2.

**Next:**
- M2: wire the questionnaire flow to persistence, real heatmap from DB,
  day-boundary locking, net-worth entry, streaks in the UI.

## 2026-12-13 (d) — Escape hatch, checkbox gates, three templates

**Done:**
- Added **direct red/yellow selection** (`§3.4`): asks "what did you do?" but allows an empty answer; flagged `unexplained` and surfaced as a diagnostic metric. Green still requires answering Q1/Q2.
- Entry gates render as **one checkbox per gate** in MVP; numeric auto-judgment moved to v0.2 (schema unchanged).
- Default daily money entry is a **single merged total**; per-account entry is opt-in and enables per-market attribution; merged-only days flagged `totalOnly`. *(Superseded in (g): merged-total entry dropped; per-account only.)*
- MVP ships **three** rule templates: `momentum`, `value-hold`, `index-etf`; all thresholds editable.
- No historical backfill before inception (avoids hindsight); pre-inception shows `preTracking`.

**Decided:**
- Friction beats honesty-at-entry: an unrecorded day teaches nothing, so forcing an explanation is worse than accepting an empty one.
- The `unexplained` rate is a feature, not a failure.

**Next:**
- Final consistency pass across docs; await sign-off to start M1.

## 2026-12-13 (c) — Dual-account model, per-market attribution, streaks

**Done:**
- Restructured money data into **two accounts** (`cn`/CNY, `us`/USD): `accounts`, per-account `netWorthEntries`, `cashFlows`, `holdingsSnapshots`; new `fxRates` table (weekly USD/CNY).
- Merged total = `cn + us × fx`, display-only; per-account series and per-market attribution never use FX.
- Attribution is now **per market** (each account vs its market's primary benchmark); `benchmarks.primaryFor` added.
- Added `totalOnly` fallback: merged-only entries are excluded from per-market attribution, still count on the merged curve. *(Superseded in (g).)*
- Day boundary default changed to **05:00** local (US-close aligned; fine for CN which closes same afternoon). *(Superseded in (g): no boundary hour; cell = most recently closed session.)*
- Two streak counters: consecutive non-red, consecutive all-green. *(Superseded in (g): primary = consecutive recorded; secondary = all-green.)*
- Onboarding: minimal 3-step (template/skip → initial capital → start); advanced config in settings.

**Decided:**
- (b) merged single-currency + (a) per-market attribution together require **per-account bookkeeping** — accepted.
- FX is weekly and manual; it must never contaminate per-market attribution.
- Wide streak = non-red (yellow/backfilled continue); strict streak = all-green. Both displayed.

**Issues / open:**
- Onboarding minimalism vs "serve different traders" — resolved by pushing config into settings, templates carry the defaults.
- Dual-market calendar still needs static holiday tables (no network).

**Next:**
- Write remaining specs if needed; await sign-off to start M1.

## 2026-12-13 (b) — Interview round 3: gates, dual market, honesty concessions

**Done:**
- Split rules into **entry gates** (app-evaluated from entered values) and **continuous constraints** (daily self-report). Updated `QUESTIONNAIRE.md`, `DATA_MODEL.md`, `PRD.md`.
- Added dual-market model (CN + US): `days.marketsOpen`, `events.market`, `rules.market`, `benchmarks.market`.
- Added `preTracking` status for dates before inception (neutral, excluded).
- Added 48-hour color grace window with `backfilled` flag; `lateEntry` beyond that. *(Superseded in (g): backfilled = 24h after market close; revisions replace late-entry.)*
- Primary benchmark drives attribution; extra benchmarks display-only.
- Added visible streak counter to MVP as the retention hook (no push notifications).

**Decided:**
- Founder trades both CN and US; gates are market-scoped because VIX / 量比 are not cross-market.
- Founder is **not certain** they will fill daily → grace window is a deliberate, flagged concession.
- Founder wants the product to eventually serve **different traders**, reinforcing rules-as-data over hard-coded logic.
- Founder accepts app-judged gates (enters 5 values on trade days) over self-assessed compliance.

**Issues / open:**
- Dual-market calendars increase complexity; needs a static holiday table per market (no network).
- Attribution across two markets needs a decision on which benchmark prices a given day's excess return.

**Next:**
- Confirm dual-market attribution semantics and net-worth currency (see DEVLOG backlog).
- Await sign-off to start M1.

## 2026-12-13 — Design phase: requirements interview & specs

**Done:**
- Ran a structured requirements interview (7 → 17 → 31 questions) covering data entry, platform, data sources, questionnaire design, calendar semantics, metrics, MVP scope, stack, i18n, and licensing.
- Wrote `PRD.md`, `ARCHITECTURE.md`, `DATA_MODEL.md`, `QUESTIONNAIRE.md`, `ROADMAP.md`.
- Added ADRs 0001–0004, `WORKFLOW.md`, `LICENSE` (MIT), README (bilingual).

**Decided:**
- Product is a **behavior journal first**; money data exists to price behavior.
- Platform: single codebase, **PWA first, Capacitor later** (rejected native-Android + web split).
- **No backend in MVP**; local-only IndexedDB; manual benchmark entry.
- Questionnaire is a **guided ordered self-report**, not a finite state machine; layers = core behavior + entry gates + continuous constraints + templates.
- **Color before P&L** in the UI; **color locks at day boundary**, net worth backfillable 7 days.
- Five-state color model: green / yellow / red / light-gray (non-trading) / dark-gray (missing).
- Worst-wins color derivation; per-event severity 1–5 + customizable tags; override requires a reason.
- Day boundary local 00:00, configurable.
- ~~Single currency (CNY), no FX in MVP.~~ Superseded in (c): two accounts (CNY/USD) + weekly manual FX for the merged display only.
- Attribution upgraded from "same-day P&L vs color" to **forward 1/5/20-day excess return vs benchmark**, plus an override cohort.
- Stack: React + TS + Vite + Tailwind + Recharts + Dexie + i18next + Vitest; zh-Hant UI + en, bilingual docs.
- License MIT.

**Issues / open:**
- Founder's rules are strategy-level, not fully quantified → rule layer is asked as yes/no self-report; visual editor deferred to v0.2.
- Manual benchmark entry is a known friction; auto-fetch (optional proxy) deferred.

**Next:**
- Await founder sign-off to start M1 (scaffold + core domain + Dexie).

## Backlog (not scheduled)
- Broker CSV import adapters.
- Optional Cloudflare Worker proxy for benchmark auto-fetch.
- Visual questionnaire editor (JSON tree).
- Cloud sync.
- FX / multi-currency.
- Multi-portfolio.

### Follow-up: a real race caught by CI

The docs-only commit `4b60d73` failed CI on `InitialCapitalPanel` — the saved
capital was 0. It was not flaky: the panel re-seeded its inputs from the
accounts live query on every update, so a value typed before the query resolved
was overwritten. On a slower CI runner this fired every time. Fixed with a
one-shot seed guard and covered by a regression test. 432 tests.

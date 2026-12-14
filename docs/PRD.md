# PRD — TradeMind

- **Status:** v0.1.0 released — per-market model implemented
- **Owner:** project founder
- **Last updated:** 2026-12-14

## 1. Problem

The founder, a retail investor, moved from overconfidence to despair. The diagnosis is not a lack of knowledge — it is a lack of **execution discipline** and the absence of feedback that connects *behavior* to *outcome*. Existing tools track money, not conduct. They show what you earned; they do not show whether you earned it by following your own rules.

## 2. Vision

A short daily ritual that colors each **market-day** by conduct, and an analysis layer that answers one question with evidence:

> **Do my yellow and red days cost me money?**

TradeMind is a **behavior journal first**, a performance tracker second. Money data exists only to price behavior.

## 3. Target user

- **Primary (v1):** the founder. Single user, two markets (A-shares and US), local-only.
- **Secondary (open source):** retail traders who already have (or are forming) a personal trading system and want to audit their own discipline.
- Not for: people looking for a portfolio tracker, trade journal with P&L charts as the hero, or signal/tip service.

**Differentiation:** (1) the color × future-excess-return attribution, (2) the deliberate, ordered, low-friction daily ritual, (3) a psychology-first framing rather than a returns-first framing.

## 4. Core concepts

### 4.0 Per-market tracking (primary model)

The founder trades **two markets with different sessions and different currencies**. A single combined day color cannot be attributed to either market, so tracking is **per market**:

- Each market has its own heatmap, its own trading calendar, its own day color, and its own streaks.
- A **combined overview** (worst-wins across markets) is available but is **display-only** and excluded from analysis.
- The UI is one switcher: `[A 股] [美股] [總覽]`.

This structurally removes the "a red US action contaminates the CN attribution" problem — attribution never crosses markets.

### 4.1 The color of a market-day

| Color | Key | Meaning |
| --- | --- | --- |
| Green | `green` | Recorded; followed own system (including a flat day with no violation) |
| Yellow | `yellow` | Hesitated, or had an out-of-system idea (no execution) |
| Red | `red` | Executed a violation, **or** a passive violation (held a position that broke a rule and did nothing) |
| Light gray | `nonTrading` | That market closed (neutral, excluded from stats) |
| Dark gray | `missing` | That market open, no record (a real miss) |
| Pale (pre-tracking) | `preTracking` | Before `inceptionDate`; neutral, excluded from stats |

Rules:
- A market-day with **any** red outcome is red (worst-wins **within** the market).
- A market-day with no red but any yellow outcome is yellow.
- **Passive violations count.** Holding a position that breached a continuous constraint (e.g. stop-loss) without acting is red, even with no trade.
- `nonTrading` and `preTracking` are computed, never entered.

### 4.2 The ordered questionnaire

Color is produced by a **guided self-report**, not a rigid state machine. The value is in the **order**: it forces honesty before results are visible. See `QUESTIONNAIRE.md`.

Hard constraint: **color is answered before P&L is shown.** While answering, the UI hides the day's return and the equity curve.

Every market-day asks three things (see §6.1):
1. Did you trade today?
2. Are you flat or holding?
3. Did you violate any continuous constraint applicable to your state today?

### 4.3 Rules (per-user system)

- **Entry gates** — one checkbox per gate on trade days (e.g. "VIX ≤ 25", "volumeRatio ≥ 1.2", "均線多頭排列"). MVP is a guided self-check; v0.2 adds numeric entry so the app computes pass/fail. Each gate declares a market scope (`CN`/`US`/`any`).
- **Continuous constraints** — asked every day, not only on trade days. Each constraint declares when it applies: `holding`, `flat`, or `always`. Example: "single position ≤ 20%" applies when holding; "enter when your setup confirms" applies when flat.
  - **MVP ships only `holding` constraints**; the `flat`/`always` values are reserved in the schema (no editor UI yet).

This lets different traders with different systems use the same app without code changes.

### 4.4 The attribution analysis

Per market, for each colored market-day, compute forward excess return vs that market's primary benchmark over 1, 5, 20 trading days, and compare the distribution of yellow/red days against green days. Report **associations with sample sizes**, never causal claims. Also analyze **overrides** and **unexplained** days as separate cohorts.

Because a single trader's sample is small, the MVP must **display sample counts and refuse to show a mean when n is below a threshold** (see §10).

## 5. Scope — MVP (v0.1)

**In:**
1. **Per-market heatmaps** (year + month views) with a `[A 股] [美股] [總覽]` switcher; each market uses its own trading calendar (bundled CN/US holidays).
2. Daily questionnaire **per market**: traded? → flat/holding → continuous-constraint violations (filtered by state). Entry gates as checkboxes on trade days.
3. Manual override with a **mandatory reason**; store both auto and final color. Direct red/yellow escape hatch that asks "what did you do?" but allows an empty answer (flagged `unexplained`).
4. **Append-only revisions:** the first submission is the record of truth for analysis; later edits are stored as revisions with timestamps. No silent overwrite.
5. Multiple events per market-day (severity 1–5, user tags, **system reason code stored separately**, optional description).
6. **Two accounts** (CN/CNY, US/USD). Net worth is entered **per account**; there is no merged-total entry. A merged curve may be derived for display only, using a weekly manual USD/CNY rate.
7. Weekly holdings snapshot per account (structured name + weight → pie chart).
8. Benchmarks: **one primary per market** drives that market's attribution. Default set: NASDAQ Composite, S&P 500, CSI 300, SZSE Component. Values entered manually.
9. Returns: per-account TWR curves (weekly / monthly / yearly) vs their primary benchmark; optional merged curve (display only).
10. Attribution: per market, yellow/red vs forward 1/5/20-day excess return, **with sample counts and a minimum-n guard**; override and unexplained cohorts.
11. Weekly review page: fill missing net worth / holdings / benchmark, review yellow/red events, write one reflection line.
12. **Streaks per market:** primary = *consecutive recorded days* (red does **not** break it); secondary = *consecutive all-green*. Explicit **pause** (travel/illness) neither extends nor breaks.
13. Local persistence (IndexedDB) with `navigator.storage.persist()`, JSON export/import, **export reminder + last-exported timestamp**.
14. PWA installable; Traditional Chinese + English UI.
15. **Submit-duration instrumentation** (local only) so the real median time is visible, not estimated.

**Out (v0.2+):** broker CSV import, accounts/cloud sync, push notifications, visual questionnaire editor, multi-portfolio, daily FX conversion, community sharing, automatic benchmark fetching, numeric gate auto-judgment, CSV export, flat-state constraint editor, pre-trade plan cards.

## 6. Key flows

### 6.1 Daily (realistic target: ~45–60 s for two markets)
1. Open app. For each market, the target cell is **that market's most recently closed session**.
2. Per market: traded? → flat/holding → any continuous-constraint violation? → (if traded) gates + size/stop.
3. Optional: enter net worth per account.
4. Done. Each market's cell updates independently.

### 6.2 Weekly (target ≤ 5 min)
1. Weekly review page lists gaps per market.
2. Enter missing net worth values, holdings snapshots, benchmark values, USD/CNY rate.
3. Review yellow/red events; write one reflection line.

### 6.3 Year
Per-market heatmap + curves + attribution report (with sample counts).

## 7. Constraints & principles

- **Local-first, no backend.** Data lives in the browser. Export is the backup.
- **Offline capable.** Works with no network.
- **Friction is the enemy.** When honesty and friction conflict, **friction wins** — an unrecorded day teaches nothing.
- **Honesty over completeness.** P&L is hidden while answering; the first submission is preserved; later edits are visible as revisions.
- **No self-grading on compliance.** Gates are answered one by one; an unchecked gate counts as failed.
- **Modularity for future growth.** Features are modules behind clear interfaces.

## 8. Time & data semantics

- **Which cell to record:** not a configurable clock. For each market, the target is **the most recently closed trading session**. At 21:00 Beijing this means A-shares = today, US = yesterday. This is DST-proof and needs no user tuning.
- **Market time zones:** fixed per market (`Asia/Shanghai`, `America/New_York`), never the device timezone.
- **App calendar and all displayed dates/times:** fixed to **UTC+8** (`Asia/Shanghai`), never the device timezone. "Today", the date pickers, the week start, the analytics range and revision/export timestamps all use it.
- **Backfilled:** a market-day is `backfilled` only if recorded **more than 24h after that market's close**, not after any day boundary. Recording A-shares at 21:00 (≈6h after close) and US the next morning (≈5h after close) are both on time.
- **Revisions:** the first submission is immutable as the analysis record; edits append revisions. Beyond a configurable window the day is frozen and only a reflection note may be added.
- **Markets tracked:** CN and US. Each market has its own calendar and color.
- **Currency & FX:** two accounts in native currencies (CNY, USD). Any merged curve converts USD→CNY using a **weekly manual rate** and is display-only. Per-account series and per-market attribution never use FX.

## 9. Success criteria (v0.1)

- Founder records both markets for 30 consecutive recorded market-days (the recorded streak does not break on red).
- Each market's heatmap renders independently; the overview never feeds analysis.
- Attribution shows per-market sample counts and hides means below the minimum-n threshold.
- First submission survives re-editing (revisions visible, analysis uses the first).
- Data survives reload and export→reimport round-trips losslessly.
- Lighthouse PWA installable; works offline.

## 10. Open questions

- **Minimum-n threshold** for showing a mean (proposed: n < 30 → show "insufficient data").
- Default tag taxonomy (seed list exists; founder customizes).
- Holdings pie chart: per-week snapshot vs latest-known (MVP: per-week snapshot).
- Whether to show the median submit duration on the main screen or only in settings (MVP: settings).

## 11. Non-goals (explicit)

- Not an execution/brokerage tool.
- Not financial advice.
- Not a social network.
- Not a real-time quote terminal.

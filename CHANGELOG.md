# Changelog

All notable changes to this project are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/);
this project adheres to [Semantic Versioning](https://semver.org/).

## [0.1.0] — 2026-12-14

First public release. A local-first, per-market trading-discipline journal.

### Added

**Daily ritual**
- Per-market tracking (A-shares and US separately), each with its own heatmap,
  trading calendar, colors and streaks; a display-only combined overview.
- "Most recently closed session" resolution — the cell to record is chosen by
  the market's own time zone, so there is no day-boundary setting and DST is
  handled correctly. At 21:00 Beijing this means A-shares = today, US = yesterday.
- Ordered daily questionnaire per market: traded? → flat/holding → continuous
  constraints. Entry gates as per-rule checkboxes; an unchecked gate counts as
  failed. Passive violations (holding a position that broke a rule, with no
  trade) turn the day red.
- Direct red/yellow selection that allows an empty explanation, flagged
  `unexplained`.
- Color override with a mandatory reason, recorded as an append-only revision;
  the first submission is preserved.
- Past days are locked: a color is editable only while its session is current.
- Two streaks: consecutive recorded days (red does not break it) and consecutive
  all-green, plus a coverage ratio.
- 365-day heatmap with a year picker and month view; pending days are distinct
  from missing ones.

**Ledger**
- Per-account net worth with carry-forward: a day with no record shows the last
  known value, labelled with its source date, and the change since the previous
  record.
- Net-worth backfill up to one year (it is a real amount, not a judgement);
  `backfilled` is derived from the date.
- Net-worth change log.
- Weekly holdings snapshots and a per-market primary benchmark.

**Analytics**
- Per-account return curves (week/month/year) with a carried-forward flat line
  between records, benchmark overlay, and year/month filtering.
- Per-market attribution of yellow/red days against forward 1/5/20-trading-day
  excess return, with sample counts, effective sample size, and means suppressed
  below a minimum sample. Association only, never causal claims.

**Platform**
- PWA installable, offline, local-only (IndexedDB), no backend.
- JSON export/import with a pre-import snapshot and downgrade refusal.
- `navigator.storage.persist()` and an export reminder.
- Traditional Chinese and English UI with a key-parity test.

### Notes
- 426 tests pass; typecheck, lint, build and PWA generation verified.
- The app calendar and every displayed date/time are fixed to UTC+8
  (`Asia/Shanghai`), independent of the device time zone; market sessions keep
  their own zones.
- Schema v2 with a v1→v2 migration; ambiguous v1 rows are flagged and excluded
  from per-market attribution rather than duplicated across markets.
- Design documentation and decision records live in `docs/`.

## [Unreleased]

### Added
- **Store status in the header**: shows the origin this tab reads and how many
  records it holds. An empty store now explains that data is isolated per
  browser and per origin, instead of looking like data loss.
- **Export reminder on the Today card** when records exist but were never
  exported.
- **Submit-duration instrumentation**: the first submission of each market-day
  records how long the questionnaire took; an edit never overwrites it.
- **Trial metrics panel** on the analytics page: recording completion, median
  submit time, and the backfilled / unexplained / missing share for the selected
  market and range (`computeTrialMetrics`).
- **Attribution cohorts**: overridden, unexplained and revised days are now
  reported as their own rows, using the same minimum-sample guard as the color
  buckets.

### Fixed
- **v1 → v2 migration no longer drops a day.** A legacy day with no
  `marketsOpen` and no event market used to be skipped silently on upgrade;
  it now falls back to US and is flagged ambiguous (excluded from per-market
  attribution).

### Planned
- Principal vs. gains split (deposits are new principal, not growth).
- Event-level outcomes as the primary attribution signal.
- Pooled-across-markets headline with per-market drill-down.
- Cash-flow entry UI and inter-account transfers.
- Holdings pie chart; weekly FX entry.

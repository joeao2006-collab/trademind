# ADR 0004 — Attribution via forward excess return, not same-day P&L

- **Status:** Accepted
- **Date:** 2026-12-13

## Context
The original validation idea: "do yellow/red days line up with drawdowns?" This has statistical and causal problems:
- **Small samples:** ~250 trading days/year, of which yellow/red may be a few dozen.
- **Drawdown is a path property**, not a single-day event — a red day need not be a loss day.
- **Reverse causality:** a loss can *cause* an emotional red day, not the other way around.
- **Same-day P&L** measures outcome, not the cost of indiscipline.

## Decision
Measure **forward excess return** over horizons h ∈ {1, 5, 20} trading days:
`excess_h = return over next h days − benchmark return over same h days`,
grouped by day color, comparing yellow/red vs green. Additionally, treat **manual overrides**, **unexplained** days, and **revised** days as their own cohorts.

Also require an optional `plannedIntent` on events (what you expected before acting) to separate intent from outcome.

## Amendment (v0.2) — honesty about small samples

Three problems are inherent to one trader's data and must be handled, not hidden:

1. **Signal dilution.** Account-level returns are dominated by the whole portfolio; one violating trade is a small part. The account-level figure is a *coarse background*, not the cost of that trade.
2. **Overlapping windows.** h=5 and h=20 observations on adjacent days are strongly autocorrelated, so the effective sample is far smaller than the raw count and naive standard errors are wrong.
3. **Sample splitting.** Colors × horizons × markets is many cells; each may hold a handful of effectively independent observations, and multiple comparisons inflate false positives.

Therefore:
- Attribution is computed **per market** (never across markets), which also prevents a red day in one market from contaminating another's attribution.
- The UI shows **n per bucket** and **suppresses any mean when n < minSampleN (default 30)**, showing "insufficient data" instead.
- Reports state **association**, never causation, and never phrase results as "red days cost you X%".
- The account-level metric is explicitly labelled as background; an event-level outcome (optional, entered at weekly review) is the preferred future signal.

## Consequences
- Produces a defensible comparison instead of an anecdote — provided the sample is large enough, which the UI must verify rather than assume.
- Requires a **near-daily** benchmark series for h=1; a weekly-only series cannot support it. This is an open dependency (see ROADMAP M3a).
- Override / unexplained / revised cohorts become first-class diagnostics.
- Does not claim causality; it reports association and lets the user draw conclusions.

## Alternatives rejected
- **Same-day P&L vs color:** confounds outcome with behavior.
- **Drawdown overlap only:** path-dependent, small-sample, causally ambiguous.
- **Cross-market aggregation:** hides the contamination that per-market attribution removes.

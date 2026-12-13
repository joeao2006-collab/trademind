# ADR 0005 — Per-market tracking as the primary model

- **Status:** Accepted
- **Date:** 2026-12-13
- **Supersedes:** the single-day model implicit in DATA_MODEL v0.1 and PRD v0.1

## Context

The founder trades two markets with different sessions and different currencies:

| Market | Session (local) | In Beijing time |
| --- | --- | --- |
| CN | 09:30–15:00 `Asia/Shanghai` | 09:30–15:00, same date |
| US | 09:30–16:00 `America/New_York` | 21:30–04:00 (summer) / 22:30–05:00 (winter), spans midnight |

The v0.1 design gave **each calendar date one color** (worst-wins across markets) and a single configurable day-boundary hour. Three failures followed:

1. **Attribution contamination.** A red US action colored the whole date, so it was counted against the CN account's attribution.
2. **Boundary impossibility.** Computation showed no single boundary satisfies both markets for a 21:00 recorder: 21:00 pushes the A-share session into the previous day; 05:00 marks next-morning US recording as `backfilled`.
3. **Clock constants are fragile.** Any fixed boundary hour is wrong across DST changes and exchange schedule changes.

## Decision

1. **Track per market.** One record per `[market + date]`. Each market has its own heatmap, calendar, color, and streaks. A combined overview is display-only and never feeds analysis.
2. **The cell is decided by the market, not a clock.** The target to record is **the market's most recently closed session**, resolved with the market's fixed IANA zone. No `dayBoundaryHour`, no user tuning, DST-proof.
3. **Promptness is decoupled from the cell.** `backfilled` means *recorded more than 24h after that market's close*, not after a boundary. Recording CN at 21:00 and US the next morning are both on time.
4. **Market time zones are fixed** (`Asia/Shanghai`, `America/New_York`), never the device timezone.

## Consequences

- Attribution is per market by construction; the contamination problem disappears rather than being patched.
- The daily flow becomes two short flows (one per market), ~45–60 s total — honestly more than the original 30 s target.
- Schema migration from v1: `days` → `marketDays` keyed by `[market+date]`; `marketCalendar` dropped (derived); `days.status` dropped (derived).
- The overview heatmap is a convenience view only; every analytic path takes a market.
- Adding a third market later is a registry entry, not a schema redesign (though MVP keeps `Market` a closed union).

## Alternatives rejected

- **21:00 single boundary:** verified to mis-assign the A-share session to the previous day.
- **05:00 single boundary:** verified to mark the natural next-morning US recording as backfilled.
- **Keep one color per date, attribute per market:** keeps the contamination; cannot be fixed without a per-market color anyway.

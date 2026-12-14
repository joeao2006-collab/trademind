import { HOLIDAY_CONFIG } from '../../core/calendar/holidays'
import { isTradingDay } from '../../core/domain/calendar'
import { localDateString } from '../../core/domain/dates'
import type { MarketId } from '../../core/calendar/markets'
import { denseSeries } from '../../core/domain/attribution'
import type { DayColor } from '../../core/domain/types'
import type { BenchmarkValueRow, MarketDayRow, NetWorthRow } from '../../core/db/schema'

/** Trading days of `market` within [from, to], ascending. */
export function tradingDays(market: MarketId, from: string, to: string): string[] {
  const out: string[] = []
  const d = new Date(`${from}T12:00:00Z`)
  const end = new Date(`${to}T12:00:00Z`)
  while (d <= end) {
    const date = d.toISOString().slice(0, 10)
    if (isTradingDay(date, HOLIDAY_CONFIG) && marketOpen(date, market)) out.push(date)
    d.setUTCDate(d.getUTCDate() + 1)
  }
  return out
}

function marketOpen(date: string, market: MarketId): boolean {
  // isTradingDay covers both; check the specific market via the holiday sets.
  return !HOLIDAY_CONFIG.holidays[market].has(date) && isWeekday(date)
}

function isWeekday(date: string): boolean {
  const day = new Date(`${date}T12:00:00Z`).getUTCDay()
  return day !== 0 && day !== 6
}

export interface MarketAnalyticsInput {
  market: MarketId
  accountId: string
  days: string[]
  netWorth: NetWorthRow[]
  benchmark: BenchmarkValueRow[]
  marketDays: MarketDayRow[]
}

export interface MarketAnalytics {
  market: MarketId
  dates: string[]
  account: (number | null)[]
  benchmark: (number | null)[]
  colors: (DayColor | null)[]
  /** Cross-color cohorts, aligned to `dates`. */
  cohorts: {
    overridden: boolean[]
    unexplained: boolean[]
    revised: boolean[]
  }
  hasBenchmark: boolean
  /** True when at least one day has a color; without it there is nothing to bucket. */
  hasColors: boolean
}

/**
 * Assemble the dense per-market series used by curves and attribution.
 * Account and benchmark are both projected onto the market's trading calendar
 * with `denseSeries`, so gaps become nulls rather than shifted horizons.
 */
export function buildMarketAnalytics(input: MarketAnalyticsInput): MarketAnalytics {
  const account = denseSeries(
    input.days,
    input.netWorth.filter((n) => n.accountId === input.accountId).map((n) => ({ date: n.date, value: n.value })),
  )
  const benchmark = denseSeries(
    input.days,
    input.benchmark.map((b) => ({ date: b.date, value: b.close })),
  )
  // Defensive: only this market's records may color this market's series.
  const recordByDate = new Map(
    input.marketDays.filter((d) => d.market === input.market).map((d) => [d.date, d]),
  )
  const colors = input.days.map((d) => recordByDate.get(d)?.finalColor ?? null)

  // Cohorts are only meaningful on a colored day.
  const cohortOf = (predicate: (r: MarketDayRow) => boolean) =>
    input.days.map((d) => {
      const row = recordByDate.get(d)
      return row !== undefined && row.finalColor !== null && predicate(row)
    })

  return {
    market: input.market,
    dates: input.days,
    account,
    benchmark,
    colors,
    cohorts: {
      overridden: cohortOf((r) => r.overridden),
      unexplained: cohortOf((r) => r.unexplained),
      revised: cohortOf((r) => r.revisionCount > 0),
    },
    hasBenchmark: benchmark.some((v) => v !== null),
    hasColors: colors.some((c) => c !== null),
  }
}

/** Range covering the earliest record through `now`. */
export function analyticsRange(
  netWorth: NetWorthRow[],
  marketDays: MarketDayRow[],
  now: Date,
): { from: string; to: string } {
  const dates = [
    ...netWorth.map((n) => n.date),
    ...marketDays.map((d) => d.date),
  ].sort()
  // The device's local "today", matching the rest of the UI. Using the UTC
  // date would drop today for anyone east of UTC after local midnight.
  const to = localDateString(now)
  const from = dates[0] ?? to
  return { from, to }
}

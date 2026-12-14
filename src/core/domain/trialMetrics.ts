/**
 * Trial metrics (M2.75). Pure functions that turn recorded market-days into the
 * numbers the trial gate asks for: recording completion, median submit time, and
 * the share of unexplained / backfilled / missing days.
 *
 * Everything here is derived on read; nothing is stored. Inputs are already
 * filtered to a single market and an explicit date range.
 */

import type { MarketDayRow } from '../../core/db/schema'

export interface TrialMetrics {
  /** Trading days in range (the denominator for completion). */
  tradingDays: number
  /** Trading days that have a submitted record. */
  recorded: number
  /** recorded / tradingDays, or null when there were no trading days. */
  completionRate: number | null
  /** Median submit duration in ms across first submissions; null if none. */
  medianSubmitMs: number | null
  /** Records submitted more than the grace window after the market close. */
  backfilled: number
  /** Recorded yellow/red days with no event describing what happened. */
  unexplained: number
  /** Trading days with no record at all. */
  missing: number
  /** recorded-but-unspecified share helpers, as counts only (n is small). */
  backfilledRate: number | null
  unexplainedRate: number | null
  missingRate: number | null
}

export interface TrialInput {
  /** Every trading date of the market in the range. */
  tradingDates: string[]
  /** Stored rows for this market (may include dates outside the range). */
  rows: MarketDayRow[]
}

export function medianOf(values: number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid]
}

function ratio(n: number, d: number): number | null {
  return d === 0 ? null : n / d
}

export function computeTrialMetrics(input: TrialInput): TrialMetrics {
  const inRange = new Set(input.tradingDates)
  const recordedRows = input.rows.filter((r) => inRange.has(r.date) && r.answered)
  const recorded = recordedRows.length

  const durations = recordedRows
    .map((r) => r.submitDurationMs)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0)

  const backfilled = recordedRows.filter((r) => r.backfilled).length
  const unexplained = recordedRows.filter((r) => r.unexplained).length
  const tradingDays = input.tradingDates.length
  const missing = Math.max(0, tradingDays - recorded)

  return {
    tradingDays,
    recorded,
    completionRate: ratio(recorded, tradingDays),
    medianSubmitMs: medianOf(durations),
    backfilled,
    unexplained,
    missing,
    backfilledRate: ratio(backfilled, recorded),
    unexplainedRate: ratio(unexplained, recorded),
    missingRate: ratio(missing, tradingDays),
  }
}

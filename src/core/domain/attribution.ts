import type { AlignedPoint, BenchmarkPoint, BucketStats, DayColor, MoneyPoint } from './types'

/** Trading-day horizons used for attribution. */
export const HORIZONS = [1, 5, 20] as const
export type Horizon = (typeof HORIZONS)[number]

/** Minimum raw observations before a bucket may show a mean at all. */
export const MIN_SAMPLE_N = 30

/**
 * Forward return over `h` **positions** in a dense series.
 *
 * This is only correct when `values` contains exactly one entry per trading day
 * (see `denseSeries`). It is exposed for tests and for callers that already have
 * a dense series; prefer `forwardExcessOnCalendar` for real data.
 */
export function forwardReturn(values: number[], index: number, h: number): number | null {
  if (index < 0 || index >= values.length) return null
  const future = index + h
  if (future >= values.length) return null
  const start = values[index]
  const end = values[future]
  if (!Number.isFinite(start) || !Number.isFinite(end) || start === 0) return null
  return end / start - 1
}

/**
 * Build a dense series over `tradingDates`, filling `null` on any date the
 * source does not cover. This is what makes "h trading days" true even when the
 * account or benchmark has gaps. Values are **never** forward-filled: a missing
 * day is `null`, and any horizon that touches a `null` is not computable.
 */
export function denseSeries(
  tradingDates: string[],
  points: { date: string; value: number }[],
): (number | null)[] {
  const byDate = new Map(points.map((p) => [p.date, p.value]))
  return tradingDates.map((d) => {
    const v = byDate.get(d)
    return v === undefined || !Number.isFinite(v) ? null : v
  })
}

/**
 * Forward excess return of an account over its benchmark, measured over exactly
 * `h` **trading days** on the supplied calendar.
 *
 * Returns null when either endpoint (or the start) is missing on the calendar,
 * so a sparse benchmark can never silently produce a "1-day" return that is
 * really a week.
 */
export function forwardExcessOnCalendar(
  account: (number | null)[],
  benchmark: (number | null)[],
  index: number,
  h: number,
): number | null {
  const future = index + h
  if (index < 0 || future >= account.length || future >= benchmark.length) return null
  const a0 = account[index]
  const a1 = account[future]
  const b0 = benchmark[index]
  const b1 = benchmark[future]
  if (a0 === null || a1 === null || b0 === null || b1 === null) return null
  if (a0 === 0 || b0 === 0) return null
  return a1 / a0 - b1 / b0
}

/** Backward-compatible wrapper for callers that already hold dense arrays. */
export function forwardExcess(
  account: number[],
  benchmark: number[],
  index: number,
  h: number,
): number | null {
  const a = forwardReturn(account, index, h)
  const b = forwardReturn(benchmark, index, h)
  if (a === null || b === null) return null
  return a - b
}

export function mean(values: number[]): number {
  if (values.length === 0) return 0
  return values.reduce((s, v) => s + v, 0) / values.length
}

export function median(values: number[]): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid]
}

/**
 * Effective sample size for overlapping windows.
 *
 * Adjacent h-day windows share h-1 days, so n raw observations contain roughly
 * n / h independent ones. Reporting the raw n as if it were independent is the
 * most common way a small-sample attribution lies.
 */
export function effectiveSampleSize(n: number, h: number): number {
  if (n <= 0) return 0
  return Math.max(1, Math.floor(n / Math.max(1, h)))
}

/**
 * Cohorts that cut across color: a day can be overridden, unexplained, or
 * revised regardless of whether it ended green, yellow, or red. Reporting them
 * separately keeps "the color was changed after the fact" from hiding inside a
 * color bucket.
 */
export type Cohort = 'overridden' | 'unexplained' | 'revised'

export interface AttributionInput {
  /** Dense trading-day calendar for one market. */
  tradingDates: string[]
  account: (number | null)[]
  benchmark: (number | null)[]
  /** Final color per trading date; null when the day has no color. */
  colors: (DayColor | null)[]
  /**
   * Optional per-date cohort membership, aligned to `tradingDates`. A missing
   * cohort or a shorter array simply contributes nothing.
   */
  cohorts?: Partial<Record<Cohort, boolean[]>>
  horizon: Horizon
  minSampleN?: number
}

export interface AttributionResult {
  horizon: Horizon
  buckets: Partial<Record<DayColor, BucketStats>>
  /** Same sample guard, applied to each cross-color cohort. */
  cohorts: Partial<Record<Cohort, BucketStats>>
  /** Days with a color but not enough future data / missing prices. */
  skipped: number
  minSampleN: number
}

function bucketStats(values: number[], h: number, minSampleN: number): BucketStats {
  const n = values.length
  const nEff = effectiveSampleSize(n, h)
  const suppressed = n < minSampleN
  return {
    n,
    nEff,
    mean: suppressed ? null : mean(values),
    median: suppressed ? null : median(values),
    suppressed,
  }
}

/**
 * Bucket forward excess returns by day color, on a trading-day calendar.
 * A bucket's mean is suppressed when n < minSampleN. This is association, not
 * causation, and the UI must say so.
 */
export function aggregateAttribution(input: AttributionInput): AttributionResult {
  const minSampleN = input.minSampleN ?? MIN_SAMPLE_N
  const byColor: Record<DayColor, number[]> = { green: [], yellow: [], red: [] }
  const byCohort: Record<Cohort, number[]> = { overridden: [], unexplained: [], revised: [] }
  let skipped = 0

  for (let i = 0; i < input.tradingDates.length; i++) {
    const color = input.colors[i]
    if (!color) continue
    const excess = forwardExcessOnCalendar(input.account, input.benchmark, i, input.horizon)
    if (excess === null) {
      skipped++
      continue
    }
    byColor[color].push(excess)
    for (const cohort of ['overridden', 'unexplained', 'revised'] as Cohort[]) {
      if (input.cohorts?.[cohort]?.[i] === true) byCohort[cohort].push(excess)
    }
  }

  const buckets: Partial<Record<DayColor, BucketStats>> = {}
  for (const color of ['green', 'yellow', 'red'] as DayColor[]) {
    const values = byColor[color]
    if (values.length === 0) continue
    buckets[color] = bucketStats(values, input.horizon, minSampleN)
  }

  const cohorts: Partial<Record<Cohort, BucketStats>> = {}
  for (const cohort of ['overridden', 'unexplained', 'revised'] as Cohort[]) {
    const values = byCohort[cohort]
    if (values.length === 0) continue
    cohorts[cohort] = bucketStats(values, input.horizon, minSampleN)
  }

  return { horizon: input.horizon, buckets, cohorts, skipped, minSampleN }
}

/** Align an account series and a benchmark series on common dates. */
export function alignSeries(account: MoneyPoint[], benchmark: BenchmarkPoint[]): AlignedPoint[] {
  const bench = new Map(benchmark.map((b) => [b.date, b.close]))
  return account
    .filter((a) => bench.has(a.date))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((a) => ({ date: a.date, account: a.value, benchmark: bench.get(a.date) as number }))
}

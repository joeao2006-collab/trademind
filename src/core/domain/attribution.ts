import type {
  AlignedPoint,
  BenchmarkPoint,
  ColorBuckets,
  DayColor,
  MoneyPoint,
} from './types'

/** Trading-day horizons used for attribution. */
export const HORIZONS = [1, 5, 20] as const
export type Horizon = (typeof HORIZONS)[number]

/**
 * Forward return over `h` positions in an aligned series.
 * Returns null when there are not enough points ahead.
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
 * Forward excess return of an account over its benchmark for a horizon.
 * Both sides are measured over the same h aligned trading days, so a market's
 * own calendar decides which days are counted.
 */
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

export interface AttributionInput {
  /** Dates in ascending order. */
  dates: string[]
  account: number[]
  benchmark: number[]
  /** Final color per date, aligned with `dates`; null for days with no color. */
  colors: (DayColor | null)[]
  horizon: Horizon
}

export interface AttributionResult {
  horizon: Horizon
  buckets: ColorBuckets
  /** Number of days that could not be measured (insufficient future data). */
  skipped: number
}

/**
 * Bucket forward excess returns by day color. Only days that have a color and
 * enough future data are included. This is association, not causation, and the
 * UI must say so.
 */
export function aggregateAttribution(input: AttributionInput): AttributionResult {
  const byColor: Record<DayColor, number[]> = { green: [], yellow: [], red: [] }
  let skipped = 0

  for (let i = 0; i < input.dates.length; i++) {
    const color = input.colors[i]
    if (!color) continue
    const excess = forwardExcess(input.account, input.benchmark, i, input.horizon)
    if (excess === null) {
      skipped++
      continue
    }
    byColor[color].push(excess)
  }

  const buckets: ColorBuckets = {}
  for (const color of ['green', 'yellow', 'red'] as DayColor[]) {
    const values = byColor[color]
    if (values.length === 0) continue
    buckets[color] = { n: values.length, mean: mean(values), median: median(values) }
  }

  return { horizon: input.horizon, buckets, skipped }
}

/** Align an account series and a benchmark series on common dates. */
export function alignSeries(
  account: MoneyPoint[],
  benchmark: BenchmarkPoint[],
): AlignedPoint[] {
  const bench = new Map(benchmark.map((b) => [b.date, b.close]))
  return account
    .filter((a) => bench.has(a.date))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((a) => ({ date: a.date, account: a.value, benchmark: bench.get(a.date) as number }))
}

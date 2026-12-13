/**
 * Series helpers for curves and weekly/monthly/yearly aggregation.
 * Pure functions; all inputs are dense trading-day series (number | null).
 */

export type Granularity = 'week' | 'month' | 'year'

export interface PeriodReturn {
  /** Period label, e.g. `2026-W11`, `2026-03`, `2026`. */
  period: string
  /** Fractional return over the period, or null when not computable. */
  ret: number | null
}

/** ISO-ish week key: year + week number of the week containing `date`. */
export function weekKey(date: string): string {
  const d = new Date(`${date}T12:00:00Z`)
  const day = d.getUTCDay() || 7
  d.setUTCDate(d.getUTCDate() + 4 - day) // Thursday of this week
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1))
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7)
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`
}

export function monthKey(date: string): string {
  return date.slice(0, 7)
}

export function yearKey(date: string): string {
  return date.slice(0, 4)
}

export function periodKey(date: string, granularity: Granularity): string {
  switch (granularity) {
    case 'week':
      return weekKey(date)
    case 'month':
      return monthKey(date)
    case 'year':
      return yearKey(date)
  }
}

/**
 * Collapse a dense series into period returns.
 *
 * Each period's return is measured from the last available value of the
 * previous period to the last available value of this period, so a gap inside
 * a period does not fabricate a return. Periods with no value are skipped.
 */
export function periodReturns(
  dates: string[],
  values: (number | null)[],
  granularity: Granularity,
): PeriodReturn[] {
  const lastByPeriod = new Map<string, number>()
  for (let i = 0; i < dates.length; i++) {
    const v = values[i]
    if (v === null || !Number.isFinite(v)) continue
    lastByPeriod.set(periodKey(dates[i], granularity), v)
  }

  const periods = [...lastByPeriod.keys()].sort()
  const out: PeriodReturn[] = []
  let prev: number | null = null
  for (const period of periods) {
    const v = lastByPeriod.get(period) as number
    const ret = prev !== null && prev > 0 ? v / prev - 1 : null
    out.push({ period, ret })
    prev = v
  }
  return out
}

/** Cumulative return series starting at 0, skipping leading nulls. */
export function cumulativeSeries(
  dates: string[],
  values: (number | null)[],
): { date: string; ret: number }[] {
  const out: { date: string; ret: number }[] = []
  let base: number | null = null
  for (let i = 0; i < dates.length; i++) {
    const v = values[i]
    if (v === null || !Number.isFinite(v)) continue
    if (base === null) base = v
    if (base <= 0) continue
    out.push({ date: dates[i], ret: v / base - 1 })
  }
  return out
}

export interface AlignedChartPoint {
  date: string
  account: number | null
  benchmark: number | null
}

/**
 * Align an account series and a benchmark series on the same calendar, returning
 * cumulative returns (both rebased to 0 at the first common date). Nulls are
 * preserved so the chart shows gaps instead of inventing a straight line.
 */
export function alignedCumulative(
  dates: string[],
  account: (number | null)[],
  benchmark: (number | null)[],
): AlignedChartPoint[] {
  const firstCommon = dates.findIndex(
    (_, i) =>
      account[i] !== null &&
      benchmark[i] !== null &&
      (account[i] as number) > 0 &&
      (benchmark[i] as number) > 0,
  )
  if (firstCommon === -1) return []

  const aBase = account[firstCommon] as number
  const bBase = benchmark[firstCommon] as number
  const out: AlignedChartPoint[] = []
  for (let i = firstCommon; i < dates.length; i++) {
    const a = account[i]
    const b = benchmark[i]
    out.push({
      date: dates[i],
      account: a === null || !Number.isFinite(a) ? null : a / aBase - 1,
      benchmark: b === null || !Number.isFinite(b) ? null : b / bBase - 1,
    })
  }
  return out
}

/** Fraction of non-null values in a dense series, 0–1. */
export function coverageRatio(values: (number | null)[]): number {
  if (values.length === 0) return 0
  const filled = values.filter((v) => v !== null && Number.isFinite(v)).length
  return filled / values.length
}

export interface CarriedPoint {
  date: string
  value: number | null
  /** True when this value is inherited from an earlier date, not entered. */
  carried: boolean
  /** The date the value was actually entered. */
  asOf: string | null
}

/**
 * Carry the last recorded value forward across gaps.
 *
 * This is for **display only** — a chart that shows a flat line between two
 * net-worth records, and a day view that can still show the last known value.
 * Attribution must never use carried points as if they were measured; use the
 * raw series (with nulls) there.
 */
export function carryForward(
  dates: string[],
  points: { date: string; value: number }[],
): CarriedPoint[] {
  const byDate = new Map(points.map((p) => [p.date, p.value]))
  let last: number | null = null
  let asOf: string | null = null
  return dates.map((date) => {
    const v = byDate.get(date)
    if (v !== undefined && Number.isFinite(v)) {
      last = v
      asOf = date
      return { date, value: v, carried: false, asOf: date }
    }
    return { date, value: last, carried: last !== null, asOf }
  })
}

export interface NetWorthChange {
  date: string
  accountId: string
  from: number | null
  to: number
  /** Absolute change in minor units; null when there is no previous value. */
  delta: number | null
  /** Fractional change; null when there is no previous or the base is ≤ 0. */
  deltaPct: number | null
}

/**
 * Change log for a per-account net-worth series: one row per recorded value,
 * with the delta from the previous recorded value of that account.
 */
export function netWorthChanges(
  entries: { accountId: string; date: string; value: number }[],
): NetWorthChange[] {
  const byAccount = new Map<string, { date: string; value: number }[]>()
  for (const e of entries) {
    const list = byAccount.get(e.accountId) ?? []
    list.push({ date: e.date, value: e.value })
    byAccount.set(e.accountId, list)
  }

  const out: NetWorthChange[] = []
  for (const [accountId, list] of byAccount) {
    list.sort((a, b) => a.date.localeCompare(b.date))
    let prev: number | null = null
    for (const entry of list) {
      out.push({
        date: entry.date,
        accountId,
        from: prev,
        to: entry.value,
        delta: prev === null ? null : entry.value - prev,
        deltaPct: prev !== null && prev > 0 ? (entry.value - prev) / prev : null,
      })
      prev = entry.value
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date))
}

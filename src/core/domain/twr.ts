import type { CashFlow, MoneyPoint } from './types'

export interface DailyReturn {
  date: string
  /** Fractional return for this step, or null when it cannot be computed. */
  ret: number | null
}

/**
 * Daily returns from a net-worth series and same-day cash flows.
 *
 *   r_t = (NW_t − NW_{t−1} − CF_t) / NW_{t−1}
 *
 * CF_t is the net external flow on day t (deposits positive, withdrawals
 * negative). Flows that occur between two recorded points are accumulated and
 * applied to the next point, so gaps do not fabricate returns.
 *
 * The first point has no prior value, so its return is null.
 */
export function computeDailyReturns(points: MoneyPoint[], flows: CashFlow[] = []): DailyReturn[] {
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date))
  if (sorted.length === 0) return []

  // Aggregate flows by date, then walk both sequences with a pointer so that
  // flows falling between two recorded points are attributed to the later point.
  const flowByDate = new Map<string, number>()
  for (const f of flows) {
    flowByDate.set(f.date, (flowByDate.get(f.date) ?? 0) + f.amount)
  }
  const flowDates = [...flowByDate.keys()].sort()

  const out: DailyReturn[] = []
  let prev: MoneyPoint | null = null
  let flowIndex = 0

  for (const point of sorted) {
    // Sum every flow dated after `prev` and up to and including `point`.
    let pendingFlow = 0
    while (flowIndex < flowDates.length && flowDates[flowIndex] <= point.date) {
      if (prev === null || flowDates[flowIndex] > prev.date) {
        pendingFlow += flowByDate.get(flowDates[flowIndex]) as number
      }
      flowIndex++
    }

    if (prev === null) {
      out.push({ date: point.date, ret: null })
      prev = point
      continue
    }

    let ret: number | null
    if (prev.value <= 0) {
      ret = null
    } else {
      ret = (point.value - prev.value - pendingFlow) / prev.value
    }
    out.push({ date: point.date, ret })
    prev = point
  }

  return out
}

/**
 * Time-weighted return over the whole series: the chain of daily returns.
 * Cash flows are neutralized, so deposits and withdrawals do not distort it.
 */
export function computeTWR(points: MoneyPoint[], flows: CashFlow[] = []): number {
  const daily = computeDailyReturns(points, flows)
  let growth = 1
  for (const d of daily) {
    if (d.ret !== null) growth *= 1 + d.ret
  }
  return growth - 1
}

/** Cumulative TWR series, for charting. First point is 0. */
export function computeTWRSeries(
  points: MoneyPoint[],
  flows: CashFlow[] = [],
): { date: string; twr: number }[] {
  const daily = computeDailyReturns(points, flows)
  const out: { date: string; twr: number }[] = []
  let growth = 1
  for (const d of daily) {
    if (d.ret !== null) growth *= 1 + d.ret
    out.push({ date: d.date, twr: growth - 1 })
  }
  return out
}

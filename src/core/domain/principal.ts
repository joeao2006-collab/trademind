import type { CashFlow, MoneyPoint } from './types'

export interface PrincipalPoint {
  date: string
  /** Money the user has put in, net of withdrawals (minor units). */
  principal: number
  /** Net worth minus principal: the part that is actual gain or loss. */
  gains: number
  /** Total net worth for reference. */
  netWorth: number
}

/**
 * Split a net-worth series into principal and gains.
 *
 * `initialCapital` is the starting principal; each cash flow adds to or
 * subtracts from principal. Gains are whatever net worth exceeds that, so a
 * deposit moves both the net worth and the principal by the same amount and
 * leaves gains unchanged — which is the point: a deposit is not profit.
 *
 * Values are carried forward across gaps: a day with no net-worth record keeps
 * the previous value, so the principal line only steps on a flow date.
 *
 * Baseline rule: when no `initialCapital` has been recorded and no flow
 * precedes the first net-worth observation, the first observed value **is** the
 * baseline principal. Without this the app would report the user's entire
 * starting balance as profit — the exact dishonesty this project exists to
 * avoid.
 */
export function splitPrincipalAndGains(
  dates: string[],
  netWorth: (number | null)[],
  flows: CashFlow[],
  initialCapital: number,
): PrincipalPoint[] {
  // A flow may land on a weekend or holiday that is not on the trading
  // calendar. It must still count, so we attribute each flow to the first
  // calendar date on or after it rather than requiring an exact date match.
  const flowByDate = bucketFlowsToCalendar(dates, flows)

  const out: PrincipalPoint[] = []
  let principal = initialCapital
  let hasBasis = initialCapital > 0
  let lastNetWorth: number | null = null

  for (let i = 0; i < dates.length; i++) {
    const date = dates[i]
    principal += flowByDate.get(date) ?? 0
    if (flowByDate.has(date)) hasBasis = true
    const nw = netWorth[i]
    if (nw !== null && Number.isFinite(nw)) lastNetWorth = nw
    if (lastNetWorth === null) continue
    // No known starting capital and no flow yet: the first observation is the
    // only honest baseline. Everything at or before it is principal.
    if (!hasBasis) {
      principal = lastNetWorth
      hasBasis = true
    }
    out.push({
      date,
      principal,
      gains: lastNetWorth - principal,
      netWorth: lastNetWorth,
    })
  }
  return out
}

/**
 * Attribute each flow to the first calendar date on or after its own date.
 * Flows dated before the calendar's first date are attached to the first date;
 * flows after the last date are dropped (nothing to attribute them to).
 */
export function bucketFlowsToCalendar(
  dates: string[],
  flows: { date: string; amount: number }[],
): Map<string, number> {
  const out = new Map<string, number>()
  if (dates.length === 0) return out

  for (const f of flows) {
    // First date >= f.date (dates is ascending).
    let target = dates.find((d) => d >= f.date)
    if (target === undefined) {
      if (f.date > dates[dates.length - 1]) continue
      target = dates[0]
    }
    out.set(target, (out.get(target) ?? 0) + f.amount)
  }
  return out
}

export interface CashFlowLike {
  date: string
  amount: number
}

/**
 * True when a net-worth step contains no external flow, so the whole change is
 * a real gain or loss. Used to explain a jump in the log.
 */
export function isFlowDay(date: string, flows: CashFlowLike[]): boolean {
  return flows.some((f) => f.date === date)
}

/** Net deposits over a range, for a summary line. */
export function netDeposits(flows: CashFlowLike[], from?: string, to?: string): number {
  return flows
    .filter((f) => (from === undefined || f.date >= from) && (to === undefined || f.date <= to))
    .reduce((s, f) => s + f.amount, 0)
}

export interface TwrPoint {
  date: string
  /** Cumulative time-weighted return, starting at 0. */
  twr: number
}

/**
 * Cumulative time-weighted return from a net-worth series and cash flows.
 *
 * Each step's return removes the day's external flow from the change, so a
 * deposit or withdrawal does not register as performance. This is the line the
 * curve should show; the raw net-worth line is kept only as a reference.
 */
export function twrSeries(
  dates: string[],
  netWorth: (number | null)[],
  flows: CashFlowLike[],
): TwrPoint[] {
  // Attribute flows on weekends/holidays to the next calendar date.
  const flowByDate = bucketFlowsToCalendar(dates, flows)

  const out: TwrPoint[] = []
  let prev: number | null = null
  let growth = 1
  let pendingFlow = 0

  for (let i = 0; i < dates.length; i++) {
    const date = dates[i]
    pendingFlow += flowByDate.get(date) ?? 0
    const nw = netWorth[i]
    if (nw === null || !Number.isFinite(nw)) continue

    if (prev === null) {
      out.push({ date, twr: 0 })
      prev = nw
      pendingFlow = 0
      continue
    }
    if (prev > 0) {
      const step = (nw - prev - pendingFlow) / prev
      growth *= 1 + step
    }
    out.push({ date, twr: growth - 1 })
    prev = nw
    pendingFlow = 0
  }
  return out
}

/**
 * Rebase a benchmark onto the same dates as a TWR series, so the two lines are
 * comparable: both start at 0 at the first date present in `twr`.
 */
export function benchmarkTwrAligned(
  twr: TwrPoint[],
  benchmark: (number | null)[],
  dates: string[],
): { date: string; twr: number | null; benchmark: number | null }[] {
  const indexOf = new Map(dates.map((d, i) => [d, i]))
  const firstIdx = twr.length > 0 ? indexOf.get(twr[0].date) : undefined
  if (firstIdx === undefined) return []

  let base: number | null = null
  for (let i = firstIdx; i < dates.length; i++) {
    const v = benchmark[i]
    if (v !== null && Number.isFinite(v) && v > 0) {
      base = v
      break
    }
  }
  if (base === null) return twr.map((p) => ({ date: p.date, twr: p.twr, benchmark: null }))

  return twr.map((p) => {
    const idx = indexOf.get(p.date)
    const b = idx === undefined ? null : benchmark[idx]
    return {
      date: p.date,
      twr: p.twr,
      benchmark: b === null || !Number.isFinite(b) ? null : b / base - 1,
    }
  })
}

/** Convenience: map a per-account series to `MoneyPoint[]` for flow math. */
export function toMoneyPoints(dates: string[], values: (number | null)[]): MoneyPoint[] {
  const out: MoneyPoint[] = []
  for (let i = 0; i < dates.length; i++) {
    const v = values[i]
    if (v !== null && Number.isFinite(v)) out.push({ date: dates[i], value: v })
  }
  return out
}

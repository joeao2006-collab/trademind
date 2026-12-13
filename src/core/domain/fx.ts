import type { CashFlow, MoneyPoint } from './types'

export interface FxPoint {
  date: string
  /** Units of quote currency per 1 base currency, e.g. USD/CNY = 7.1. */
  rate: number
}

export interface MergedPoint {
  date: string
  /** Merged value expressed in the display currency. */
  value: number
}

/**
 * Merge two account series into one display series.
 *
 * `rateFor` maps a date to the applicable FX rate (the most recent rate on or
 * before that date). The US series is multiplied by the rate; the CN series is
 * added as-is. This is display-only: no stored value ever crosses currencies,
 * and per-account analytics never call this.
 */
export function mergeAccounts(
  cn: MoneyPoint[],
  us: MoneyPoint[],
  fx: FxPoint[],
): MergedPoint[] {
  const rates = [...fx].sort((a, b) => a.date.localeCompare(b.date))
  const cnByDate = new Map(cn.map((p) => [p.date, p.value]))
  const usByDate = new Map(us.map((p) => [p.date, p.value]))
  const allDates = [...new Set([...cnByDate.keys(), ...usByDate.keys()])].sort()

  const out: MergedPoint[] = []
  let lastCn: number | null = null
  let lastUs: number | null = null
  let rateIndex = 0
  let currentRate: number | null = null

  for (const date of allDates) {
    while (rateIndex < rates.length && rates[rateIndex].date <= date) {
      currentRate = rates[rateIndex].rate
      rateIndex++
    }
    const c = cnByDate.get(date)
    const u = usByDate.get(date)
    if (c !== undefined) lastCn = c
    if (u !== undefined) lastUs = u
    if (lastCn === null && lastUs === null) continue
    const value = (lastCn ?? 0) + (lastUs ?? 0) * (currentRate ?? 1)
    out.push({ date, value })
  }

  return out
}

/** Sum cash flows by date across accounts (each account's own currency). */
export function sumFlowsByDate(flows: CashFlow[]): CashFlow[] {
  const map = new Map<string, number>()
  for (const f of flows) map.set(f.date, (map.get(f.date) ?? 0) + f.amount)
  return [...map.entries()].map(([date, amount]) => ({ date, amount })).sort((a, b) => a.date.localeCompare(b.date))
}

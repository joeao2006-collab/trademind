import type { DayColor, GateCheck, Market, Rule } from '../domain/types'

/**
 * Persisted row shapes. These mirror `DATA_MODEL.md` but flatten embedded
 * arrays where Dexie indexes them (e.g. `marketsOpen` is kept as an array but
 * not indexed; `tags` is multi-entry indexed).
 */

export interface ProfileRow {
  id: 'default'
  displayName: string | null
  displayCurrency: 'CNY'
  inceptionDate: string
  dayBoundaryHour: number
  locale: 'zh-Hant' | 'en'
  weekStartsOn: 0 | 1
}

export interface AccountRow {
  id: string
  name: string
  market: Market
  currency: 'CNY' | 'USD'
  initialCapital: number
  active: boolean
}

export interface RuleRow extends Rule {
  createdAt: string
}

export interface DayRow {
  date: string
  isTradingDay: boolean
  marketsOpen: Market[]
  status: 'preTracking' | 'missing' | 'recorded' | 'nonTrading'
  autoColor: DayColor | null
  finalColor: DayColor | null
  overridden: boolean
  overrideReason: string | null
  directColor: DayColor | null
  unexplained: boolean
  lockedAt: string | null
  lateEntry: boolean
  backfilled: boolean
  note: string | null
  reflection: string | null
  updatedAt: string
}

export interface EventRow {
  id: string
  date: string
  market: Market
  kind: 'yellow' | 'red'
  severity: number | null
  tags: string[]
  description: string | null
  plannedIntent: string | null
  gateResults: { ruleId: string; value: number | boolean; passed: boolean }[] | null
  createdAt: string
}

export interface TagRow {
  id: string
  label: { zhHant: string; en: string }
  color: string | null
  builtin: boolean
}

export interface NetWorthRow {
  accountId: string
  date: string
  value: number
  source: 'manual' | 'import'
  backfilled: boolean
  updatedAt: string
}

export interface FxRateRow {
  date: string
  pair: 'USDCNY'
  rate: number
  updatedAt: string
}

export interface CashFlowRow {
  id: string
  accountId: string
  date: string
  amount: number
  note: string | null
}

export interface HoldingsSnapshotRow {
  accountId: string
  weekStart: string
  items: { name: string; weightPct: number }[]
  cashPct: number | null
  note: string | null
  updatedAt: string
}

export interface BenchmarkRow {
  id: string
  name: string
  currency: string
  market: Market
  primaryFor: Market | null
}

export interface BenchmarkValueRow {
  benchmarkId: string
  date: string
  close: number
  changePct: number | null
}

export interface MarketCalendarRow {
  date: string
  isTradingDay: boolean
  market: Market
}

export interface AppMetaRow {
  key: string
  value: unknown
}

/** Convenience: the shape of a gate rule for template seeding. */
export type { GateCheck }

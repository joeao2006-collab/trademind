import type { DayColor, GateCheck, Market, Rule } from '../domain/types'

/**
 * Persisted row shapes (schema v2 — per-market model).
 *
 * Source-of-truth data only. Trading-day status, colors, streaks, and merged
 * series are derived on read and never stored.
 */

export interface ProfileRow {
  id: 'default'
  displayName: string | null
  displayCurrency: 'CNY'
  inceptionDate: string
  locale: 'zh-Hant' | 'en'
  weekStartsOn: 0 | 1
  /** Hours after a market close beyond which a record counts as backfilled. */
  backfillGraceHours: number
  /** Hours after a market close beyond which the record is frozen. */
  freezeAfterHours: number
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

/** One row per market-day. `[market + date]` is the key. */
export interface MarketDayRow {
  market: Market
  /** The exchange trading date. */
  date: string
  answered: boolean
  state: 'flat' | 'holding' | null
  autoColor: DayColor | null
  finalColor: DayColor | null
  overridden: boolean
  overrideReason: string | null
  directColor: DayColor | null
  unexplained: boolean
  /** Immutable marker of the first submission (the analysis record). */
  firstSubmittedAt: string | null
  revisionCount: number
  backfilled: boolean
  frozenAt: string | null
  note: string | null
  reflection: string | null
  submitDurationMs: number | null
  updatedAt: string
}

/** Append-only edit history. Never destructive. */
export interface RevisionRow {
  id: string
  market: Market
  date: string
  at: string
  before: Record<string, unknown>
  after: Record<string, unknown>
  reason: string | null
}

export interface EventRow {
  id: string
  market: Market
  date: string
  kind: 'yellow' | 'red'
  /** System reason; never mixed with user tags. */
  reasonCode: string | null
  ruleId: string | null
  severity: number | null
  /** User tags only. */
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
  transferGroupId: string | null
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
  /** Price vs total-return index; declared because it biases excess return. */
  kind: 'price' | 'totalReturn'
}

export interface BenchmarkValueRow {
  benchmarkId: string
  date: string
  close: number
  changePct: number | null
}

export interface AppMetaRow {
  key: string
  value: unknown
}

export type { GateCheck }

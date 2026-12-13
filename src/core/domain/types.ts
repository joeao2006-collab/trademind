/**
 * Core domain types. Framework-free: no React, no Dexie, no browser APIs.
 * These types are the contract between the UI, the persistence layer, and
 * every pure function in this folder.
 */

export type Market = 'CN' | 'US'

/** A day can be colored by conduct, or be in a neutral/non-recorded state. */
export type DayColor = 'green' | 'yellow' | 'red'

export type DayState =
  | DayColor
  | 'missing' // trading day, session closed, no record: a real miss
  | 'pending' // session has not closed yet (or a future date): neutral
  | 'nonTrading' // no tracked market open: neutral
  | 'preTracking' // before inceptionDate: neutral, excluded

export type EventKind = 'yellow' | 'red'

/** How a gate is evaluated. Numeric gates are app-judged from entered values. */
export type GateCheck =
  | { kind: 'numeric'; metric: string; op: '>' | '>=' | '<' | '<='; threshold: number }
  | { kind: 'flag'; expected: boolean }

export interface Rule {
  id: string
  /** User-facing label. i18n key or free text. */
  text: string
  order: number
  active: boolean
  type: 'gate' | 'continuous'
  /** Gates only. `any` means asked for every market. */
  market: Market | 'any'
  /**
   * Continuous only: which position state the constraint applies to.
   * A `holding` constraint is not asked on a flat day (a flat day cannot
   * breach a stop-loss). Defaults to `always`.
   */
  when?: 'holding' | 'flat' | 'always'
  /** Gates only. Continuous constraints have no check. */
  check?: GateCheck
  templateId?: string
}

export interface GateResult {
  ruleId: string
  value: number | boolean
  passed: boolean
}

export interface TradingEvent {
  id: string
  date: string
  market: Market
  kind: EventKind
  /** 1–5, or null when the event is unexplained/empty. */
  severity: number | null
  tags: string[]
  description: string | null
  plannedIntent?: string | null
  /** Snapshot of gate evaluation at trade time, so later rule edits don't rewrite history. */
  gateResults?: GateResult[]
}

export interface DayRecord {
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

export interface MoneyPoint {
  date: string
  /** Integer minor units, in the owning account's currency. */
  value: number
}

export interface CashFlow {
  date: string
  /** Integer minor units; positive = deposit, negative = withdrawal. */
  amount: number
}

export interface BenchmarkPoint {
  date: string
  close: number
}

export interface AlignedPoint {
  date: string
  account: number
  benchmark: number
}

export interface BucketStats {
  n: number
  /** Effective independent sample size for overlapping windows (≈ n / h). */
  nEff: number
  /** Null when n is below the minimum; only the count is then shown. */
  mean: number | null
  median: number | null
  suppressed: boolean
}

export type ColorBuckets = Partial<Record<DayColor, BucketStats>>

import Dexie, { type Table } from 'dexie'
import type {
  AccountRow,
  AppMetaRow,
  BenchmarkRow,
  BenchmarkValueRow,
  CashFlowRow,
  DayRow,
  EventRow,
  FxRateRow,
  HoldingsSnapshotRow,
  MarketCalendarRow,
  NetWorthRow,
  ProfileRow,
  RuleRow,
  TagRow,
} from './schema'

export const SCHEMA_VERSION = 1

/**
 * Dexie database. One version block per schema version; never edit an existing
 * block — add a new `version(n+1).stores(...).upgrade(...)` instead.
 */
export class TradeMindDB extends Dexie {
  profile!: Table<ProfileRow, string>
  accounts!: Table<AccountRow, string>
  rules!: Table<RuleRow, string>
  days!: Table<DayRow, string>
  events!: Table<EventRow, string>
  tags!: Table<TagRow, string>
  netWorthEntries!: Table<NetWorthRow, [string, string]>
  fxRates!: Table<FxRateRow, string>
  cashFlows!: Table<CashFlowRow, string>
  holdingsSnapshots!: Table<HoldingsSnapshotRow, [string, string]>
  benchmarks!: Table<BenchmarkRow, string>
  benchmarkValues!: Table<BenchmarkValueRow, [string, string]>
  marketCalendar!: Table<MarketCalendarRow, string>
  appMeta!: Table<AppMetaRow, string>

  constructor(name = 'trademind') {
    super(name)
    this.version(1).stores({
      profile: 'id',
      accounts: 'id, market',
      rules: 'id, order, active',
      days: 'date, status, finalColor, isTradingDay',
      events: 'id, date, market, kind, *tags',
      tags: 'id, builtin',
      netWorthEntries: '[accountId+date], accountId, date, source',
      fxRates: 'date, pair',
      cashFlows: 'id, accountId, date',
      holdingsSnapshots: '[accountId+weekStart], accountId, weekStart',
      benchmarks: 'id, market',
      benchmarkValues: '[benchmarkId+date], benchmarkId, date',
      marketCalendar: '[date+market], date, isTradingDay',
      appMeta: 'key',
    })
  }
}

export const db = new TradeMindDB()

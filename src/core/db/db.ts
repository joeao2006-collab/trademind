import Dexie, { type Table } from 'dexie'
import type {
  AccountRow,
  AppMetaRow,
  BenchmarkRow,
  BenchmarkValueRow,
  CashFlowRow,
  EventRow,
  FxRateRow,
  HoldingsSnapshotRow,
  MarketDayRow,
  NetWorthRow,
  ProfileRow,
  RevisionRow,
  RuleRow,
  TagRow,
} from './schema'
import { migrateV1toV2 } from './migrations'

export const SCHEMA_VERSION = 2

/**
 * Dexie database. One version block per schema version; never edit an existing
 * block — add a new `version(n+1).stores(...).upgrade(...)` instead.
 */
export class TradeMindDB extends Dexie {
  profile!: Table<ProfileRow, string>
  accounts!: Table<AccountRow, string>
  rules!: Table<RuleRow, string>
  marketDays!: Table<MarketDayRow, [string, string]>
  revisions!: Table<RevisionRow, string>
  events!: Table<EventRow, string>
  tags!: Table<TagRow, string>
  netWorthEntries!: Table<NetWorthRow, [string, string]>
  fxRates!: Table<FxRateRow, string>
  cashFlows!: Table<CashFlowRow, string>
  holdingsSnapshots!: Table<HoldingsSnapshotRow, [string, string]>
  benchmarks!: Table<BenchmarkRow, string>
  benchmarkValues!: Table<BenchmarkValueRow, [string, string]>
  appMeta!: Table<AppMetaRow, string>

  constructor(name = 'trademind') {
    super(name)

    // v1: single-day model (kept so existing installs can upgrade).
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

    // v2: per-market model. `days` → `marketDays [market+date]`, add revisions,
    // drop derived `marketCalendar` and `days.status`.
    this.version(2)
      .stores({
        profile: 'id',
        accounts: 'id, market',
        rules: 'id, order, active',
        marketDays: '[market+date], market, date, finalColor',
        revisions: 'id, [market+date], at',
        events: 'id, [market+date], market, date, kind, *tags, reasonCode',
        tags: 'id, builtin',
        netWorthEntries: '[accountId+date], accountId, date, source',
        fxRates: 'date, pair',
        cashFlows: 'id, accountId, date, transferGroupId',
        holdingsSnapshots: '[accountId+weekStart], accountId, weekStart',
        benchmarks: 'id, market',
        benchmarkValues: '[benchmarkId+date], benchmarkId, date',
        marketCalendar: null,
        days: null,
        appMeta: 'key',
      })
      .upgrade((tx) => migrateV1toV2(tx))
  }
}

export const db = new TradeMindDB()

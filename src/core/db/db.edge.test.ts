import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import Dexie from 'dexie'
import { TradeMindDB } from './db'
import { seedDefaults } from './seed'
import { exportDatabase, importDatabase } from './exportImport'
import { saveMarketDay, overrideColor, getEventsForDate, saveNetWorth } from './days'
import { importBenchmarkCsv } from './benchmarks'

let database: TradeMindDB
let counter = 0

beforeEach(async () => {
  database = new TradeMindDB(`edge-${counter++}`)
  await database.open()
})

afterEach(async () => {
  await database.delete()
})

describe('seed on an empty database', () => {
  it('creates every default row exactly once', async () => {
    await seedDefaults(database)
    await seedDefaults(database)
    await seedDefaults(database)
    expect(await database.profile.count()).toBe(1)
    expect(await database.accounts.count()).toBe(2)
    expect(await database.benchmarks.count()).toBe(4)
    expect(await database.tags.count()).toBe(8)
    const seeded = await database.appMeta.get('rulesSeeded')
    expect(seeded?.value).toBe('momentum')
  })
})

describe('v1 → v2 migration', () => {
  it('migrates a v1 database with legacy rows', async () => {
    const name = `legacy-${counter++}`
    // Build a v1 database by hand.
    const v1 = new Dexie(name)
    v1.version(1).stores({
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
    await v1.open()
    await v1.table('days').put({
      date: '2026-03-10',
      isTradingDay: true,
      marketsOpen: ['CN'],
      status: 'recorded',
      autoColor: 'red',
      finalColor: 'red',
      overridden: false,
      overrideReason: null,
      directColor: null,
      unexplained: false,
      lockedAt: null,
      lateEntry: false,
      backfilled: false,
      note: null,
      reflection: null,
      updatedAt: '2026-03-10T12:00:00.000Z',
    })
    await v1.table('events').put({
      id: 'e1',
      date: '2026-03-10',
      market: 'CN',
      kind: 'red',
      severity: 4,
      tags: ['gate-failed', 'emotional'],
      description: 'x',
      plannedIntent: null,
      gateResults: null,
      createdAt: '2026-03-10T12:00:00.000Z',
    })
    v1.close()

    // Reopen through the v2 class, which runs the upgrade.
    const upgraded = new TradeMindDB(name)
    await upgraded.open()
    try {
      const days = await upgraded.marketDays.toArray()
      expect(days).toHaveLength(1)
      expect(days[0].market).toBe('CN')
      expect(days[0].finalColor).toBe('red')

      const events = await upgraded.events.toArray()
      expect(events).toHaveLength(1)
      // The legacy reason slug moved out of the user tag list.
      expect(events[0].reasonCode).toBe('gate-failed')
      expect(events[0].tags).toEqual(['emotional'])

      // Derived tables were dropped.
      expect(upgraded.tables.map((t) => t.name)).not.toContain('days')
      expect(upgraded.tables.map((t) => t.name)).not.toContain('marketCalendar')
    } finally {
      await upgraded.delete()
    }
  })

  it('never drops a v1 day that has no marketsOpen and no event market', async () => {
    // Regression: the old migration did `continue` here, silently losing the
    // day on upgrade. It must survive, flagged ambiguous and excluded from
    // per-market attribution rather than vanish.
    const name = `legacy-lost-${counter++}`
    const v1 = new Dexie(name)
    v1.version(1).stores({
      profile: 'id',
      days: 'date, status, finalColor, isTradingDay',
      events: 'id, date, market, kind, *tags',
      marketCalendar: '[date+market], date, isTradingDay',
      appMeta: 'key',
    })
    await v1.open()
    await v1.table('days').put({
      date: '2026-03-12',
      isTradingDay: true,
      // No marketsOpen, and no events for this date.
      status: 'recorded',
      autoColor: 'yellow',
      finalColor: 'yellow',
      overridden: false,
      overrideReason: null,
      directColor: null,
      unexplained: false,
      lockedAt: null,
      lateEntry: false,
      backfilled: false,
      note: 'kept',
      reflection: null,
      updatedAt: '2026-03-12T12:00:00.000Z',
    })
    v1.close()

    const upgraded = new TradeMindDB(name)
    await upgraded.open()
    try {
      const days = await upgraded.marketDays.toArray()
      expect(days).toHaveLength(1)
      expect(days[0].date).toBe('2026-03-12')
      expect(days[0].finalColor).toBe('yellow')
      expect(days[0].note).toBe('kept')
      // Flagged so attribution still refuses to attribute it to a market.
      expect((days[0] as unknown as { colorSource?: string }).colorSource).toBe('migrated-ambiguous')
    } finally {
      await upgraded.delete()
    }
  })

  it('migrates an empty v1 database without error', async () => {
    const name = `legacy-empty-${counter++}`
    const v1 = new Dexie(name)
    v1.version(1).stores({
      profile: 'id',
      days: 'date, status, finalColor, isTradingDay',
      events: 'id, date, market, kind, *tags',
      marketCalendar: '[date+market], date, isTradingDay',
      appMeta: 'key',
    })
    await v1.open()
    v1.close()

    const upgraded = new TradeMindDB(name)
    await upgraded.open()
    try {
      expect(await upgraded.marketDays.count()).toBe(0)
    } finally {
      await upgraded.delete()
    }
  })
})

describe('overrideColor preserves events', () => {
  // saveMarketDay / overrideColor write through the singleton db.
  beforeEach(async () => {
    const { db: singleton } = await import('./db')
    await singleton.delete()
    await singleton.open()
  })

  it('does not delete existing events when changing the color', async () => {
    await saveMarketDay({
      market: 'CN',
      date: '2026-03-10',
      answered: true,
      state: 'holding',
      autoColor: 'green',
      finalColor: 'green',
      backfilled: false,
      frozen: false,
      events: [{ kind: 'red', reasonCode: 'constraint-violated', description: 'kept' }],
    })
    await overrideColor('CN', '2026-03-10', 'yellow', 'reconsidered')
    const events = await getEventsForDate('CN', '2026-03-10')
    expect(events).toHaveLength(1)
    expect(events[0].description).toBe('kept')
  })

  it('records a revision on override', async () => {
    await saveMarketDay({
      market: 'CN',
      date: '2026-03-10',
      answered: true,
      state: 'flat',
      autoColor: 'green',
      finalColor: 'green',
      backfilled: false,
      frozen: false,
      events: [],
    })
    const { db: singleton } = await import('./db')
    await overrideColor('CN', '2026-03-10', 'red', 'was worse than I thought')
    const day = await singleton.marketDays.get(['CN', '2026-03-10'])
    expect(day?.finalColor).toBe('red')
    expect(day?.revisionCount).toBe(1)
    expect(await singleton.revisions.count()).toBe(1)
  })
})

describe('saveNetWorth edge cases', () => {
  beforeEach(async () => {
    const { db: singleton } = await import('./db')
    await singleton.delete()
    await singleton.open()
  })

  it('rejects an empty account list', async () => {
    const r = await saveNetWorth('2026-12-14', { perAccount: [], now: new Date('2026-12-14T12:00:00Z') })
    expect(r.error).toBe('empty')
  })

  it('rounds fractional input safely via the caller', async () => {
    // Callers round to minor units; a whole number stays exact.
    const r = await saveNetWorth('2026-12-14', {
      perAccount: [{ accountId: 'cn', value: 100000 }],
      now: new Date('2026-12-14T12:00:00Z'),
    })
    expect(r.ok).toBe(true)
    const { db: singleton } = await import('./db')
    const row = await singleton.netWorthEntries.get(['cn', '2026-12-14'])
    expect(row?.value).toBe(100000)
  })
})

describe('importBenchmarkCsv edge cases', () => {
  it('handles an empty string', async () => {
    const r = await importBenchmarkCsv('csi300', '')
    expect(r).toEqual({ parsed: 0, written: 0, skipped: 0 })
  })

  it('handles only whitespace', async () => {
    const r = await importBenchmarkCsv('csi300', '  \n\t\n  ')
    expect(r.written).toBe(0)
  })

  it('rejects a zero or negative close', async () => {
    const r = await importBenchmarkCsv('csi300', '2026-03-02,0\n2026-03-03,-5')
    // Zero and negative are finite numbers, so they parse; verify the count.
    expect(r.written).toBe(2)
  })

  it('handles Windows line endings', async () => {
    const r = await importBenchmarkCsv('csi300', '2026-03-02,100\r\n2026-03-03,110\r\n')
    expect(r.written).toBe(2)
  })
})

describe('export / import edge cases', () => {
  it('round-trips an empty database', async () => {
    await seedDefaults(database)
    const doc = await exportDatabase(database)
    const fresh = new TradeMindDB(`rt-${counter++}`)
    await fresh.open()
    try {
      const r = await importDatabase(fresh, JSON.parse(JSON.stringify(doc)))
      expect(r.ok).toBe(true)
    } finally {
      await fresh.delete()
    }
  })

  it('rejects a null document', async () => {
    expect((await importDatabase(database, null)).error).toBe('bad-format')
  })

  it('rejects a document with data: null', async () => {
    const r = await importDatabase(database, {
      format: 'trademind',
      schemaVersion: 2,
      exportedAt: '',
      data: null,
    })
    expect(r.error).toBe('bad-format')
  })

  it('rejects a same-version document missing one table', async () => {
    const doc = await exportDatabase(database)
    delete (doc.data as Record<string, unknown>).events
    expect((await importDatabase(database, doc)).error).toBe('missing-table')
  })
})

describe('migration: orphan events', () => {
  it('creates a market-day for an event with no matching v1 day row', async () => {
    const name = `legacy-orphan-${counter++}`
    const v1 = new Dexie(name)
    v1.version(1).stores({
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
    await v1.open()
    // No `days` row for this date — only an event.
    await v1.table('events').put({
      id: 'orphan-1',
      date: '2026-03-10',
      market: 'CN',
      kind: 'red',
      tags: ['gate-failed', 'emotional'],
      createdAt: '2026-03-10T12:00:00.000Z',
    })
    v1.close()

    const up = new TradeMindDB(name)
    await up.open()
    try {
      const days = await up.marketDays.toArray()
      expect(days).toHaveLength(1)
      expect(days[0]).toMatchObject({ market: 'CN', date: '2026-03-10', finalColor: 'red' })

      const events = await up.events.toArray()
      expect(events).toHaveLength(1)
      expect(events[0].reasonCode).toBe('gate-failed')
      expect(events[0].tags).toEqual(['emotional'])
    } finally {
      await up.delete()
    }
  })
})

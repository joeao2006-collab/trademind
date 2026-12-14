import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { TradeMindDB } from './db'
import { seedDefaults, RULE_TEMPLATES } from './seed'
import { exportDatabase, importDatabase } from './exportImport'

let database: TradeMindDB
let counter = 0

beforeEach(async () => {
  database = new TradeMindDB(`test-${counter++}`)
  await database.open()
})

afterEach(async () => {
  await database.delete()
})

describe('seedDefaults', () => {
  it('creates the profile, accounts, benchmarks, tags, and template rules', async () => {
    await seedDefaults(database)
    expect(await database.profile.get('default')).toBeDefined()
    expect(await database.accounts.count()).toBe(2)
    expect(await database.benchmarks.count()).toBe(4)
    expect(await database.tags.count()).toBe(8)
    expect(await database.rules.count()).toBe(RULE_TEMPLATES.momentum.rules.length)
  })

  it('is idempotent', async () => {
    await seedDefaults(database)
    const first = await database.rules.count()
    await seedDefaults(database)
    expect(await database.rules.count()).toBe(first)
  })

  it('seeds a different template when asked', async () => {
    await seedDefaults(database, 'index-etf')
    expect(await database.rules.count()).toBe(RULE_TEMPLATES['index-etf'].rules.length)
  })

  it('assigns each momentum gate a market scope', async () => {
    await seedDefaults(database)
    const rules = await database.rules.toArray()
    expect(rules.every((r) => r.market === 'US' || r.market === 'any')).toBe(true)
    expect(rules.find((r) => r.text.includes('VIX'))?.market).toBe('US')
  })
})

describe('persistence', () => {
  it('round-trips a market-day row under [market+date]', async () => {
    await seedDefaults(database)
    await database.marketDays.put({
      market: 'CN',
      date: '2026-03-10',
      answered: true,
      state: 'holding',
      autoColor: 'green',
      finalColor: 'yellow',
      overridden: true,
      overrideReason: 'felt uneasy',
      directColor: null,
      unexplained: false,
      firstSubmittedAt: new Date().toISOString(),
      revisionCount: 0,
      backfilled: false,
      frozenAt: null,
      note: null,
      reflection: null,
      submitDurationMs: null,
      updatedAt: new Date().toISOString(),
    })
    const day = await database.marketDays.get(['CN', '2026-03-10'])
    expect(day?.finalColor).toBe('yellow')
    // A different market on the same date is a separate row.
    expect(await database.marketDays.get(['US', '2026-03-10'])).toBeUndefined()
  })

  it('stores per-account net worth under a composite key', async () => {
    await database.netWorthEntries.put({
      accountId: 'cn',
      date: '2026-03-10',
      value: 100_000,
      source: 'manual',
      backfilled: false,
      updatedAt: new Date().toISOString(),
    })
    expect(await database.netWorthEntries.get(['cn', '2026-03-10'])).toBeDefined()
    expect(await database.netWorthEntries.get(['us', '2026-03-10'])).toBeUndefined()
  })

  it('supports multi-entry tag queries on events', async () => {
    await database.events.put({
      id: 'e1',
      date: '2026-03-10',
      market: 'US',
      kind: 'red',
      reasonCode: 'gate-failed',
      ruleId: 'vix',
      severity: 4,
      tags: ['chase-high', 'emotional'],
      description: 'bought the top',
      plannedIntent: null,
      gateResults: null,
      createdAt: new Date().toISOString(),
    })
    const found = await database.events.where('tags').anyOf(['chase-high']).toArray()
    expect(found).toHaveLength(1)
  })
})

describe('export / import', () => {
  it('round-trips losslessly', async () => {
    await seedDefaults(database)
    const doc = await exportDatabase(database)
    expect(doc.format).toBe('trademind')

    const fresh = new TradeMindDB(`test-${counter++}`)
    await fresh.open()
    try {
      const result = await importDatabase(fresh, JSON.parse(JSON.stringify(doc)))
      expect(result.ok).toBe(true)
      expect(await fresh.rules.count()).toBe(await database.rules.count())
      expect(await fresh.tags.count()).toBe(8)
      expect(await fresh.benchmarks.count()).toBe(4)
    } finally {
      await fresh.delete()
    }
  })

  it('rejects a malformed document', async () => {
    expect((await importDatabase(database, { nope: true })).error).toBe('bad-format')
  })

  it('rejects a future schema version', async () => {
    const result = await importDatabase(database, {
      format: 'trademind',
      schemaVersion: 999,
      exportedAt: '',
      data: {},
    })
    expect(result.error).toBe('bad-version')
  })

  it('rejects a document missing tables', async () => {
    const result = await importDatabase(database, {
      format: 'trademind',
      schemaVersion: 2,
      exportedAt: '',
      data: { profile: [] },
    })
    expect(result.error).toBe('missing-table')
  })

  it('excludes derived tables from the export', async () => {
    await seedDefaults(database)
    const doc = await exportDatabase(database)
    expect('marketCalendar' in doc.data).toBe(false)
    expect('days' in doc.data).toBe(false)
    expect('marketDays' in doc.data).toBe(true)
  })
})

describe('per-market isolation', () => {
  // saveMarketDay writes through the singleton, so point the assertions there.
  beforeEach(async () => {
    const { db: singleton } = await import('./db')
    await singleton.delete()
    await singleton.open()
  })

  it('saving one market never deletes the other market events', async () => {
    const { saveMarketDay } = await import('./days')
    const { db: singleton } = await import('./db')
    await saveMarketDay({
      market: 'CN', date: '2026-03-10', answered: true, state: 'flat',
      autoColor: 'red', finalColor: 'red', backfilled: false, frozen: false,
      events: [{ kind: 'red', reasonCode: 'constraint-violated' }],
    })
    await saveMarketDay({
      market: 'US', date: '2026-03-10', answered: true, state: 'holding',
      autoColor: 'yellow', finalColor: 'yellow', backfilled: false, frozen: false,
      events: [{ kind: 'yellow', reasonCode: 'urge-held' }],
    })
    const cn = await singleton.events.where('[market+date]').equals(['CN', '2026-03-10']).toArray()
    const us = await singleton.events.where('[market+date]').equals(['US', '2026-03-10']).toArray()
    expect(cn).toHaveLength(1)
    expect(us).toHaveLength(1)
  })

  it('records the first submission duration and never overwrites it on edit', async () => {
    const { saveMarketDay } = await import('./days')
    const { db: singleton } = await import('./db')
    await saveMarketDay({
      market: 'CN', date: '2026-03-12', answered: true, state: 'flat',
      autoColor: 'green', finalColor: 'green', backfilled: false, frozen: false,
      submitDurationMs: 42_000, events: [],
    })
    const first = await singleton.marketDays.get(['CN', '2026-03-12'])
    expect(first?.submitDurationMs).toBe(42_000)

    // A later edit passes a different duration; the first submission's must win.
    await saveMarketDay({
      market: 'CN', date: '2026-03-12', answered: true, state: 'holding',
      autoColor: 'red', finalColor: 'red', backfilled: false, frozen: false,
      submitDurationMs: 5_000, events: [{ kind: 'red', reasonCode: 'constraint-violated' }],
    })
    const edited = await singleton.marketDays.get(['CN', '2026-03-12'])
    expect(edited?.submitDurationMs).toBe(42_000)
    expect(edited?.revisionCount).toBe(1)
  })

  it('gives every event a unique id, even at the same index', async () => {
    const { saveMarketDay } = await import('./days')
    const { db: singleton } = await import('./db')
    await saveMarketDay({
      market: 'CN', date: '2026-03-11', answered: true, state: 'flat',
      autoColor: 'red', finalColor: 'red', backfilled: false, frozen: false,
      events: [{ kind: 'red', reasonCode: 'constraint-violated' }],
    })
    await saveMarketDay({
      market: 'US', date: '2026-03-11', answered: true, state: 'flat',
      autoColor: 'red', finalColor: 'red', backfilled: false, frozen: false,
      events: [{ kind: 'red', reasonCode: 'constraint-violated' }],
    })
    const all = await singleton.events.where('date').equals('2026-03-11').toArray()
    expect(all).toHaveLength(2)
    expect(new Set(all.map((e) => e.id)).size).toBe(2)
  })
})

describe('backup round-trip with real records', () => {
  it('preserves market days, events and revisions through export/import', async () => {
    const { saveMarketDay } = await import('./days')
    const { db: singleton } = await import('./db')
    await singleton.delete()
    await singleton.open()
    await seedDefaults(singleton)

    await saveMarketDay({
      market: 'CN', date: '2026-03-10', answered: true, state: 'flat',
      autoColor: 'green', finalColor: 'green', backfilled: false, frozen: false, events: [],
    })
    // A revision: re-save the same day.
    await saveMarketDay({
      market: 'CN', date: '2026-03-10', answered: true, state: 'holding',
      autoColor: 'red', finalColor: 'red', backfilled: false, frozen: false,
      events: [{ kind: 'red', reasonCode: 'constraint-violated' }],
    })

    const doc = await exportDatabase(singleton)
    const fresh = new TradeMindDB(`roundtrip-${counter++}`)
    await fresh.open()
    try {
      const res = await importDatabase(fresh, JSON.parse(JSON.stringify(doc)))
      expect(res.ok).toBe(true)
      expect(await fresh.marketDays.count()).toBe(1)
      expect(await fresh.events.count()).toBe(1)
      expect(await fresh.revisions.count()).toBe(1)
      const day = await fresh.marketDays.get(['CN', '2026-03-10'])
      expect(day?.finalColor).toBe('red')
      expect(day?.revisionCount).toBe(1)
      expect(day?.firstSubmittedAt).not.toBeNull()
    } finally {
      await fresh.delete()
    }
  })
})

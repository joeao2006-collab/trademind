import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { seedDefaults } from './seed'
import { getNetWorthOnDate, saveNetWorth } from './days'

beforeEach(async () => {
  await db.delete()
  await db.open()
  await seedDefaults(db)
})

describe('getNetWorthOnDate', () => {
  it('returns the value recorded on that day', async () => {
    await saveNetWorth('2026-03-02', { perAccount: [{ accountId: 'cn', value: 100000 }], backfilled: false })
    const r = await getNetWorthOnDate('cn', '2026-03-02')
    expect(r).toMatchObject({ value: 100000, carried: false, asOf: '2026-03-02' })
  })

  it('carries the previous value forward on a day with no record', async () => {
    await saveNetWorth('2026-03-01', { perAccount: [{ accountId: 'cn', value: 95000 }], backfilled: false })
    await saveNetWorth('2026-03-02', { perAccount: [{ accountId: 'cn', value: 100000 }], backfilled: false })
    const r = await getNetWorthOnDate('cn', '2026-03-05')
    expect(r).toMatchObject({ value: 100000, carried: true, asOf: '2026-03-02' })
  })

  it('reports the change from the previous recorded value', async () => {
    await saveNetWorth('2026-03-01', { perAccount: [{ accountId: 'cn', value: 95000 }], backfilled: false })
    await saveNetWorth('2026-03-02', { perAccount: [{ accountId: 'cn', value: 100000 }], backfilled: false })
    const r = await getNetWorthOnDate('cn', '2026-03-02')
    expect(r?.change).toBe(5000)
    expect(r?.changePct).toBeCloseTo(5000 / 95000, 10)
  })

  it('returns null before the first record', async () => {
    await saveNetWorth('2026-03-02', { perAccount: [{ accountId: 'cn', value: 100000 }], backfilled: false })
    expect(await getNetWorthOnDate('cn', '2026-02-01')).toBeNull()
  })

  it('keeps accounts independent', async () => {
    await saveNetWorth('2026-03-01', { perAccount: [{ accountId: 'cn', value: 100000 }], backfilled: false })
    expect(await getNetWorthOnDate('us', '2026-03-01')).toBeNull()
  })
})

describe('saveNetWorth guardrails', () => {
  const now = new Date('2026-12-14T12:00:00Z')

  it('accepts a date up to one year back', async () => {
    const r = await saveNetWorth('2025-12-15', {
      perAccount: [{ accountId: 'cn', value: 100000 }],
      now,
    })
    expect(r).toEqual({ ok: true, written: 1 })
  })

  it('rejects a date older than one year', async () => {
    const r = await saveNetWorth('2025-12-01', {
      perAccount: [{ accountId: 'cn', value: 100000 }],
      now,
    })
    expect(r.ok).toBe(false)
    expect(r.error).toBe('too-old')
  })

  it('rejects a future date', async () => {
    const r = await saveNetWorth('2027-01-01', {
      perAccount: [{ accountId: 'cn', value: 100000 }],
      now,
    })
    expect(r.error).toBe('future-date')
  })

  it('rejects an empty set', async () => {
    const r = await saveNetWorth('2026-12-14', { perAccount: [], now })
    expect(r.error).toBe('empty')
  })

  it('marks a non-today date as backfilled automatically', async () => {
    await saveNetWorth('2026-12-10', {
      perAccount: [{ accountId: 'cn', value: 100000 }],
      now,
    })
    const row = await db.netWorthEntries.get(['cn', '2026-12-10'])
    expect(row?.backfilled).toBe(true)
  })

  it('does not mark today as backfilled', async () => {
    await saveNetWorth('2026-12-14', {
      perAccount: [{ accountId: 'cn', value: 100000 }],
      now,
    })
    const row = await db.netWorthEntries.get(['cn', '2026-12-14'])
    expect(row?.backfilled).toBe(false)
  })

  it('treats a date as today by the app UTC+8 clock, not the device zone', async () => {
    // 16:30 UTC on the 13th is 00:30 on the 14th in UTC+8. The 14th is "today"
    // for the app, so it must not be backfilled.
    const atUtcEvening = new Date('2026-12-13T16:30:00Z')
    await saveNetWorth('2026-12-14', {
      perAccount: [{ accountId: 'cn', value: 100000 }],
      now: atUtcEvening,
    })
    const row = await db.netWorthEntries.get(['cn', '2026-12-14'])
    expect(row?.backfilled).toBe(false)
  })
})

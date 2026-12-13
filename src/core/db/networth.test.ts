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

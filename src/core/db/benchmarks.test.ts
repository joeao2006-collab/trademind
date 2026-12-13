import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { seedDefaults } from './seed'
import { getPrimaryBenchmark, importBenchmarkCsv, setPrimaryBenchmark } from './benchmarks'

beforeEach(async () => {
  await db.delete()
  await db.open()
  await seedDefaults(db)
})

describe('importBenchmarkCsv', () => {
  it('parses date,close rows', async () => {
    const r = await importBenchmarkCsv('csi300', '2026-03-02,3450.1\n2026-03-03,3470.55')
    expect(r.written).toBe(2)
    expect(r.skipped).toBe(0)
    const rows = await db.benchmarkValues.toArray()
    expect(rows).toHaveLength(2)
    expect(rows[0].close).toBe(3450.1)
  })

  it('accepts a header and tabs', async () => {
    const r = await importBenchmarkCsv('csi300', 'date\tclose\n2026-03-02\t100')
    expect(r.written).toBe(1)
    expect(r.skipped).toBe(1)
  })

  it('skips malformed rows', async () => {
    const r = await importBenchmarkCsv('csi300', 'garbage\n2026-13-99,abc\n2026-03-02,100')
    expect(r.written).toBe(1)
    expect(r.skipped).toBe(2)
  })

  it('overwrites a duplicate date', async () => {
    await importBenchmarkCsv('csi300', '2026-03-02,100')
    await importBenchmarkCsv('csi300', '2026-03-02,120')
    const rows = await db.benchmarkValues.toArray()
    expect(rows).toHaveLength(1)
    expect(rows[0].close).toBe(120)
  })

  it('reads the optional change column', async () => {
    await importBenchmarkCsv('csi300', '2026-03-02,100,1.5')
    const rows = await db.benchmarkValues.toArray()
    expect(rows[0].changePct).toBe(1.5)
  })
})

describe('setPrimaryBenchmark', () => {
  it('keeps exactly one primary per market', async () => {
    await setPrimaryBenchmark('CN', 'szse')
    const primary = await getPrimaryBenchmark('CN')
    expect(primary?.id).toBe('szse')
    const csi = await db.benchmarks.get('csi300')
    expect(csi?.primaryFor).toBeNull()
  })

  it('does not affect the other market', async () => {
    await setPrimaryBenchmark('CN', 'szse')
    expect((await getPrimaryBenchmark('US'))?.id).toBe('nasdaq')
  })
})

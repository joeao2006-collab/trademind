import { describe, expect, it } from 'vitest'
import {
  alignedCumulative,
  coverageRatio,
  carryForward,
  cumulativeSeries,
  netWorthChanges,
  monthKey,
  periodReturns,
  weekKey,
  yearKey,
} from './series'

describe('period keys', () => {
  it('builds ISO week keys', () => {
    expect(weekKey('2026-01-01')).toBe('2026-W01')
    expect(weekKey('2026-03-10')).toBe('2026-W11')
  })

  it('builds month and year keys', () => {
    expect(monthKey('2026-03-10')).toBe('2026-03')
    expect(yearKey('2026-03-10')).toBe('2026')
  })
})

describe('periodReturns', () => {
  const dates = ['2026-01-02', '2026-01-30', '2026-02-02', '2026-02-27']
  const values = [100, 110, 121, 121]

  it('collapses months to the last value of each month', () => {
    const r = periodReturns(dates, values, 'month')
    expect(r).toEqual([
      { period: '2026-01', ret: null },
      { period: '2026-02', ret: expect.closeTo(0.1, 10) },
    ])
  })

  it('skips a period with no values', () => {
    const r = periodReturns(
      ['2026-01-02', '2026-03-02'],
      [100, 121],
      'month',
    )
    expect(r.map((p) => p.period)).toEqual(['2026-01', '2026-03'])
    expect(r[1].ret).toBeCloseTo(0.21, 10)
  })

  it('ignores null values', () => {
    const r = periodReturns(['2026-01-02', '2026-01-03'], [100, null], 'month')
    expect(r).toEqual([{ period: '2026-01', ret: null }])
  })

  it('returns an empty array when there are no values', () => {
    expect(periodReturns([], [], 'week')).toEqual([])
  })
})

describe('cumulativeSeries', () => {
  it('rebases to the first value and skips leading nulls', () => {
    const out = cumulativeSeries(
      ['d1', 'd2', 'd3', 'd4'],
      [null, 100, 110, 90],
    )
    expect(out).toEqual([
      { date: 'd2', ret: 0 },
      { date: 'd3', ret: expect.closeTo(0.1, 10) },
      { date: 'd4', ret: expect.closeTo(-0.1, 10) },
    ])
  })

  it('preserves gaps rather than interpolating', () => {
    const out = cumulativeSeries(['d1', 'd2', 'd3'], [100, null, 121])
    expect(out.map((p) => p.date)).toEqual(['d1', 'd3'])
  })
})

describe('alignedCumulative', () => {
  it('rebases both series at the first common date', () => {
    const dates = ['d1', 'd2', 'd3']
    const out = alignedCumulative(dates, [null, 100, 110], [null, 200, 210])
    expect(out).toHaveLength(2)
    expect(out[0]).toEqual({ date: 'd2', account: 0, benchmark: 0 })
    expect(out[1].account).toBeCloseTo(0.1, 10)
    expect(out[1].benchmark).toBeCloseTo(0.05, 10)
  })

  it('returns empty when there is no common date', () => {
    expect(alignedCumulative(['d1'], [100], [null])).toEqual([])
  })

  it('keeps a null when only one side is missing', () => {
    const out = alignedCumulative(['d1', 'd2'], [100, 110], [100, null])
    expect(out[1]).toEqual({ date: 'd2', account: expect.closeTo(0.1, 10), benchmark: null })
  })
})

describe('coverageRatio', () => {
  it('computes the filled fraction', () => {
    expect(coverageRatio([1, null, 2, null])).toBe(0.5)
    expect(coverageRatio([])).toBe(0)
    expect(coverageRatio([1, 2])).toBe(1)
  })
})

describe('carryForward', () => {
  const dates = ['d1', 'd2', 'd3', 'd4']

  it('carries the last value forward across gaps', () => {
    const out = carryForward(dates, [{ date: 'd1', value: 100 }, { date: 'd3', value: 110 }])
    expect(out.map((p) => p.value)).toEqual([100, 100, 110, 110])
  })

  it('marks inherited points as carried, with the source date', () => {
    const out = carryForward(dates, [{ date: 'd1', value: 100 }])
    expect(out[0]).toEqual({ date: 'd1', value: 100, carried: false, asOf: 'd1' })
    expect(out[2]).toEqual({ date: 'd3', value: 100, carried: true, asOf: 'd1' })
  })

  it('leaves points before the first record as null', () => {
    const out = carryForward(dates, [{ date: 'd3', value: 110 }])
    expect(out[0]).toEqual({ date: 'd1', value: null, carried: false, asOf: null })
  })
})

describe('netWorthChanges', () => {
  it('computes deltas per account in date order', () => {
    const changes = netWorthChanges([
      { accountId: 'cn', date: '2026-03-02', value: 100000 },
      { accountId: 'cn', date: '2026-03-01', value: 95000 },
      { accountId: 'us', date: '2026-03-01', value: 10000 },
    ])
    // Newest first overall.
    expect(changes[0]).toMatchObject({ date: '2026-03-02', accountId: 'cn', delta: 5000 })
    expect(changes[0].deltaPct).toBeCloseTo(5000 / 95000, 10)
    const firstCn = changes.find((c) => c.accountId === 'cn' && c.date === '2026-03-01')
    expect(firstCn?.delta).toBeNull()
    expect(changes.find((c) => c.accountId === 'us')?.delta).toBeNull()
  })

  it('returns an empty list for no entries', () => {
    expect(netWorthChanges([])).toEqual([])
  })
})

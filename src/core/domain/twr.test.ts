import { describe, expect, it } from 'vitest'
import { computeDailyReturns, computeTWR, computeTWRSeries } from './twr'

describe('computeDailyReturns', () => {
  it('returns an empty array for no points', () => {
    expect(computeDailyReturns([])).toEqual([])
  })

  it('first point has a null return', () => {
    const r = computeDailyReturns([{ date: '2026-01-01', value: 1000 }])
    expect(r).toEqual([{ date: '2026-01-01', ret: null }])
  })

  it('computes simple growth', () => {
    const r = computeDailyReturns([
      { date: '2026-01-01', value: 1000 },
      { date: '2026-01-02', value: 1100 },
    ])
    expect(r[1].ret).toBeCloseTo(0.1, 10)
  })

  it('neutralizes a same-day deposit', () => {
    // Put in 500 on day 2: net worth 1500 but no real return.
    const r = computeDailyReturns(
      [
        { date: '2026-01-01', value: 1000 },
        { date: '2026-01-02', value: 1500 },
      ],
      [{ date: '2026-01-02', amount: 500 }],
    )
    expect(r[1].ret).toBeCloseTo(0, 10)
  })

  it('neutralizes a withdrawal', () => {
    const r = computeDailyReturns(
      [
        { date: '2026-01-01', value: 1000 },
        { date: '2026-01-02', value: 800 },
      ],
      [{ date: '2026-01-02', amount: -200 }],
    )
    expect(r[1].ret).toBeCloseTo(0, 10)
  })

  it('accumulates flows that occur between recorded points', () => {
    // No point on Jan 2, but a 500 deposit happened that day.
    const r = computeDailyReturns(
      [
        { date: '2026-01-01', value: 1000 },
        { date: '2026-01-03', value: 1600 },
      ],
      [{ date: '2026-01-02', amount: 500 }],
    )
    // (1600 - 1000 - 500) / 1000 = 0.1
    expect(r[1].ret).toBeCloseTo(0.1, 10)
  })

  it('returns null when the prior value is not positive', () => {
    const r = computeDailyReturns([
      { date: '2026-01-01', value: 0 },
      { date: '2026-01-02', value: 100 },
    ])
    expect(r[1].ret).toBeNull()
  })

  it('sorts points by date', () => {
    const r = computeDailyReturns([
      { date: '2026-01-02', value: 1100 },
      { date: '2026-01-01', value: 1000 },
    ])
    expect(r[0].date).toBe('2026-01-01')
    expect(r[1].ret).toBeCloseTo(0.1, 10)
  })
})

describe('computeTWR', () => {
  it('chains daily returns', () => {
    const twr = computeTWR([
      { date: '2026-01-01', value: 1000 },
      { date: '2026-01-02', value: 1100 },
      { date: '2026-01-03', value: 1210 },
    ])
    expect(twr).toBeCloseTo(0.21, 10)
  })

  it('is unaffected by deposits', () => {
    const withFlow = computeTWR(
      [
        { date: '2026-01-01', value: 1000 },
        { date: '2026-01-02', value: 2200 },
      ],
      [{ date: '2026-01-02', amount: 1000 }],
    )
    expect(withFlow).toBeCloseTo(0.2, 10)
  })

  it('is 0 for a flat series', () => {
    expect(
      computeTWR([
        { date: '2026-01-01', value: 1000 },
        { date: '2026-01-02', value: 1000 },
      ]),
    ).toBeCloseTo(0, 10)
  })
})

describe('computeTWRSeries', () => {
  it('starts at 0 and compounds', () => {
    const series = computeTWRSeries([
      { date: '2026-01-01', value: 1000 },
      { date: '2026-01-02', value: 1100 },
      { date: '2026-01-03', value: 1210 },
    ])
    expect(series[0].twr).toBeCloseTo(0, 10)
    expect(series[1].twr).toBeCloseTo(0.1, 10)
    expect(series[2].twr).toBeCloseTo(0.21, 10)
  })
})

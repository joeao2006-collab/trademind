import { describe, expect, it } from 'vitest'
import { computeDailyReturns, computeTWR, computeTWRSeries } from './twr'

describe('computeDailyReturns — edge cases', () => {
  it('handles a single point', () => {
    expect(computeDailyReturns([{ date: 'd1', value: 100 }])).toEqual([
      { date: 'd1', ret: null },
    ])
  })

  it('returns null when the previous value is zero', () => {
    const r = computeDailyReturns([
      { date: 'd1', value: 0 },
      { date: 'd2', value: 100 },
    ])
    expect(r[1].ret).toBeNull()
  })

  it('returns null when the previous value is negative', () => {
    const r = computeDailyReturns([
      { date: 'd1', value: -100 },
      { date: 'd2', value: 50 },
    ])
    expect(r[1].ret).toBeNull()
  })

  it('handles a full withdrawal to zero', () => {
    const r = computeDailyReturns(
      [
        { date: 'd1', value: 1000 },
        { date: 'd2', value: 0 },
      ],
      [{ date: 'd2', amount: -1000 }],
    )
    // (0 - 1000 - (-1000)) / 1000 = 0
    expect(r[1].ret).toBeCloseTo(0, 10)
  })

  it('handles a deposit on the first recorded day', () => {
    const r = computeDailyReturns(
      [{ date: 'd1', value: 1000 }],
      [{ date: 'd1', amount: 1000 }],
    )
    expect(r[0].ret).toBeNull()
  })

  it('applies multiple flows between two points', () => {
    const r = computeDailyReturns(
      [
        { date: 'd1', value: 1000 },
        { date: 'd4', value: 1300 },
      ],
      [
        { date: 'd2', amount: 100 },
        { date: 'd3', amount: 100 },
      ],
    )
    // (1300 - 1000 - 200) / 1000 = 0.1
    expect(r[1].ret).toBeCloseTo(0.1, 10)
  })

  it('ignores a flow dated before the first point', () => {
    const r = computeDailyReturns(
      [
        { date: 'd2', value: 1000 },
        { date: 'd3', value: 1100 },
      ],
      [{ date: 'd1', amount: 500 }],
    )
    expect(r[1].ret).toBeCloseTo(0.1, 10)
  })

  it('handles unsorted flows', () => {
    // Flows sum to 200, so 1300 from 1000 is a 10% gain regardless of order.
    const r = computeDailyReturns(
      [
        { date: 'd1', value: 1000 },
        { date: 'd3', value: 1300 },
      ],
      [
        { date: 'd3', amount: 100 },
        { date: 'd2', amount: 100 },
      ],
    )
    expect(r[1].ret).toBeCloseTo(0.1, 10)
  })

  it('returns an empty array for no points', () => {
    expect(computeDailyReturns([])).toEqual([])
  })
})

describe('computeTWR — edge cases', () => {
  it('is 0 for a single point', () => {
    expect(computeTWR([{ date: 'd1', value: 100 }])).toBeCloseTo(0, 10)
  })

  it('is 0 for an empty series', () => {
    expect(computeTWR([])).toBeCloseTo(0, 10)
  })

  it('compounds a loss', () => {
    expect(
      computeTWR([
        { date: 'd1', value: 1000 },
        { date: 'd2', value: 500 },
      ]),
    ).toBeCloseTo(-0.5, 10)
  })

  it('skips invalid steps rather than counting them as zero', () => {
    const twr = computeTWR([
      { date: 'd1', value: 1000 },
      { date: 'd2', value: 1100 },
      { date: 'd3', value: 0 },
      { date: 'd4', value: 2000 },
    ])
    // d2: +10%. d3: -100%. d4: null (prev 0) → skipped.
    expect(twr).toBeCloseTo(-1, 10)
  })
})

describe('computeTWRSeries — edge cases', () => {
  it('returns one entry per point', () => {
    const s = computeTWRSeries([
      { date: 'd1', value: 100 },
      { date: 'd2', value: 110 },
    ])
    expect(s).toHaveLength(2)
    expect(s[0]).toEqual({ date: 'd1', twr: 0 })
  })
})

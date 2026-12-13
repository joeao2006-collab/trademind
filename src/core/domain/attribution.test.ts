import { describe, expect, it } from 'vitest'
import {
  aggregateAttribution,
  alignSeries,
  forwardExcess,
  forwardReturn,
  mean,
  median,
} from './attribution'
import type { DayColor } from './types'

describe('forwardReturn', () => {
  const values = [100, 110, 121, 100]

  it('computes a forward return', () => {
    expect(forwardReturn(values, 0, 1)).toBeCloseTo(0.1, 10)
    expect(forwardReturn(values, 0, 2)).toBeCloseTo(0.21, 10)
  })

  it('returns null past the end', () => {
    expect(forwardReturn(values, 3, 1)).toBeNull()
    expect(forwardReturn(values, 2, 5)).toBeNull()
  })

  it('returns null for a zero base', () => {
    expect(forwardReturn([0, 10], 0, 1)).toBeNull()
  })
})

describe('forwardExcess', () => {
  it('subtracts the benchmark return', () => {
    const account = [100, 110]
    const bench = [100, 105]
    expect(forwardExcess(account, bench, 0, 1)).toBeCloseTo(0.05, 10)
  })

  it('returns null when either side is missing', () => {
    expect(forwardExcess([100, 110], [100], 0, 1)).toBeNull()
  })
})

describe('mean and median', () => {
  it('handles empty input', () => {
    expect(mean([])).toBe(0)
    expect(median([])).toBe(0)
  })

  it('computes mean', () => {
    expect(mean([1, 2, 3])).toBe(2)
  })

  it('computes median for odd and even lengths', () => {
    expect(median([3, 1, 2])).toBe(2)
    expect(median([1, 2, 3, 4])).toBe(2.5)
  })
})

describe('aggregateAttribution', () => {
  const dates = ['d1', 'd2', 'd3', 'd4', 'd5']
  // account grows on d1/d2 (green) and falls on d3 (red)
  const account = [100, 105, 110, 90, 95]
  const benchmark = [100, 100, 100, 100, 100]
  const colors: (DayColor | null)[] = ['green', 'green', 'red', null, 'yellow']

  it('buckets by color with a horizon of 1', () => {
    const result = aggregateAttribution({ dates, account, benchmark, colors, horizon: 1 })
    expect(result.buckets.green?.n).toBe(2)
    expect(result.buckets.red?.n).toBe(1)
    // d5 is yellow but has no forward data → skipped
    expect(result.buckets.yellow).toBeUndefined()
    expect(result.skipped).toBe(1)
  })

  it('computes the mean excess return per bucket', () => {
    const result = aggregateAttribution({ dates, account, benchmark, colors, horizon: 1 })
    // green: d1 → (105-100)/100 = 0.05; d2 → (110-105)/105 ≈ 0.047619
    expect(result.buckets.green?.mean).toBeCloseTo((0.05 + 0.0476190476) / 2, 6)
    // red: d3 → (90-110)/110 ≈ -0.181818
    expect(result.buckets.red?.mean).toBeCloseTo(-0.1818181818, 6)
  })

  it('skips null-colored days', () => {
    const result = aggregateAttribution({
      dates,
      account,
      benchmark,
      colors: [null, null, null, null, null],
      horizon: 1,
    })
    expect(result.buckets).toEqual({})
    expect(result.skipped).toBe(0)
  })

  it('reports insufficient data honestly', () => {
    const result = aggregateAttribution({
      dates: ['d1'],
      account: [100],
      benchmark: [100],
      colors: ['red'],
      horizon: 20,
    })
    expect(result.buckets.red).toBeUndefined()
    expect(result.skipped).toBe(1)
  })
})

describe('alignSeries', () => {
  it('keeps only common dates, sorted', () => {
    const aligned = alignSeries(
      [
        { date: 'd2', value: 105 },
        { date: 'd1', value: 100 },
        { date: 'd3', value: 110 },
      ],
      [
        { date: 'd1', close: 200 },
        { date: 'd3', close: 210 },
      ],
    )
    expect(aligned.map((p) => p.date)).toEqual(['d1', 'd3'])
    expect(aligned[0]).toEqual({ date: 'd1', account: 100, benchmark: 200 })
  })
})

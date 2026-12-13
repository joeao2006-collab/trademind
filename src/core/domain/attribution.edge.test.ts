import { describe, expect, it } from 'vitest'
import {
  aggregateAttribution,
  denseSeries,
  effectiveSampleSize,
  forwardExcessOnCalendar,
  forwardReturn,
} from './attribution'
import type { DayColor } from './types'

describe('forwardReturn — edge cases', () => {
  it('returns null for a negative index', () => {
    expect(forwardReturn([100, 110], -1, 1)).toBeNull()
  })

  it('returns null for a zero horizon when the base is zero', () => {
    expect(forwardReturn([0, 100], 0, 0)).toBeNull()
  })

  it('handles a zero horizon as 0 return', () => {
    expect(forwardReturn([100, 110], 0, 0)).toBeCloseTo(0, 10)
  })

  it('returns null for NaN values', () => {
    expect(forwardReturn([Number.NaN, 100], 0, 1)).toBeNull()
  })
})

describe('denseSeries — edge cases', () => {
  it('handles an empty calendar', () => {
    expect(denseSeries([], [{ date: 'd1', value: 100 }])).toEqual([])
  })

  it('treats NaN as missing', () => {
    expect(denseSeries(['d1'], [{ date: 'd1', value: Number.NaN }])).toEqual([null])
  })

  it('ignores points outside the calendar', () => {
    expect(denseSeries(['d1'], [{ date: 'd9', value: 100 }])).toEqual([null])
  })
})

describe('forwardExcessOnCalendar — edge cases', () => {
  const account = [100, 110, 120, 130]
  const bench = [100, 105, 110, 115]

  it('returns null for a negative index', () => {
    expect(forwardExcessOnCalendar(account, bench, -1, 1)).toBeNull()
  })

  it('returns null for a zero horizon past the end', () => {
    expect(forwardExcessOnCalendar(account, bench, 3, 1)).toBeNull()
  })

  it('returns null when the base is zero on either side', () => {
    expect(forwardExcessOnCalendar([0, 110], [100, 105], 0, 1)).toBeNull()
    expect(forwardExcessOnCalendar([100, 110], [0, 105], 0, 1)).toBeNull()
  })

  it('handles a horizon of 0 as zero excess', () => {
    expect(forwardExcessOnCalendar(account, bench, 1, 0)).toBeCloseTo(0, 10)
  })

  it('handles mismatched lengths by returning null', () => {
    expect(forwardExcessOnCalendar([100, 110, 120], [100, 105], 0, 2)).toBeNull()
  })
})

describe('effectiveSampleSize — edge cases', () => {
  it('handles zero and negative n', () => {
    expect(effectiveSampleSize(0, 5)).toBe(0)
    expect(effectiveSampleSize(-3, 5)).toBe(0)
  })

  it('handles a zero horizon without dividing by zero', () => {
    expect(effectiveSampleSize(10, 0)).toBe(10)
  })

  it('never returns more than n', () => {
    expect(effectiveSampleSize(5, 1)).toBe(5)
  })
})

describe('aggregateAttribution — edge cases', () => {
  const dates = ['d1', 'd2', 'd3']
  const colors: (DayColor | null)[] = ['green', 'red', 'yellow']

  it('handles an empty calendar', () => {
    const r = aggregateAttribution({
      tradingDates: [],
      account: [],
      benchmark: [],
      colors: [],
      horizon: 1,
    })
    expect(r.buckets).toEqual({})
    expect(r.skipped).toBe(0)
  })

  it('handles all-null account values', () => {
    const r = aggregateAttribution({
      tradingDates: dates,
      account: [null, null, null],
      benchmark: [100, 110, 120],
      colors,
      horizon: 1,
    })
    expect(r.buckets).toEqual({})
    expect(r.skipped).toBe(3)
  })

  it('handles a horizon longer than the data', () => {
    const r = aggregateAttribution({
      tradingDates: dates,
      account: [100, 110, 120],
      benchmark: [100, 100, 100],
      colors,
      horizon: 20,
    })
    expect(r.buckets).toEqual({})
    expect(r.skipped).toBe(3)
  })

  it('respects a custom minSampleN of 1', () => {
    const r = aggregateAttribution({
      tradingDates: dates,
      account: [100, 110, 120],
      benchmark: [100, 100, 100],
      colors,
      horizon: 1,
      minSampleN: 1,
    })
    expect(r.buckets.green?.suppressed).toBe(false)
    expect(r.buckets.green?.median).not.toBeNull()
  })

  it('reports nEff of at least 1 for any non-empty bucket', () => {
    const r = aggregateAttribution({
      tradingDates: dates,
      account: [100, 110, 120],
      benchmark: [100, 100, 100],
      colors,
      horizon: 1,
      minSampleN: 1,
    })
    for (const b of Object.values(r.buckets)) {
      expect(b.nEff).toBeGreaterThanOrEqual(1)
    }
  })
})

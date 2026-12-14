import { describe, expect, it } from 'vitest'
import {
  aggregateAttribution,
  alignSeries,
  denseSeries,
  effectiveSampleSize,
  forwardExcessOnCalendar,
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

describe('denseSeries', () => {
  const calendar = ['d1', 'd2', 'd3', 'd4']

  it('fills gaps with null instead of forward-filling', () => {
    const dense = denseSeries(calendar, [
      { date: 'd1', value: 100 },
      { date: 'd3', value: 110 },
    ])
    expect(dense).toEqual([100, null, 110, null])
  })

  it('orders by the calendar, not the input', () => {
    const dense = denseSeries(calendar, [
      { date: 'd4', value: 4 },
      { date: 'd1', value: 1 },
    ])
    expect(dense).toEqual([1, null, null, 4])
  })
})

describe('forwardExcessOnCalendar — the STAT-1 fix', () => {
  it('measures h on the trading-day calendar', () => {
    const account = [100, 105, 110, 115, 120, 125]
    const bench = [100, 100, 100, 100, 100, 100]
    expect(forwardExcessOnCalendar(account, bench, 0, 1)).toBeCloseTo(0.05, 10)
    expect(forwardExcessOnCalendar(account, bench, 0, 5)).toBeCloseTo(0.25, 10)
  })

  it('returns null when a price is missing on the calendar', () => {
    const account = [100, null, 110, 115, 120, 125]
    const bench = [100, 100, 100, 100, 100, 100]
    // h=1 from d1 lands on d2, which is missing → not computable, never 0.
    expect(forwardExcessOnCalendar(account, bench, 0, 1)).toBeNull()
    // h=2 from d1 lands on d3, which exists.
    expect(forwardExcessOnCalendar(account, bench, 0, 2)).not.toBeNull()
  })

  it('never turns a sparse (weekly) benchmark into a 1-day return', () => {
    // Benchmark only on d1 and d6 (weekly-ish). h=1 must be null, not a week.
    const account = [100, 101, 102, 103, 104, 105]
    const bench = [100, null, null, null, null, 100]
    expect(forwardExcessOnCalendar(account, bench, 0, 1)).toBeNull()
    expect(forwardExcessOnCalendar(account, bench, 0, 5)).not.toBeNull()
  })
})

describe('effectiveSampleSize', () => {
  it('divides overlapping windows by the horizon', () => {
    expect(effectiveSampleSize(30, 1)).toBe(30)
    expect(effectiveSampleSize(30, 5)).toBe(6)
    expect(effectiveSampleSize(30, 20)).toBe(1)
  })

  it('never reports zero for a positive n', () => {
    expect(effectiveSampleSize(1, 20)).toBe(1)
    expect(effectiveSampleSize(0, 5)).toBe(0)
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
  const calendar = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6']
  const account = [100, 105, 110, 90, 95, 96]
  const bench = [100, 100, 100, 100, 100, 100]
  const colors: (DayColor | null)[] = ['green', 'green', 'red', 'yellow', null, null]

  it('buckets by color and reports counts', () => {
    const r = aggregateAttribution({ tradingDates: calendar, account, benchmark: bench, colors, horizon: 1 })
    expect(r.buckets.green?.n).toBe(2)
    expect(r.buckets.red?.n).toBe(1)
    expect(r.buckets.yellow?.n).toBe(1)
  })

  it('suppresses the mean below the minimum sample size', () => {
    const r = aggregateAttribution({ tradingDates: calendar, account, benchmark: bench, colors, horizon: 1 })
    // Default min is 30, so every bucket is suppressed but still counted.
    expect(r.buckets.green?.suppressed).toBe(true)
    expect(r.buckets.green?.mean).toBeNull()
    expect(r.buckets.green?.n).toBe(2)
  })

  it('shows the mean once the sample is large enough', () => {
    const r = aggregateAttribution({
      tradingDates: calendar,
      account,
      benchmark: bench,
      colors,
      horizon: 1,
      minSampleN: 2,
    })
    expect(r.buckets.green?.suppressed).toBe(false)
    // green: d1 → (105-100)/100 = 0.05; d2 → (110-105)/105 ≈ 0.047619
    expect(r.buckets.green?.mean).toBeCloseTo((0.05 + 0.0476190476) / 2, 6)
  })

  it('reports nEff smaller than n for long horizons', () => {
    const r = aggregateAttribution({
      tradingDates: calendar,
      account,
      benchmark: bench,
      colors,
      horizon: 5,
      minSampleN: 1,
    })
    const green = r.buckets.green
    if (green) expect(green.nEff).toBeLessThanOrEqual(green.n)
  })

  it('counts skipped days that cannot be measured', () => {
    const r = aggregateAttribution({ tradingDates: calendar, account, benchmark: bench, colors, horizon: 20 })
    expect(r.skipped).toBe(4)
    expect(r.buckets.green).toBeUndefined()
  })

  it('skips null-colored days entirely', () => {
    const r = aggregateAttribution({
      tradingDates: calendar,
      account,
      benchmark: bench,
      colors: [null, null, null, null, null, null],
      horizon: 1,
    })
    expect(r.buckets).toEqual({})
    expect(r.skipped).toBe(0)
  })

  it('buckets cross-color cohorts with the same sample guard', () => {
    const r = aggregateAttribution({
      tradingDates: calendar,
      account,
      benchmark: bench,
      colors,
      cohorts: {
        overridden: [true, false, false, false, false, false],
        unexplained: [false, false, true, false, false, false],
        revised: [false, false, false, false, false, false],
      },
      horizon: 1,
    })
    expect(r.cohorts.overridden?.n).toBe(1)
    expect(r.cohorts.unexplained?.n).toBe(1)
    expect(r.cohorts.revised).toBeUndefined()
    // Below MIN_SAMPLE_N the cohort mean is suppressed too.
    expect(r.cohorts.overridden?.suppressed).toBe(true)
  })

  it('a cohort only counts colored days that are measurable', () => {
    // d5/d6 have no color, so a cohort flag there must not count.
    const r = aggregateAttribution({
      tradingDates: calendar,
      account,
      benchmark: bench,
      colors,
      cohorts: { overridden: [false, false, false, false, true, true] },
      horizon: 1,
    })
    expect(r.cohorts.overridden).toBeUndefined()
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

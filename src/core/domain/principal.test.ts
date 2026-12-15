import { describe, expect, it } from 'vitest'
import {
  benchmarkTwrAligned,
  isFlowDay,
  netDeposits,
  splitPrincipalAndGains,
  twrSeries,
} from './principal'

describe('splitPrincipalAndGains', () => {
  const dates = ['d1', 'd2', 'd3']

  it('a deposit raises principal and net worth by the same amount, leaving gains unchanged', () => {
    const points = splitPrincipalAndGains(
      dates,
      [1000, 2000, 2100],
      [{ date: 'd2', amount: 1000 }],
      1000,
    )
    expect(points[0]).toEqual({ date: 'd1', principal: 1000, gains: 0, netWorth: 1000 })
    // Deposit of 1000: principal 2000, net worth 2000, gains still 0.
    expect(points[1]).toEqual({ date: 'd2', principal: 2000, gains: 0, netWorth: 2000 })
    // Then +100 of real gain.
    expect(points[2].gains).toBe(100)
  })

  it('a withdrawal lowers principal', () => {
    const points = splitPrincipalAndGains(dates, [1000, 500, 500], [{ date: 'd2', amount: -500 }], 1000)
    expect(points[1].principal).toBe(500)
    expect(points[1].gains).toBe(0)
  })

  it('shows a loss when net worth falls below principal', () => {
    const points = splitPrincipalAndGains(['d1'], [800], [], 1000)
    expect(points[0].gains).toBe(-200)
  })

  it('carries the last net worth across gaps', () => {
    const points = splitPrincipalAndGains(['d1', 'd2'], [1000, null], [], 1000)
    expect(points).toHaveLength(2)
    expect(points[1].netWorth).toBe(1000)
  })

  it('skips points before the first net-worth record', () => {
    const points = splitPrincipalAndGains(['d1', 'd2'], [null, 1000], [], 1000)
    expect(points).toHaveLength(1)
    expect(points[0].date).toBe('d2')
  })

  it('handles multiple flows on one date', () => {
    const points = splitPrincipalAndGains(['d1'], [1300], [{ date: 'd1', amount: 100 }, { date: 'd1', amount: 200 }], 1000)
    expect(points[0].principal).toBe(1300)
  })

  it('treats the first observation as baseline principal when none is set', () => {
    // No initial capital and no flows: the starting balance is principal, not
    // profit. Otherwise the app would report the entire balance as a gain.
    const points = splitPrincipalAndGains(['d1', 'd2'], [100_000, 105_000], [], 0)
    expect(points[0].principal).toBe(100_000)
    expect(points[0].gains).toBe(0)
    expect(points[1].gains).toBe(5_000)
  })

  it('still uses an explicit initial capital when one is set', () => {
    const points = splitPrincipalAndGains(['d1'], [100_000], [], 80_000)
    expect(points[0].principal).toBe(80_000)
    expect(points[0].gains).toBe(20_000)
  })

  it('a flow before the first observation establishes basis', () => {
    // Deposited 10k, first observation is 10.5k → 500 of gain, not 10.5k.
    const points = splitPrincipalAndGains(['d1'], [10_500], [{ date: 'd1', amount: 10_000 }], 0)
    expect(points[0].principal).toBe(10_000)
    expect(points[0].gains).toBe(500)
  })
})

describe('twrSeries', () => {
  const dates = ['d1', 'd2', 'd3']

  it('neutralizes a deposit', () => {
    // 1000 → 2000 with a 1000 deposit is a 0% return.
    const s = twrSeries(dates, [1000, 2000, 2100], [{ date: 'd2', amount: 1000 }])
    expect(s[0].twr).toBeCloseTo(0, 10)
    expect(s[1].twr).toBeCloseTo(0, 10)
    expect(s[2].twr).toBeCloseTo(0.05, 10)
  })

  it('neutralizes a withdrawal', () => {
    // 1000 → 500 with a -500 withdrawal is a 0% return.
    const s = twrSeries(dates, [1000, 500, 600], [{ date: 'd2', amount: -500 }])
    expect(s[1].twr).toBeCloseTo(0, 10)
    expect(s[2].twr).toBeCloseTo(0.2, 10)
  })

  it('equals plain returns when there are no flows', () => {
    const s = twrSeries(dates, [1000, 1100, 1210], [])
    expect(s[2].twr).toBeCloseTo(0.21, 10)
  })

  it('handles an empty series', () => {
    expect(twrSeries([], [], [])).toEqual([])
  })

  it('skips invalid steps without breaking the chain', () => {
    const s = twrSeries(['d1', 'd2', 'd3'], [1000, 0, 2000], [])
    // d2: -100%; d3: prev 0 → skipped, growth stays -100%.
    expect(s[1].twr).toBeCloseTo(-1, 10)
    expect(s[2].twr).toBeCloseTo(-1, 10)
  })

  it('carries a flow that falls on a gap day to the next record', () => {
    const s = twrSeries(['d1', 'd2', 'd3'], [1000, null, 1300], [{ date: 'd2', amount: 300 }])
    // (1300 - 1000 - 300) / 1000 = 0
    expect(s[s.length - 1].twr).toBeCloseTo(0, 10)
  })
})

describe('benchmarkTwrAligned', () => {
  it('rebases the benchmark at the first TWR date', () => {
    const dates = ['d1', 'd2', 'd3']
    const twr = [
      { date: 'd2', twr: 0 },
      { date: 'd3', twr: 0.1 },
    ]
    const aligned = benchmarkTwrAligned(twr, [null, 100, 105], dates)
    expect(aligned[0].benchmark).toBe(0)
    expect(aligned[1].benchmark).toBeCloseTo(0.05, 10)
  })

  it('returns null benchmarks when there is none', () => {
    const aligned = benchmarkTwrAligned([{ date: 'd1', twr: 0 }], [null], ['d1'])
    expect(aligned[0].benchmark).toBeNull()
  })
})

describe('isFlowDay and netDeposits', () => {
  const flows = [
    { date: 'd1', amount: 1000 },
    { date: 'd3', amount: -200 },
  ]

  it('detects a flow day', () => {
    expect(isFlowDay('d1', flows)).toBe(true)
    expect(isFlowDay('d2', flows)).toBe(false)
  })

  it('sums net deposits', () => {
    expect(netDeposits(flows)).toBe(800)
    expect(netDeposits(flows, 'd2')).toBe(-200)
  })
})

describe('flows on non-trading days (audit finding)', () => {
  const dates = ['2026-12-11', '2026-12-14'] // Fri, Mon

  it('a weekend deposit is attributed to the next trading day and neutralized', () => {
    const twr = twrSeries(dates, [100000, 200000], [{ date: '2026-12-12', amount: 100000 }])
    expect(twr[twr.length - 1].twr).toBeCloseTo(0, 10)
  })

  it('a weekend deposit does not inflate gains', () => {
    const split = splitPrincipalAndGains(
      dates,
      [100000, 200000],
      [{ date: '2026-12-12', amount: 100000 }],
      100000,
    )
    expect(split[split.length - 1].gains).toBe(0)
    expect(split[split.length - 1].principal).toBe(200000)
  })

  it('a flow dated before the calendar attaches to the first date', () => {
    const twr = twrSeries(dates, [100000, 200000], [{ date: '2026-12-01', amount: 100000 }])
    // First date becomes the base with the flow already folded in.
    expect(twr[0].twr).toBe(0)
  })

  it('a flow after the last calendar date is dropped, not misapplied', () => {
    const split = splitPrincipalAndGains(dates, [100000, 110000], [{ date: '2027-01-01', amount: 50000 }], 100000)
    // The late flow must not appear in principal for these dates.
    expect(split[split.length - 1].principal).toBe(100000)
    expect(split[split.length - 1].gains).toBe(10000)
  })
})

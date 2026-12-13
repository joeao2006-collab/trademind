import { describe, expect, it } from 'vitest'
import {
  alignedCumulative,
  carryForward,
  coverageRatio,
  cumulativeSeries,
  netWorthChanges,
  periodReturns,
  weekKey,
} from './series'

describe('carryForward — edge cases', () => {
  it('handles an empty date list', () => {
    expect(carryForward([], [{ date: 'd1', value: 100 }])).toEqual([])
  })

  it('handles no points at all', () => {
    const out = carryForward(['d1', 'd2'], [])
    expect(out.every((p) => p.value === null && !p.carried)).toBe(true)
  })

  it('handles duplicate dates (last wins)', () => {
    const out = carryForward(['d1'], [
      { date: 'd1', value: 100 },
      { date: 'd1', value: 200 },
    ])
    expect(out[0].value).toBe(200)
  })

  it('treats a zero value as a real record, not a gap', () => {
    const out = carryForward(['d1', 'd2'], [{ date: 'd1', value: 0 }])
    expect(out[1]).toEqual({ date: 'd2', value: 0, carried: true, asOf: 'd1' })
  })
})

describe('netWorthChanges — edge cases', () => {
  it('handles a zero previous value without dividing', () => {
    const [row] = netWorthChanges([
      { accountId: 'cn', date: 'd1', value: 0 },
      { accountId: 'cn', date: 'd2', value: 100 },
    ])
    expect(row.delta).toBe(100)
    expect(row.deltaPct).toBeNull()
  })

  it('sorts multiple accounts independently', () => {
    const rows = netWorthChanges([
      { accountId: 'us', date: 'd2', value: 200 },
      { accountId: 'cn', date: 'd1', value: 100 },
      { accountId: 'cn', date: 'd3', value: 150 },
      { accountId: 'us', date: 'd1', value: 100 },
    ])
    const cn = rows.filter((r) => r.accountId === 'cn').map((r) => r.date)
    expect(cn).toEqual(['d3', 'd1'])
  })
})

describe('periodReturns — edge cases', () => {
  it('handles a single period', () => {
    const r = periodReturns(['2026-01-02'], [100], 'month')
    expect(r).toEqual([{ period: '2026-01', ret: null }])
  })

  it('returns null when a previous period value is zero', () => {
    const r = periodReturns(['2026-01-02', '2026-02-02'], [0, 100], 'month')
    expect(r[1].ret).toBeNull()
  })

  it('uses the last value in a period, not the first', () => {
    const r = periodReturns(
      ['2026-01-02', '2026-01-20', '2026-02-02'],
      [100, 200, 220],
      'month',
    )
    expect(r[0].ret).toBeNull()
    expect(r[1].ret).toBeCloseTo(0.1, 10)
  })

  it('groups by year correctly', () => {
    const r = periodReturns(['2025-12-31', '2026-01-02'], [100, 110], 'year')
    expect(r.map((p) => p.period)).toEqual(['2025', '2026'])
  })
})

describe('cumulativeSeries — edge cases', () => {
  it('returns empty for all nulls', () => {
    expect(cumulativeSeries(['d1', 'd2'], [null, null])).toEqual([])
  })

  it('returns empty for a zero base', () => {
    expect(cumulativeSeries(['d1', 'd2'], [0, 100])).toEqual([])
  })
})

describe('alignedCumulative — edge cases', () => {
  it('returns empty for empty input', () => {
    expect(alignedCumulative([], [], [])).toEqual([])
  })

  it('skips a zero base on either side', () => {
    expect(alignedCumulative(['d1'], [0], [100])).toEqual([])
    expect(alignedCumulative(['d1'], [100], [0])).toEqual([])
  })

  it('starts at the first common non-zero date', () => {
    const out = alignedCumulative(['d1', 'd2', 'd3'], [null, 100, 110], [null, 50, 55])
    expect(out[0].date).toBe('d2')
  })
})

describe('coverageRatio — edge cases', () => {
  it('ignores non-finite values', () => {
    expect(coverageRatio([1, Number.NaN, 2, Number.POSITIVE_INFINITY])).toBe(0.5)
  })
})

describe('weekKey — boundaries', () => {
  it('handles year boundaries consistently', () => {
    // 2026-01-01 is a Thursday → ISO week 1 of 2026.
    expect(weekKey('2026-01-01')).toBe('2026-W01')
    // 2025-12-29 is a Monday → ISO week 1 of 2026 (ISO years roll early).
    expect(weekKey('2025-12-29')).toBe('2026-W01')
  })
})

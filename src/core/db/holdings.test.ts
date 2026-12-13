import { describe, expect, it } from 'vitest'
import { parseHoldings, totalWeight, weekStartOf } from './holdings'

describe('weekStartOf', () => {
  it('returns Monday of the containing week', () => {
    // 2026-03-10 is a Tuesday → Monday is 03-09.
    expect(weekStartOf('2026-03-10')).toBe('2026-03-09')
  })

  it('returns the same date for a Monday', () => {
    expect(weekStartOf('2026-03-09')).toBe('2026-03-09')
  })

  it('returns the previous Monday for a Sunday', () => {
    expect(weekStartOf('2026-03-15')).toBe('2026-03-09')
  })
})

describe('parseHoldings', () => {
  it('parses name,weight lines', () => {
    expect(parseHoldings('台積電, 30\n現金, 40')).toEqual([
      { name: '台積電', weightPct: 30 },
      { name: '現金', weightPct: 40 },
    ])
  })

  it('accepts tabs and ignores blank lines', () => {
    expect(parseHoldings('A\t10\n\nB\t20')).toEqual([
      { name: 'A', weightPct: 10 },
      { name: 'B', weightPct: 20 },
    ])
  })

  it('treats a missing weight as 0', () => {
    expect(parseHoldings('A')).toEqual([{ name: 'A', weightPct: 0 }])
  })
})

describe('totalWeight', () => {
  it('sums the weights', () => {
    expect(totalWeight([{ weightPct: 30 }, { weightPct: 45.5 }])).toBeCloseTo(75.5, 10)
  })
})

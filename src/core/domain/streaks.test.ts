import { describe, expect, it } from 'vitest'
import { deriveStreaks, type DayForStreak } from './streaks'

const day = (
  date: string,
  state: DayForStreak['state'],
  backfilled = false,
): DayForStreak => ({ date, isTradingDay: true, state, backfilled })

describe('deriveStreaks', () => {
  it('counts consecutive non-red and all-green days', () => {
    const days = [day('d1', 'green'), day('d2', 'green'), day('d3', 'yellow')]
    // The counters are "current streaks", counted backward from the latest day.
    // The latest day is yellow, so the all-green streak is 0 even though two
    // greens precede it; the non-red streak includes the yellow.
    expect(deriveStreaks(days)).toEqual({ nonRed: 3, allGreen: 0 })
  })

  it('red breaks both streaks', () => {
    const days = [day('d1', 'green'), day('d2', 'green'), day('d3', 'red'), day('d4', 'green')]
    expect(deriveStreaks(days)).toEqual({ nonRed: 1, allGreen: 1 })
  })

  it('yellow continues non-red but breaks all-green', () => {
    const days = [day('d1', 'green'), day('d2', 'yellow'), day('d3', 'green')]
    expect(deriveStreaks(days)).toEqual({ nonRed: 3, allGreen: 1 })
  })

  it('missing breaks both streaks', () => {
    const days = [day('d1', 'green'), day('d2', 'missing'), day('d3', 'green')]
    expect(deriveStreaks(days)).toEqual({ nonRed: 1, allGreen: 1 })
  })

  it('ignores non-trading and pre-tracking days', () => {
    const days = [
      day('d1', 'green'),
      { date: 'd2', isTradingDay: false, state: 'nonTrading' as const, backfilled: false },
      day('d3', 'green'),
      { date: 'd4', isTradingDay: true, state: 'preTracking' as const, backfilled: false },
    ]
    expect(deriveStreaks(days)).toEqual({ nonRed: 2, allGreen: 2 })
  })

  it('excludes backfilled green from the strict all-green streak by default', () => {
    const days = [day('d1', 'green'), day('d2', 'green', true)]
    // A backfilled day is not real-time evidence, so it ends the strict streak.
    expect(deriveStreaks(days)).toEqual({ nonRed: 2, allGreen: 0 })
  })

  it('includes backfilled green when opted in', () => {
    const days = [day('d1', 'green'), day('d2', 'green', true)]
    expect(deriveStreaks(days, { countBackfilledGreen: true })).toEqual({ nonRed: 2, allGreen: 2 })
  })

  it('returns zeros for an empty series', () => {
    expect(deriveStreaks([])).toEqual({ nonRed: 0, allGreen: 0 })
  })

  it('is order-independent', () => {
    const days = [day('d3', 'yellow'), day('d1', 'green'), day('d2', 'green')]
    expect(deriveStreaks(days)).toEqual({ nonRed: 3, allGreen: 0 })
  })
})
